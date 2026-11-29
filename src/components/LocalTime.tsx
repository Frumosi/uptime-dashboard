"use client";

/** Shows a time in the visitor's own time zone (the server only knows UTC). */
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function LocalTime({ iso, relative = false }: { iso: string; relative?: boolean }) {
  const text = useSyncExternalStore(
    subscribe,
    () => (relative ? timeAgo(iso) : new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })),
    () => new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC",
  );
  return <time dateTime={iso}>{text}</time>;
}

function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
