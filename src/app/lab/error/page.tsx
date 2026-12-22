import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Error page lab", robots: { index: false } };

/** Fails on purpose, to see the error page. Off unless LAYOUT_LAB=1. */
export default function ErrorLab() {
  if (process.env.LAYOUT_LAB !== "1") notFound();
  throw new Error("Error page lab");
}
