import { safeNext } from "@/lib/safe-redirect";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { REQUESTED_PATH_HEADER } from "@/lib/requested-path";
import { REMEMBER_COOKIE, applyRemember, rememberFromCookie } from "@/lib/remember";

/** Public routes — everything else requires a session. */
const PUBLIC = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth",
  "/invite",
  "/legal",
  "/why-sethub",
  "/who-is-sethub-for",
  "/about",
  "/faqs",
  "/talk-to-sales",
  "/cookies",
  "/features",
  "/privacy",
  "/terms",
];

/** Routes whose top-level shell requires an authenticated member. Keeping this
 * explicit lets Next.js render its not-found page for unknown URLs instead of
 * treating every typo as a request to sign in. */
const PROTECTED = ["/app", "/account", "/s", "/print", "/sets", "/platform", "/onboarding", "/welcome"];

export async function updateSession(request: NextRequest) {
  request.headers.set(REQUESTED_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);

  // Fast path for signed-out visitors (most launch-day traffic): with no auth
  // cookie there is no session to check or refresh, so skip Supabase entirely.
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((p) => path === p || path.startsWith(`${p}/`));
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  if (!hasAuthCookie) {
    if (isProtected && !isPublic) return toLogin(request, path);
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const remember = rememberFromCookie(request.cookies.get(REMEMBER_COOKIE)?.value);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, applyRemember(options, remember, value)),
          );
        },
      },
    },
  );

  // Checks the session token's signature here (public signing key, kept in
  // memory) instead of asking Supabase Auth on every request. An expired token
  // is still refreshed, and the new cookies are written below.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? claimsData.claims : null;

  // Redirects are new responses, so they must carry any cookie changes made above:
  // without them a dead session is retried on every visit, and a refreshed one is
  // lost, leaving the browser with an already used token (which signs people out).
  const withSession = (redirect: NextResponse) => {
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!user && isProtected && !isPublic) return withSession(toLogin(request, path));

  if (user && (path === "/login" || path === "/signup")) {
    // Already signed in: go where the link meant to go (e.g. a school picked on
    // the home page), else the app.
    const next = safeNext(request.nextUrl.searchParams.get("next"), "/app");
    const redirect = new URL(next, request.url);
    return withSession(NextResponse.redirect(redirect));
  }

  return response;
}

function toLogin(request: NextRequest, path: string) {
  const redirect = request.nextUrl.clone();
  redirect.pathname = "/login";
  // Keep the whole address, query included, so a shared link opens after sign-in.
  redirect.search = "";
  redirect.searchParams.set("next", path + request.nextUrl.search);
  return NextResponse.redirect(redirect);
}
