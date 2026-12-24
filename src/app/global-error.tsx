"use client";

/** Last resort: the root layout itself failed, so there are no styles or fonts to rely on. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const button = { font: "inherit", fontWeight: 600, borderRadius: 999, padding: "0.75rem 1.5rem", cursor: "pointer", textDecoration: "none" };
  return (
    <html lang="en">
      <body className="ge" style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <meta name="color-scheme" content="light dark" />
        <style>{".ge{background:#F6F4EC;color:#1B1B2F}@media (prefers-color-scheme:dark){.ge{background:#14141F;color:#F3F1E8}}"}</style>
        <title>Something went wrong · SetHub</title>
        <main role="alert" style={{ padding: "2rem", maxWidth: "32rem" }}>
          <h1 style={{ fontSize: "1.75rem", margin: 0 }}>SetHub couldn&apos;t load</h1>
          <p style={{ lineHeight: 1.6 }}>It&apos;s a problem on our side, not something you did. Try again, or come back in a few minutes.</p>
          <p style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={reset} style={{ ...button, border: 0, background: "#067178", color: "#fff" }}>Try again</button>
            {/* A full page load, since the app's own navigation may be what broke. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ ...button, border: "1px solid currentColor", color: "inherit" }}>Go to the home page</a>
          </p>
          {error.digest ? <p style={{ fontSize: "0.8rem" }}>Code: {error.digest}</p> : null}
        </main>
      </body>
    </html>
  );
}
