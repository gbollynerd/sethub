import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { LegalPage } from "@/components/site/legal-page";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({
  path: "/privacy",
  title: "Privacy policy",
  description: "How SetHub collects, uses and protects personal data.",
});

const S = [
  { id: "who", title: "Who we are" },
  { id: "collect", title: "Data we collect" },
  { id: "use", title: "How we use it" },
  { id: "bases", title: "Legal bases" },
  { id: "see", title: "Who can see your data" },
  { id: "processors", title: "Service providers" },
  { id: "transfers", title: "International transfers" },
  { id: "retention", title: "How long we keep it" },
  { id: "rights", title: "Your rights" },
  { id: "security", title: "Security" },
  { id: "age", title: "Age limit" },
  { id: "cookies", title: "Cookies" },
  { id: "changes", title: "Changes" },
  { id: "contact", title: "Contact" },
];

export default function PrivacyPage() {
  const mail = <a href={`mailto:${SITE.emails.privacy}`}>{SITE.emails.privacy}</a>;
  return (
    <LegalPage
      title="Privacy policy"
      sections={S}
      intro={
        <p>
          This policy explains what personal data {SITE.name} collects, why, who can see it and the choices you have.
          It applies to {SITE.url.replace("https://", "")} and the {SITE.name} app. We follow the Nigeria Data
          Protection Act 2023 and, for people in the European Economic Area and the United Kingdom, the GDPR and UK GDPR.
        </p>
      }
    >
      <h2 id="who">1. Who we are</h2>
      <p>
        {SITE.legalName} operates {SITE.name} and is the data controller for the account and platform data described
        here. Each set&apos;s owner and administrators decide how their set uses {SITE.name}, for example which members to
        approve and what to post.
      </p>

      <h2 id="collect">2. Data we collect</h2>
      <h3>Data you give us</h3>
      <ul>
        <li><strong>Account:</strong> name, email address and password. Passwords are stored as secure hashes by our authentication provider.</li>
        <li><strong>Google sign-in:</strong> if you sign in with Google, we receive your name, email address and profile photo from Google.</li>
        <li><strong>Profile:</strong> details you choose to add, such as nickname, photo, phone number, date of birth, location, occupation, employer, house, hostel, department, clubs and prefect roles.</li>
        <li><strong>Content:</strong> messages, announcements, posts, comments, greeting cards, photos, documents, poll and quiz answers, event RSVPs and election ballots.</li>
        <li><strong>Payments:</strong> records of dues payments, including amount, date, reference and any proof of payment you upload. {SITE.name} does not collect card or bank login details and does not process payments.</li>
        <li><strong>Messages to us:</strong> emails and support requests.</li>
      </ul>
      <h3>Data we collect automatically</h3>
      <ul>
        <li><strong>Technical data:</strong> IP address, browser and device type, and request logs, kept by our hosting providers for security and troubleshooting.</li>
        <li><strong>Cookies and local storage:</strong> see our <Link href="/cookies">cookie policy</Link>. We do not use advertising or analytics cookies. We count visits with Vercel Web Analytics, which uses no cookies and doesn&apos;t identify you.</li>
      </ul>

      <h2 id="use">3. How we use it</h2>
      <ul>
        <li>To create and run your account and the sets you belong to.</li>
        <li>To show your profile and content to the members you have allowed to see them.</li>
        <li>To send notifications about your sets, such as birthdays, events, elections and dues.</li>
        <li>To verify that a set&apos;s organisers represent their class.</li>
        <li>To keep {SITE.name} secure, prevent abuse and enforce our <Link href="/terms">terms of use</Link>.</li>
        <li>To respond to your questions and requests.</li>
        <li>To meet legal obligations.</li>
      </ul>
      <p>We do not sell personal data, show advertising or use your data to train AI models.</p>

      <h2 id="bases">4. Legal bases</h2>
      <ul>
        <li><strong>Contract:</strong> to provide the service you signed up for.</li>
        <li><strong>Legitimate interests:</strong> to keep the platform secure, prevent fraud and improve {SITE.name}.</li>
        <li><strong>Consent:</strong> for optional profile details, device notifications and preference cookies. You can withdraw consent at any time.</li>
        <li><strong>Legal obligation:</strong> where the law requires us to keep or disclose data.</li>
      </ul>

      <h2 id="see">5. Who can see your data</h2>
      <ul>
        <li><strong>Members of your sets:</strong> your name, photo and school details. Your phone number, date of birth and location follow the privacy settings you choose.</li>
        <li><strong>Set administrators:</strong> membership requests, roles and moderation reports for their set.</li>
        <li><strong>People with finance permissions:</strong> who paid, payment references and proof of payment. Other members see totals and the ledger.</li>
        <li><strong>{SITE.name} staff:</strong> only when needed to verify sets, provide support, investigate abuse or meet legal obligations.</li>
        <li><strong>Authorities:</strong> when required by law or to protect someone&apos;s safety.</li>
      </ul>
      <p>Election ballots are secret.</p>

      <h2 id="processors">6. Service providers</h2>
      <p>We use these providers to run {SITE.name}. They process data only on our instructions.</p>
      <ul>
        <li><strong>Supabase:</strong> database, authentication and file storage.</li>
        <li><strong>Vercel:</strong> website hosting and image delivery.</li>
        <li><strong>Google:</strong> sign-in, if you choose to sign in with Google.</li>
      </ul>

      <h2 id="transfers">7. International transfers</h2>
      <p>
        Our providers may store and process data outside Nigeria and the European Economic Area, including in the
        United States. Where this happens, we rely on safeguards permitted by law, such as standard contractual clauses.
      </p>

      <h2 id="retention">8. How long we keep it</h2>
      <ul>
        <li>Account and profile data: while your account is open.</li>
        <li>Content you post in a set: while the set exists, unless you or an administrator delete it.</li>
        <li>Financial records and audit logs: for up to 6 years, so associations can meet accounting and audit needs.</li>
        <li>Technical logs: for a short period, usually no more than 30 days.</li>
      </ul>
      <p>
        You can delete your account yourself under My account → Your data. We wait 30 days so you can change your
        mind, then wipe your name, photo, contact details and profile, remove you from every set and close the
        account. Payments, messages and votes that form part of a set&apos;s records stay, shown as &ldquo;Former
        member&rdquo;, so the set&apos;s finances and history remain accurate.
      </p>

      <h2 id="rights">9. Your rights</h2>
      <p>Depending on where you live, you have the right to:</p>
      <ul>
        <li>access the personal data we hold about you;</li>
        <li>correct inaccurate data;</li>
        <li>delete your data;</li>
        <li>restrict or object to some processing;</li>
        <li>receive your data in a portable format;</li>
        <li>withdraw consent at any time.</li>
      </ul>
      <p>
        You can edit most of your profile and privacy settings in the app, download a copy of your data and delete
        your account under My account → Your data. For anything else, email {mail}. We reply
        within 30 days. You can also complain to the Nigeria Data Protection Commission or to the data protection
        authority where you live.
      </p>

      <h2 id="security">10. Security</h2>
      <p>
        Data is encrypted in transit. Access to each set is restricted to its approved members by database rules.
        No system is completely secure. If we learn of a breach that affects you, we will tell you and the relevant
        authority as the law requires.
      </p>

      <h2 id="age">11. Age limit</h2>
      <p>
        You must be at least {SITE.minimumAge} to use {SITE.name}. If we learn that someone younger has an account,
        we will delete it.
      </p>

      <h2 id="cookies">12. Cookies</h2>
      <p>
        We use only the cookies and browser storage described in our <Link href="/cookies">cookie policy</Link>. You can
        change your choices at any time.
      </p>

      <h2 id="changes">13. Changes</h2>
      <p>
        We will update this policy when our practices change and show the new date at the top. If a change is
        significant, we will tell you in the app or by email.
      </p>

      <h2 id="contact">14. Contact</h2>
      <p>Questions or requests about privacy: {mail}.</p>
    </LegalPage>
  );
}
