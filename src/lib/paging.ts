/** Shared helpers for paginated lists driven by ?page= and ?per= in the URL. */

export const PER_PAGE_OPTIONS = [24, 48, 96] as const;

export function readPaging(
  sp: { page?: string; per?: string },
  opts: { defaultPer?: number; allowed?: readonly number[] } = {},
) {
  const allowed = opts.allowed ?? PER_PAGE_OPTIONS;
  const fallback = opts.defaultPer ?? allowed[0];
  const perRaw = Number(sp.per);
  const per = allowed.includes(perRaw) ? perRaw : fallback;
  const pageRaw = Math.floor(Number(sp.page));
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  return { page, per, from: (page - 1) * per, to: page * per - 1 };
}

/** Clamp a requested page to the last page once the total is known. */
export function clampPage(page: number, per: number, total: number) {
  const pages = Math.max(1, Math.ceil(total / per));
  const p = Math.min(Math.max(1, page), pages);
  return { page: p, pages, from: (p - 1) * per, to: p * per - 1 };
}

/** Rebuild a URL keeping the current query string, with some keys changed. */
export function withParams(
  path: string,
  sp: Record<string, string | string[] | undefined>,
  changes: Record<string, string | number | null | undefined>,
) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string" && v !== "") q.set(k, v);
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === undefined || v === "") q.delete(k);
    else q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
