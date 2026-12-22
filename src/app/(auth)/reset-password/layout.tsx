import { pageMeta } from "@/lib/seo";

// The page itself is a client component, which can't export metadata.
export const metadata = pageMeta({
  path: "/reset-password",
  title: "Choose a new password",
  description: "Choose a new password for your SetHub account.",
  index: false,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
