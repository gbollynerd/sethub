// SetHub — send-push
//
// Called by Postgres (app.push_dispatch, via pg_net) with
//   { items: [{ user_id, title, body, href, tag, priority }] }
// and the shared secret in `x-push-secret`. Delivers a Web Push to every
// device the recipient has turned on, with the icon badge set to their unread
// total. Quiet hours are respected unless the notification is urgent.
// Devices the push service says are gone (404/410) are forgotten.
//
// { action: "init" } (same secret) creates the VAPID key pair once and keeps
// it in Vault; the browser reads the public half via rpc push_public_key().
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUBJECT = "https://sethub-eta.vercel.app";

type Item = { user_id: string; title: string; body?: string | null; href?: string | null; tag?: string | null; priority?: string | null };
type Target = { user_id: string; endpoint: string; p256dh: string; auth: string; badge: number; quiet_start: string | null; quiet_end: string | null; timezone: string | null };

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function inQuietHours(t: Target, now = new Date()) {
  if (!t.quiet_start || !t.quiet_end) return false;
  let hhmm: string;
  try {
    hhmm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: t.timezone || "Africa/Lagos" }).format(now);
  } catch {
    hhmm = now.toISOString().slice(11, 16);
  }
  const s = t.quiet_start.slice(0, 5);
  const e = t.quiet_end.slice(0, 5);
  return s <= e ? hhmm >= s && hhmm < e : hhmm >= s || hhmm < e;
}

async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const { data } = await sb.rpc("push_vapid_keys");
  if (data?.publicKey) return data;
  const fresh = webpush.generateVAPIDKeys();
  const { data: stored, error } = await sb.rpc("push_vapid_init", { p_keys: fresh });
  if (error) throw error;
  return stored;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const secret = req.headers.get("x-push-secret") ?? "";
  const { data: ok } = await sb.rpc("push_check_secret", { p_secret: secret });
  if (!ok) return json({ error: "unauthorized" }, 401);

  let payload: { action?: string; items?: Item[] };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "bad json" }, 400);
  }

  const keys = await vapidKeys();
  if (payload.action === "init") return json({ ok: true, publicKey: keys.publicKey });

  webpush.setVapidDetails(SUBJECT, keys.publicKey, keys.privateKey);

  const items = (payload.items ?? []).filter((i) => i?.user_id && i?.title);
  if (!items.length) return json({ sent: 0 });

  const users = [...new Set(items.map((i) => i.user_id))];
  const { data: targets, error } = await sb.rpc("push_targets", { p_users: users });
  if (error) return json({ error: error.message }, 500);

  const byUser = new Map<string, Target[]>();
  for (const t of (targets ?? []) as Target[]) {
    const list = byUser.get(t.user_id) ?? [];
    list.push(t);
    byUser.set(t.user_id, list);
  }

  let sent = 0, skipped = 0, gone = 0, failed = 0;
  const jobs: Promise<void>[] = [];
  for (const item of items) {
    for (const t of byUser.get(item.user_id) ?? []) {
      const urgent = item.priority === "urgent";
      if (!urgent && inQuietHours(t)) { skipped++; continue; }
      const body = JSON.stringify({
        title: item.title,
        body: item.body ?? "",
        href: item.href ?? "/app",
        tag: item.tag ?? undefined,
        badge: t.badge,
      });
      jobs.push(
        webpush
          .sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, body, {
            TTL: 60 * 60 * 24,
            urgency: urgent || item.priority === "high" ? "high" : "normal",
          })
          .then(() => { sent++; })
          .catch(async (err: { statusCode?: number; body?: string }) => {
            if (err?.statusCode === 404 || err?.statusCode === 410) {
              gone++;
              await sb.rpc("push_forget", { p_endpoint: t.endpoint });
            } else {
              failed++;
              console.error("push failed", err?.statusCode, err?.body);
            }
          }),
      );
    }
  }
  await Promise.all(jobs);
  return json({ sent, skipped, gone, failed });
});
