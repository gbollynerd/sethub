import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { LegalPage } from "@/components/site/legal-page";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({
  path: "/terms",
  title: "Terms of use",
  description: "The terms that apply when you use SetHub.",
});

const S = [
  { id: "agreement", title: "Agreement" },
  { id: "eligibility", title: "Eligibility and accounts" },
  { id: "sets", title: "Sets and administrators" },
  { id: "content", title: "Your content" },
  { id: "conduct", title: "Acceptable use" },
  { id: "money", title: "Dues and payments" },
  { id: "verification", title: "Set verification" },
  { id: "privacy", title: "Privacy" },
  { id: "availability", title: "Availability and changes" },
  { id: "ending", title: "Suspension and closing accounts" },
  { id: "liability", title: "Disclaimers and liability" },
  { id: "law", title: "Governing law" },
  { id: "changes", title: "Changes to these terms" },
  { id: "contact", title: "Contact" },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      sections={S}
      intro={<p>These terms apply when you use {SITE.name}. Please read them with our <Link className="link" href="/privacy">privacy policy</Link>.</p>}
    >
      <h2 id="agreement">1. Agreement</h2>
      <p>
        By creating an account or using {SITE.name}, you agree to these terms. If you do not agree, do not use{" "}
        {SITE.name}. &quot;We&quot; and &quot;us&quot; means {SITE.legalName}.
      </p>

      <h2 id="eligibility">2. Eligibility and accounts</h2>
      <ul>
        <li>You must be at least {SITE.minimumAge} years old.</li>
        <li>Use your real name and accurate school details.</li>
        <li>Keep your password safe. You are responsible for activity on your account.</li>
        <li>Tell us at <a href={`mailto:${SITE.emails.hello}`}>{SITE.emails.hello}</a> if you think someone else is using your account.</li>
      </ul>

      <h2 id="sets">3. Sets and administrators</h2>
      <p>
        A set is run by its owner and the administrators they appoint. They decide who joins, what roles members
        have and how the set uses {SITE.name}. If you create a set, you confirm that you are a member of that class
        and that you will manage it fairly. Owners can transfer ownership to another member.
      </p>
      <p>We are not responsible for decisions made by a set&apos;s administrators or members.</p>

      <h2 id="content">4. Your content</h2>
      <p>
        You own what you post. You give us permission to store, display and process it as needed to run{" "}
        {SITE.name} for the members who can see it. This permission ends when the content is deleted, except for
        copies kept in backups for a limited time or where the law requires us to keep them.
      </p>
      <p>Only post content you have the right to share, including photos of other people.</p>

      <h2 id="conduct">5. Acceptable use</h2>
      <p>You must not:</p>
      <ul>
        <li>harass, threaten or impersonate anyone;</li>
        <li>post unlawful, hateful, sexually explicit or misleading content;</li>
        <li>share other members&apos; personal details outside {SITE.name} without their permission;</li>
        <li>collect money under false pretences or misrepresent how money will be used;</li>
        <li>send spam or unsolicited advertising;</li>
        <li>try to access sets or data you are not allowed to see, or interfere with {SITE.name}&apos;s security;</li>
        <li>scrape, copy or resell the service or its data.</li>
      </ul>
      <p>Members can report content. Administrators and our team may remove content that breaks these rules.</p>

      <h2 id="money">6. Dues and payments</h2>
      <p>
        {SITE.name} is a record-keeping tool. We do not hold, transfer or process money. Members pay their
        association directly, for example by bank transfer, and the association is responsible for its own funds,
        accounts and taxes. Treasurers are responsible for confirming payments accurately. We are not a party to any
        payment between members and their association.
      </p>

      <h2 id="verification">7. Set verification</h2>
      <p>
        We check that a set&apos;s organisers represent their class before the set can collect dues or run fundraising.
        Verification reduces the risk of fraud but is not a guarantee. We may decline or remove verification at
        any time.
      </p>

      <h2 id="privacy">8. Privacy</h2>
      <p>
        Our <Link href="/privacy">privacy policy</Link> explains how we handle personal data. Set administrators must
        use members&apos; data only for the set&apos;s purposes.
      </p>

      <h2 id="availability">9. Availability and changes</h2>
      <p>
        We work to keep {SITE.name} available but cannot guarantee it will always be available or free of errors.
        We may add, change or remove features. If we stop offering {SITE.name}, we will give reasonable notice so
        sets can export their records.
      </p>

      <h2 id="ending">10. Suspension and closing accounts</h2>
      <p>
        You can close your account at any time by emailing <a href={`mailto:${SITE.emails.privacy}`}>{SITE.emails.privacy}</a>.
        We may suspend or close an account or set that breaks these terms or puts other users at risk. Where
        possible, we will tell you why.
      </p>

      <h2 id="liability">11. Disclaimers and liability</h2>
      <p>
        {SITE.name} is provided &quot;as is&quot;. To the extent the law allows, we are not liable for indirect or
        consequential losses, or for losses caused by other users, set administrators or third-party services.
        Nothing in these terms limits liability that cannot be limited by law.
      </p>

      <h2 id="law">12. Governing law</h2>
      <p>
        These terms are governed by the laws of {SITE.governingLaw}. If you live in another country, you keep any
        consumer rights that its laws give you.
      </p>

      <h2 id="changes">13. Changes to these terms</h2>
      <p>
        We may update these terms. The date at the top shows the latest version. If a change is significant, we will
        tell you in the app or by email before it takes effect.
      </p>

      <h2 id="contact">14. Contact</h2>
      <p>Questions about these terms: <a href={`mailto:${SITE.emails.hello}`}>{SITE.emails.hello}</a>.</p>
    </LegalPage>
  );
}
