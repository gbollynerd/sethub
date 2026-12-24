// Neutral placeholder so this page doesn't borrow the People list skeleton.
export default function Loading() {
  return (
    <div className="mx-auto max-w-[76rem]" role="status" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-4 h-40 w-full" />
      <div className="skeleton mb-3 h-6 w-48" />
      <div className="skeleton h-24 w-full" />
    </div>
  );
}
