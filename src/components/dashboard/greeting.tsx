"use client";

import { useEffect, useState } from "react";
import { greeting } from "@/lib/format";

/**
 * "Good morning / afternoon / evening" from the viewer's own device clock.
 * The server can't know the viewer's time, so the first paint says "Hello"
 * and switches to the right greeting as soon as the page loads.
 */
export function Greeting() {
  const [text, setText] = useState("Hello");
  useEffect(() => {
    const update = () => setText(greeting(new Date()));
    update();
    const t = setInterval(update, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  return <span suppressHydrationWarning>{text}</span>;
}
