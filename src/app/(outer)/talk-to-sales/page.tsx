import { pageMeta } from "@/lib/seo";
import { PageHero } from "@/components/site/page-hero";
import { Reveal } from "@/components/reveal";
import { IconCheck } from "@/components/icons";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({
  path: "/talk-to-sales",
  title: "Talk to us",
  description: "Get help bringing SetHub to your association, school or old students body.",
});

const HELP = [
  "Setting up several sets from the same school",
  "Departments, roles and EXCO permissions",
  "Moving member lists and records into SetHub",
  "School projects shared across sets",
  "Training for your EXCO and treasurer",
];

export default function TalkToSalesPage() {
  const subject = encodeURIComponent("SetHub for our association");
  const body = encodeURIComponent("School:\nGraduating years:\nApproximate number of members:\nWhat we need help with:\n");
  return (
    <div>
      <PageHero
        eyebrow="Talk to us"
        title="Bring SetHub to your association"
        lead="We help old students associations and schools set up SetHub for several sets at once."
        photo="contactDesk"
      />
      <section className="mx-auto grid max-w-[76rem] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2">
        <Reveal>
          <h2 className="t-h2">What we can help with</h2>
          <ul className="mt-6 space-y-3">
            {HELP.map((h) => (
              <li key={h} className="flex gap-3">
                <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconCheck size={12} /></span>
                {h}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={80}>
          <div className="card p-7">
            <h2 className="t-h2">Email us</h2>
            <p className="mt-3 text-[var(--color-muted)]">Tell us your school, graduating years, roughly how many members you have and what you need help with.</p>
            <p className="mt-5 font-semibold"><a className="link" href={`mailto:${SITE.emails.sales}`}>{SITE.emails.sales}</a></p>
            <a href={`mailto:${SITE.emails.sales}?subject=${subject}&body=${body}`} className="btn btn-primary mt-6 w-full">Write an email</a>
            <p className="mt-4 text-xs text-[var(--color-subtle)]">For a single class set, you don&apos;t need to contact us. You can create your set yourself.</p>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
