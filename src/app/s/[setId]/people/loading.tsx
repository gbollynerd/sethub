// Placeholder while People loads: header, search bar, then rows (phones)
// or cards (larger screens) in the shape the real content will take.
export default function PeopleLoading() {
  return (
    <div className="mx-auto max-w-[76rem]" aria-busy="true" aria-label="Loading people">
      <div className="skeleton mb-3 h-9 w-40" />
      <div className="skeleton mb-6 h-5 w-full max-w-md" />
      <div className="skeleton mb-5 h-11 w-full" />
      <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0 sm:hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="flex min-h-16 items-center gap-3 px-3.5 py-2.5">
            <div className="skeleton h-10 w-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3.5 w-1/2" />
              <div className="skeleton h-3 w-1/3" />
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="card flex items-center gap-3.5 p-4">
            <div className="skeleton h-[52px] w-[52px] shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3.5 w-2/3" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
