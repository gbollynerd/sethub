import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";

const OTP_TYPES = new Set(["email", "recovery", "invite", "magiclink", "signup", "email_change"]);

/**
 * Lands every auth round-trip: email confirmation links, password resets and
 * Google sign-in. Exchanges the code for a session, makes sure we know
 * the person's name, then forwards to a same-site `next` path.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = safeNext(searchParams.get("next"));
  const providerError = searchParams.get("error_description") ?? searchParams.get("error");

  if (providerError) {
    // e.g. the person pressed Cancel on the Google / Apple screen.
    return NextResponse.redirect(`${origin}/login?error=oauth_cancelled`);
  }

  const supabase = await createClient();
  let ok = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as "email" | "recovery" | "invite" | "magiclink" | "signup" | "email_change",
      token_hash: tokenHash,
    });
    ok = !error;
  }

  if (!ok) return NextResponse.redirect(`${origin}/login?error=link_expired`);

  // Social sign-in may not give us a full name or an age confirmation; ask once on /welcome.
  if (next !== "/reset-password") {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("first_name, last_name, age_confirmed_at")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.first_name?.trim() || !profile?.last_name?.trim() || !profile?.age_confirmed_at) {
        return NextResponse.redirect(`${origin}/welcome?next=${encodeURIComponent(next)}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
