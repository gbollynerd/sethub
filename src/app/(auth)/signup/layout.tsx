import { pageMeta } from "@/lib/seo";

// The page itself is a client component, which can't export metadata.
export const metadata = pageMeta({
  path: "/signup",
  title: "Create your account",
  description: "Create a free SetHub account and join your graduating class. One account works for every school you attended.",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
