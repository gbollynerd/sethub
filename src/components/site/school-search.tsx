"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { IconArrow, IconSchool, IconSearch } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";

type School = { id: string; name: string; short_name: string | null; type: string; city: string | null; state: string | null };

const TYPE_LABEL: Record<string, string> = {
  secondary_school: "Secondary school",
  university: "University",
  polytechnic: "Polytechnic",
  college_of_education: "College of education",
  technical_school: "Technical school",
  primary_school: "Primary school",
  vocational: "Vocational institution",
  seminary: "Seminary",
};

/** Sign-up first, then straight into "Find your set" with this school already searched. */
function joinHref(name: string) {
  const next = `/onboarding/join?school=${encodeURIComponent(name)}`;
  return `/signup?next=${encodeURIComponent(next)}`;
}

/**
 * "Find your school" on the public home page. Searches the school directory
 * (names and places only, through the search_schools function), and sends the
 * visitor to sign up with their school already picked out.
 */
export function SchoolSearch() {
  const inputId = useId();
  const resultsId = useId();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<School[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      const { data, error } = await createClient().rpc("search_schools", { p_q: term });
      if (cancelled) return;
      setFailed(Boolean(error));
      setResults(error ? [] : ((data ?? []) as School[]));
      setLoading(false);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const term = q.trim();
  const status =
    term.length < 2
      ? ""
      : loading
        ? "Searching…"
        : results && results.length
          ? `${results.length} ${results.length === 1 ? "school" : "schools"} found`
          : "No schools found";

  return (
    <div className="mx-auto w-full max-w-2xl">
      <label htmlFor={inputId} className="block text-center font-display text-[1.15rem] font-semibold sm:text-[1.3rem]">
        Find your school
      </label>
      <p className="mt-1 text-center text-sm text-[var(--color-muted)]">
        Secondary schools, universities, polytechnics and colleges.
      </p>
      <div className="relative mt-4">
        <IconSearch size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]" />
        <input
          id={inputId}
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder="Type your school's name, e.g. Mayflower"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-describedby={resultsId}
          className="field h-14 w-full rounded-[var(--radius-pill)] pl-11 pr-4 text-base"
        />
      </div>
      <p id={resultsId} role="status" aria-live="polite" className="sr-only">{status}</p>

      {term.length >= 2 && !loading && results ? (
        <div className="mt-3 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
          {results.length ? (
            <ul className="divide-y divide-[var(--color-line)]">
              {results.map((s) => (
                <li key={s.id}>
                  <Link
                    href={joinHref(s.name)}
                    className="flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-[var(--color-canvas-2)] focus-visible:bg-[var(--color-canvas-2)]"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-strong)]">
                      <IconSchool size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.95rem] font-semibold">{s.name}</span>
                      <span className="block truncate text-xs text-[var(--color-muted)]">
                        {[TYPE_LABEL[s.type] ?? "School", [s.city, s.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-sm font-semibold text-[var(--color-brand-strong)] sm:inline">Find your set</span>
                    <IconArrow size={16} className="shrink-0 text-[var(--color-brand-strong)]" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-4 text-sm">
              <p className="font-semibold">
                {failed ? "Search isn’t available right now." : `We couldn’t find “${term}” yet.`}
              </p>
              <p className="mt-1 text-[var(--color-muted)]">
                {failed
                  ? "Sign up and search the full directory from inside SetHub."
                  : "Sign up and recommend your school. We add new schools quickly."}
              </p>
              <Link
                href={failed ? "/signup?next=%2Fonboarding%2Fjoin" : "/signup?next=%2Fonboarding%2Frecommend"}
                className="btn btn-primary btn-sm mt-3"
              >
                {failed ? "Find your set" : "Recommend my school"}
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
