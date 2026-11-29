"use client";

import { useSyncExternalStore } from "react";

const HOVER_MEDIA_QUERY = "(hover: hover) and (pointer: fine)";

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(HOVER_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(HOVER_MEDIA_QUERY).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Returns true only on devices with a fine pointer that supports true hover,
 * preventing mobile touch taps from triggering hover animations and image mounts.
 */
export function useCanHover(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
