import { jsonLd, pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/page-hero";
import { IconChevronDown } from "@/components/icons";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({
  path: "/faqs",
  title: "FAQs",
  description: "Answers to common questions about SetHub.",
});

const SECTIONS: Array<{ title: string; items: Array<[string, React.ReactNode]> }> = [
  {
    title: "Getting started",
    items: [
      ["How do I join my set?", "Create an account, search for your school, pick your graduating year and request to join. An administrator of the set approves your request. If you have an invite link, you can join through it."],
      ["My set isn't on SetHub. What do I do?", "Create it. SetHub sets up channels, roles, EXCO positions and a finance ledger for you. Then share your invite link with your classmates."],
      ["My school isn't in the list.", "Recommend it from the onboarding screen. Our team reviews every recommendation and adds the school to the directory once it is approved."],
      ["Can I belong to more than one set?", "Yes. One account works for every set you belong to, such as your secondary school and your university. You can switch between them at any time."],
      ["Can I sign in with Google?", "Yes. You can sign up and sign in with Google or with an email and password."],
      ["Is there a mobile app?", <>SetHub works in any phone browser, and you can add it to your home screen so it opens like an app, with notifications. <Link className="link" href="/#get-the-app">See how to install it</Link>.</>],
      ["Is SetHub free?", <>Yes. SetHub is free for members and free to run a set. If your association needs help with setup or has several sets, <Link className="link" href="/talk-to-sales">talk to us</Link>.</>],
      ["Do we need a registered association?", "No. Any graduating class can create a set. Before a set can collect dues or run fundraising, the SetHub team checks that its organisers represent the class."],
      ["What if only half the class joins?", "That's normal at the start. Everything works with a few members, and each person who joins can share the invite link in the class WhatsApp group. Organisers can also send classmates a personal invite message one by one."],
    ],
  },
  {
    title: "Privacy and safety",
    items: [
      ["Who can see my profile?", "Only approved members of the sets you belong to. You choose who can see your phone number, birthday and location."],
      ["Who can see my phone number?", "By default, only members of your sets. In My account, under Privacy, you can change it to administrators only or only you. The same goes for your WhatsApp button, email, birthday and location."],
      ["What is a verified set?", "The SetHub team checks that the people running a set represent the class. A set must be verified before it can collect dues or run fundraising."],
      ["Do you sell my data or show ads?", "No. We don't sell personal data and we don't show ads."],
      ["How do I delete my account?", <>Go to My account → Your data and choose <strong>Delete my account</strong>. You have 30 days to change your mind. If you run a set, hand it over to another member first. You can also download a copy of your data there. Stuck? Email <a className="link" href={`mailto:${SITE.emails.privacy}`}>{SITE.emails.privacy}</a>.</>],
    ],
  },
  {
    title: "Money",
    items: [
      ["Does SetHub hold our money?", "No. Members pay into your association's own bank account. They then record the payment in SetHub and upload proof, and the treasurer confirms it."],
      ["Who can see the finances?", "Every member can see the ledger and the balance. Details such as who paid and receipts are visible only to people with finance permissions."],
      ["Can the treasurer export records for the AGM?", "Yes. Treasurers can download CSV files and a printable statement of dues, payments and expenses."],
    ],
  },
  {
    title: "Running a set",
    items: [
      ["Do we have to leave our WhatsApp group?", "No. Keep your group chat. You can share invite links and announcements from SetHub to WhatsApp."],
      ["Can departments have their own space?", "Yes. In university sets, each department can have its own channels, announcements, events and dues."],
      ["Who can manage members and money?", "The owner and administrators decide what each role can do. For example, a treasurer can manage finances without being able to change roles."],
      ["What happens when the EXCO changes?", "Records stay with the set. The owner can transfer ownership to the new president, and past administrations can be kept in the EXCO history."],
      ["Are elections anonymous?", "Yes. Ballots are secret. Each voter gets a receipt to confirm their vote was counted."],
    ],
  },
];

export default function FaqsPage() {
  // Only answers written as plain text; the ones with links are left out.
  const plain = SECTIONS.flatMap((x) => x.items).filter((i): i is [string, string] => typeof i[1] === "string");
  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@type": "FAQPage",
          mainEntity: plain.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
        })}
      />
      <PageHero eyebrow="FAQs" title="Frequently asked questions" lead="Can't find an answer? Email us and we'll help." />
      <div className="mx-auto grid max-w-[76rem] gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="FAQ sections" className="hidden lg:block">
          <ul className="sticky top-24 space-y-2 text-sm">
            {SECTIONS.map((s) => (
              <li key={s.title}><a className="text-[var(--color-muted)] hover:text-[var(--color-ink)]" href={`#${slug(s.title)}`}>{s.title}</a></li>
            ))}
          </ul>
        </nav>
        <div className="space-y-14">
          {SECTIONS.map((s, si) => (
            <section key={s.title} id={slug(s.title)} className="scroll-mt-24">
              <Reveal><h2 className="t-h2">{s.title}</h2></Reveal>
              <div className="mt-5 space-y-2.5">
                {s.items.map(([q, a], i) => (
                  // Same `name` = only one question open at a time (native accordion).
                  <details key={q} name="faq" open={si === 0 && i === 0} className="faq">
                    <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-[1rem] font-semibold">
                      <span>{q}</span>
                      <span className="faq-icon grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--color-canvas-2)] text-[var(--color-ink)]">
                        <IconChevronDown size={16} />
                      </span>
                    </summary>
                    <div className="faq-body px-5 pb-5 pr-14 text-[0.97rem] leading-relaxed text-[var(--color-muted)]">{a}</div>
                  </details>
                ))}
              </div>
            </section>
          ))}
          <div className="card p-6">
            <h2 className="t-h3">Still have a question?</h2>
            <p className="mt-2 text-[var(--color-muted)]">Email <a className="link" href={`mailto:${SITE.emails.hello}`}>{SITE.emails.hello}</a>.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
