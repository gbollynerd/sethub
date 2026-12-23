import { IconGlobe, IconInstagram, IconLinkedin, IconMail, IconWhatsapp } from "@/components/icons";
import { contactLinks, type BusinessContact } from "@/lib/business";

const ICONS = { whatsapp: IconWhatsapp, instagram: IconInstagram, linkedin: IconLinkedin, website: IconGlobe, email: IconMail };

/** Icon links for whichever contact details the business filled in. */
export function ContactLinks({ business, className = "" }: { business: BusinessContact; className?: string }) {
  const links = contactLinks(business);
  if (!links.length) return null;
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label={`Contact ${business.name}`}>
      {links.map(({ kind, label, href }) => {
        const Icon = ICONS[kind];
        return (
          <li key={kind}>
            <a
              href={href}
              {...(kind === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" })}
              className="btn btn-ghost !p-0 h-11 w-11"
              aria-label={`${business.name}: ${label}`}
              title={label}
            >
              <Icon size={19} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
