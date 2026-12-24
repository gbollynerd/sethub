import { pageMeta } from "@/lib/seo";
import { CookieSettingsLink } from "@/components/consent/cookie-banner";

export const metadata = pageMeta({
  path: "/cookies",
  title: "Cookie policy",
  description: "The cookies and browser storage SetHub uses, what each one does and how to change your choice.",
});

const ROWS: Array<{ name: string; kind: "Strictly necessary" | "Preferences"; purpose: string; lasts: string; where: string }> = [
  { name: "sb-…-auth-token", kind: "Strictly necessary", purpose: "Keeps you signed in. Set by our authentication provider, Supabase.", lasts: "Until you sign out. If you untick “Keep me signed in”, until you close the browser.", where: "Cookie" },
  { name: "sb-…-auth-token-code-verifier", kind: "Strictly necessary", purpose: "Protects the Google sign-in round trip.", lasts: "A few minutes", where: "Cookie" },
  { name: "sethub_remember", kind: "Strictly necessary", purpose: "Remembers whether you asked to stay signed in on this device.", lasts: "400 days", where: "Cookie" },
  { name: "sethub_consent", kind: "Strictly necessary", purpose: "Remembers your cookie choices and when you made them.", lasts: "6 months, then we ask again", where: "Cookie" },
  { name: "sethub-sidebar-collapsed", kind: "Preferences", purpose: "Remembers whether you collapsed the sidebar.", lasts: "Until you clear it or withdraw consent", where: "Local storage" },
  { name: "sethub-install-dismissed-at, sethub-notify-asked-at", kind: "Preferences", purpose: "Stops the “install the app” and “turn on notifications” prompts reappearing for a week after you dismiss them.", lasts: "Until you clear it or withdraw consent", where: "Local storage" },
  { name: "sh-cards-opened, sh-cardwall-…", kind: "Preferences", purpose: "Remembers which card envelopes you've opened, and which card walls you've hidden.", lasts: "Until you clear it or withdraw consent", where: "Local storage" },
  { name: "sethub-settings-return", kind: "Preferences", purpose: "Sends “← Settings” back to the set you came from.", lasts: "Until you close the tab", where: "Session storage" },
];

export default function CookiePolicyPage() {
  return (
    <div className="mx-auto max-w-[52rem] px-5 py-14 sm:px-8">
      <p className="t-eyebrow">Privacy</p>
      <h1 className="t-h1 mt-2">Cookie policy</h1>
      <p className="t-lead mt-3">Last updated 22 December 2026</p>

      <div className="mt-8 space-y-4 text-[0.95rem] leading-relaxed text-[var(--color-ink-2)]">
        <p>
          SetHub uses a small number of cookies and similar browser storage. We don&apos;t use advertising cookies or
          cross-site tracking, and we don&apos;t sell or share what&apos;s stored.
        </p>
        <p>
          <strong>Strictly necessary</strong> items keep you signed in and secure and remember the choices you make
          here. The law allows these without consent because SetHub can&apos;t work without them.
        </p>
        <p>
          <strong>Preferences</strong> are small conveniences stored only on your device. We use them only if you
          choose “Accept all” or switch Preferences on. If you choose “Necessary only”, SetHub still works fully; it
          just won&apos;t remember those conveniences between visits.
        </p>
        <p>
          <strong>Keep me signed in on this device</strong> is a choice you make when you sign in. Leave it ticked on
          your own phone or laptop. Untick it on a shared or public computer, and you&apos;re signed out when the
          browser closes.
        </p>
      </div>

      <div tabIndex={0} role="region" aria-label="Cookies we use" className="mt-8 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)]">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-[var(--color-surface-2)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Name</th>
              <th scope="col" className="px-4 py-3 font-semibold">Type</th>
              <th scope="col" className="px-4 py-3 font-semibold">What it does</th>
              <th scope="col" className="px-4 py-3 font-semibold">How long</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-line)]">
            {ROWS.map((r) => (
              <tr key={r.name} className="align-top">
                <td className="px-4 py-3 font-mono text-xs">{r.name}<span className="mt-1 block font-sans text-[0.7rem] text-[var(--color-subtle)]">{r.where}</span></td>
                <td className="px-4 py-3">{r.kind}</td>
                <td className="px-4 py-3 text-[var(--color-ink-2)]">{r.purpose}</td>
                <td className="px-4 py-3 text-[var(--color-muted)]">{r.lasts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 space-y-4 text-[0.95rem] leading-relaxed text-[var(--color-ink-2)]">
        <h2 className="t-h3 text-[var(--color-ink)]">Changing your mind</h2>
        <p>
          You can change or withdraw your choice at any time. Withdrawing consent clears the preference items
          from this device straight away.
        </p>
        <CookieSettingsLink className="btn btn-primary btn-sm" />
        <p className="text-sm text-[var(--color-muted)]">
          Installing SetHub as an app or turning on notifications are separate choices your browser asks you about.
          To see how many people visit SetHub, we use Vercel Web Analytics. It stores nothing on your device, uses no
          cookies, can&apos;t follow you to other sites and doesn&apos;t know who you are. It counts page visits, the
          site that sent you, your country and your type of device. Private links, such as invite links and pages inside
          a set, are counted without their codes or IDs.
        </p>
      </div>
    </div>
  );
}
