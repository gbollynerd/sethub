// Shown inside the set's shell while a page loads, so a tap responds at once:
// a title, a line of text, then a few cards in the shape most pages take.
export default function SetPageLoading() {
  return (
    <div className="mx-auto max-w-[76rem]" role="status" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-3 h-9 w-48" />
      <div className="skeleton mb-7 h-5 w-full max-w-md" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card space-y-3 p-5">
            <div className="skeleton h-4 w-2/3" />
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
