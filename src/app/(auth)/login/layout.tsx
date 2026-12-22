import { pageMeta } from "@/lib/seo";

// The page itself is a client component, which can't export metadata.
export const metadata = pageMeta({
  path: "/login",
  title: "Sign in",
  description: "Sign in to SetHub to see your set: classmates, birthdays, events and dues.",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
