import { pageMeta } from "@/lib/seo";

// The page itself is a client component, which can't export metadata.
export const metadata = pageMeta({
  path: "/forgot-password",
  title: "Reset your password",
  description: "Get a link to choose a new SetHub password.",
  index: false,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
