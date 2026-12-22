"use client";

import { useParams } from "next/navigation";
import { ErrorScreen } from "@/components/error-screen";

/** Inside a set the menus stay on screen, so only the page content is replaced. */
export default function SetError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { setId } = useParams<{ setId: string }>();
  return <ErrorScreen error={error} reset={reset} home={`/s/${setId}`} homeLabel="Back to dashboard" />;
}
