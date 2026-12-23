import Link from "next/link";
import { Avatar, Badge } from "@/components/ui";
import { IconPin } from "@/components/icons";
import { ContactLinks } from "@/components/business/contact-links";
import { CARD_OFFERINGS, placeLabel, type BusinessContact } from "@/lib/business";

export type BusinessCardData = BusinessContact & {
  id: string;
  category: string | null;
  description: string | null;
  logo_url: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  offerings: string[] | null;
};

export function BusinessCard({ business: b, owner }: {
  business: BusinessCardData;
  owner: { name: string; avatar: string | null; href: string } | null;
}) {
  const place = placeLabel(b);
  return (
    <article className="card card-hover flex min-w-0 flex-col p-5">
      <div className="flex items-start gap-3.5">
        <Avatar name={b.name} src={b.logo_url} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 break-words font-display text-[1rem] font-semibold leading-snug">{b.name}</h2>
          {b.category ? <p className="text-sm text-[var(--color-muted)]">{b.category}</p> : null}
        </div>
      </div>

      {b.description ? (
        <p className="mt-3 line-clamp-3 break-words text-sm leading-relaxed text-[var(--color-ink-2)]">{b.description}</p>
      ) : null}

      {b.offerings?.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Products and services">
          {b.offerings.slice(0, CARD_OFFERINGS).map((o) => <Badge key={o}>{o}</Badge>)}
          {b.offerings.length > CARD_OFFERINGS ? <Badge>+{b.offerings.length - CARD_OFFERINGS} more</Badge> : null}
        </div>
      ) : null}

      {place ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--color-subtle)]">
          <IconPin size={13} className="shrink-0" /> <span className="min-w-0 break-words">{place}</span>
        </p>
      ) : null}

      <div className="mt-auto pt-4">
        <div className="space-y-3 border-t border-[var(--color-line)] pt-4">
          {owner ? (
            <Link href={owner.href} className="flex min-w-0 items-center gap-2 text-sm">
              <Avatar name={owner.name} src={owner.avatar} size={26} />
              <span className="truncate font-medium">{owner.name}</span>
            </Link>
          ) : null}
          <ContactLinks business={b} />
        </div>
      </div>
    </article>
  );
}
