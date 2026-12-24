"use client";

import { CharCount } from "@/components/char-count";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconPlus, IconTrash } from "@/components/icons";
import type { CelebrationDate, MessageTemplate, SetSettings } from "@/lib/set-settings";
import { DEFAULT_TEMPLATES } from "@/lib/set-settings";
import { ReorderList } from "@/components/reorder-list";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const rid = () => Math.random().toString(36).slice(2, 9);

function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-[var(--color-muted)]">{hint}</span>
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
      <span
        aria-hidden="true"
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-[var(--color-brand-fill)]" : "bg-[var(--color-switch-off)]"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
    </label>
  );
}

export function AutomationsEditor({ setId, rawSettings, initial }: { setId: string; rawSettings: Record<string, unknown>; initial: SetSettings }) {
  const router = useRouter();
  const [s, setS] = useState<SetSettings>(initial);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const [newDate, setNewDate] = useState<{ title: string; month: number; day: number; note: string }>({ title: "", month: 1, day: 1, note: "" });

  const update = (patch: Partial<SetSettings>) => {
    setSaved(false);
    setS((prev) => ({ ...prev, ...patch }));
  };

  /** Pull the link out of whatever was pasted (WhatsApp's share text includes a sentence). */
  const waLink = (v: string) => {
    const m = v.match(/https?:\/\/(?:chat\.whatsapp\.com|wa\.me|(?:www\.)?whatsapp\.com)\/\S+/i);
    return m ? m[0].replace(/^http:/i, "https:").replace(/[).,]+$/, "") : v.trim();
  };
  const waValid = (v: string) => !v || /^https:\/\/(chat\.whatsapp\.com|wa\.me|(www\.)?whatsapp\.com)\//i.test(v);

  const save = () =>
    start(async () => {
      setError(null);
      if (!waValid(waLink(s.whatsappGroupUrl))) {
        setError("That WhatsApp link doesn't look right. It should start with https://chat.whatsapp.com/");
        return;
      }
      const badTemplate = s.templates.find((t) => !t.title.trim() || t.title.length > 80 || t.body.length > 2000);
      if (badTemplate) {
        setError("Every template needs a name (up to 80 characters) and text under 2,000 characters.");
        return;
      }
      if (s.guidelines.length > 4000) {
        setError("Keep the community guidelines under 4,000 characters.");
        return;
      }
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("sets")
        .update({ settings: { ...rawSettings, ...s, whatsappGroupUrl: waLink(s.whatsappGroupUrl) } })
        .eq("id", setId)
        .select("id");
      if (err || !data?.length) {
        setError(err?.message ?? "You don't have permission to change set settings.");
        return;
      }
      setSaved(true);
      router.refresh();
    });

  const addDate = () => {
    if (!newDate.title.trim()) return;
    const d: CelebrationDate = { id: rid(), title: newDate.title.trim(), month: newDate.month, day: newDate.day, note: newDate.note.trim() || undefined };
    update({ celebrations: [...s.celebrations, d].sort((a, b) => a.month - b.month || a.day - b.day) });
    setNewDate({ title: "", month: 1, day: 1, note: "" });
  };

  const setTemplate = (id: string, patch: Partial<MessageTemplate>) =>
    update({ templates: s.templates.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  return (
    <div className="space-y-8">
      {error ? <Alert tone="error">{error}</Alert> : null}

      <section id="whatsapp" className="scroll-mt-24 space-y-3">
        <h2 className="t-h3">Class WhatsApp group</h2>
        <p className="text-sm text-[var(--color-muted)]">
          Paste the group&apos;s invite link (WhatsApp → group info → Invite via link). Members get a one-tap
          &ldquo;Open WhatsApp group&rdquo; button on Home.
        </p>
        <input
          aria-label="WhatsApp group invite link"
          className="field" type="url" inputMode="url" placeholder="https://chat.whatsapp.com/…"
          value={s.whatsappGroupUrl}
          onChange={(e) => update({ whatsappGroupUrl: e.target.value })}
        />
        {s.whatsappGroupUrl && !waValid(waLink(s.whatsappGroupUrl)) ? (
          <p className="text-xs text-[var(--color-critical-ink)]">That doesn&apos;t look like a WhatsApp link — it should start with https://chat.whatsapp.com/</p>
        ) : null}
        {/* Saving is also at the bottom of the page, past the templates; this one is right where you paste. */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} disabled={pending} className="btn btn-primary btn-sm">
            {pending ? <Spinner /> : null} Save link
          </button>
          {saved ? <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-positive-ink)]"><IconCheck size={14} /> {s.whatsappGroupUrl ? "Saved. Members now see it on Home." : "Saved."}</span> : null}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="t-h3">Automations</h2>
        <Switch
          checked={s.automations.birthdayShoutouts}
          onChange={(v) => update({ automations: { ...s.automations, birthdayShoutouts: v } })}
          label="Birthday shout-outs"
          hint="On each member's birthday, everyone in the set gets a notification inviting them to send a card. Only day and month are ever shown, and members who hide their birthday are skipped."
        />
        <Switch
          checked={s.automations.welcomeNewMembers}
          onChange={(v) => update({ automations: { ...s.automations, welcomeNewMembers: v } })}
          label="Welcome new members in chat"
          hint="When an admin approves someone, a welcome message is posted in the main channel using the welcome template below."
        />
        <Switch
          checked={s.automations.celebrationReminders}
          onChange={(v) => update({ automations: { ...s.automations, celebrationReminders: v } })}
          label="Count down to set celebrations"
          hint="Show the celebration dates below on everyone's Home screen with a countdown."
        />
      </section>

      <section className="space-y-3">
        <h2 className="t-h3">Celebration dates</h2>
        <p className="text-sm text-[var(--color-muted)]">Dates your set celebrates every year, such as Founders&apos; Day or your graduation anniversary.</p>
        {s.celebrations.length ? (
          <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)]">
            {s.celebrations.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-brand-soft)] text-center text-[0.68rem] font-semibold uppercase leading-tight text-[var(--color-brand-deep)]">
                  {MONTHS[c.month - 1]}<br />{c.day}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{c.title}</span>
                  {c.note ? <span className="block truncate text-xs text-[var(--color-subtle)]">{c.note}</span> : null}
                </span>
                <button
                  type="button"
                  onClick={() => update({ celebrations: s.celebrations.filter((x) => x.id !== c.id) })}
                  className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]"
                  aria-label={`Remove ${c.title}`}
                >
                  <IconTrash size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="grid gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-strong)] p-3 sm:grid-cols-[1fr_6rem_5rem_auto]">
          <input className="field" aria-label="Date name" maxLength={80} placeholder="Founders' Day" value={newDate.title} onChange={(e) => setNewDate({ ...newDate, title: e.target.value })} />
          <select className="field" value={newDate.month} onChange={(e) => setNewDate({ ...newDate, month: Number(e.target.value) })} aria-label="Month">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select className="field" value={newDate.day} onChange={(e) => setNewDate({ ...newDate, day: Number(e.target.value) })} aria-label="Day">
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
          <button type="button" onClick={addDate} className="btn btn-soft btn-sm">
            <IconPlus size={14} /> Add
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="t-h3">Message templates</h2>
          <button type="button" onClick={() => update({ templates: [...s.templates, { id: rid(), kind: "announcement", title: "New template", body: "" }] })} className="btn btn-ghost btn-sm">
            <IconPlus size={14} /> New template
          </button>
        </div>
        <p className="text-sm text-[var(--color-muted)]">
          Available when posting announcements. Placeholders: <code>{"{set}"}</code>, <code>{"{name}"}</code>, <code>{"{first}"}</code>, <code>{"{date}"}</code>, <code>{"{time}"}</code>, <code>{"{venue}"}</code>, <code>{"{occasion}"}</code>.
        </p>
        <ReorderList
          items={s.templates}
          getId={(t) => t.id}
          label="template"
          className="space-y-3"
          onReorder={(_ids, next) => {
            update({ templates: next });
            return null;
          }}
          renderItem={(t, controls) => (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4">
              <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:grid-cols-[auto_1fr_11rem_auto]">
                {controls}
                <input className="field" maxLength={80} value={t.title} onChange={(e) => setTemplate(t.id, { title: e.target.value })} aria-label="Template name" />
                <select className="field order-last col-span-3 sm:order-none sm:col-span-1" value={t.kind} onChange={(e) => setTemplate(t.id, { kind: e.target.value as MessageTemplate["kind"] })} aria-label="Used for">
                  <option value="announcement">Announcement</option>
                  <option value="welcome">Welcome message</option>
                  <option value="card">Greeting card</option>
                </select>
                <button type="button" onClick={() => update({ templates: s.templates.filter((x) => x.id !== t.id) })} className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]" aria-label="Delete template">
                  <IconTrash size={15} />
                </button>
              </div>
              <textarea className="field mt-2 text-sm" rows={4} maxLength={2000} value={t.body} onChange={(e) => setTemplate(t.id, { body: e.target.value })} aria-label="Template text" />
              <CharCount length={t.body.length} max={2000} />
              {t.kind === "welcome" ? (
                <label className="mt-2 flex items-center gap-2 text-xs">
                  <input
                    type="radio"
                    name="welcome-template"
                    checked={s.automations.welcomeTemplateId === t.id}
                    onChange={() => update({ automations: { ...s.automations, welcomeTemplateId: t.id } })}
                    className="accent-[var(--color-brand)]"
                  />
                  Use this for automatic welcomes
                </label>
              ) : null}
            </div>
          )}
        />
        <p className="text-xs text-[var(--color-subtle)]">Drag or use the arrows to set the order templates appear in when posting. Press Save to keep it.</p>
        <button type="button" onClick={() => update({ templates: DEFAULT_TEMPLATES })} className="text-xs font-medium text-[var(--color-brand-dark)] hover:underline">
          Restore the default templates
        </button>
      </section>

      <section className="space-y-3">
        <h2 className="t-h3">Community guidelines</h2>
        <p className="text-sm text-[var(--color-muted)]">Shown to members on the moderation and report screens.</p>
        <textarea className="field text-sm" aria-label="Community guidelines" rows={4} maxLength={4000} value={s.guidelines} onChange={(e) => update({ guidelines: e.target.value })} />
        <CharCount length={s.guidelines.length} max={4000} />
      </section>

      <div className="sticky bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.5rem)] z-10 flex items-center gap-3 rounded-full border border-[var(--color-line)] bg-[var(--color-surface)]/95 p-2 pl-4 shadow-lg backdrop-blur lg:bottom-4">
        <span className="flex-1 text-sm text-[var(--color-muted)]">{saved ? <span className="flex items-center gap-1.5 text-[var(--color-positive-ink)]"><IconCheck size={15} /> Saved</span> : "Changes apply to everyone in the set."}</span>
        <button type="button" onClick={save} disabled={pending} className="btn btn-primary btn-sm">
          {pending ? <><Spinner /> Saving…</> : "Save"}
        </button>
      </div>
    </div>
  );
}
