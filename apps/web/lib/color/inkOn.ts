"use client";

import { useEffect, useState, type RefObject } from "react";
import { inkOn } from "./ink";

export { inkOn };

/**
 * Text color for content placed on the profile's accent color (--vc-accent).
 * Themes pick accents freely, so "page background on accent" can be unreadable
 * (cream on gold); this reads the real accent and returns black or white.
 */
export function useInkOnAccent(ref: RefObject<HTMLElement | null>, fallback = "#0a0a0a") {
  const [ink, setInk] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const accent = getComputedStyle(el).getPropertyValue("--vc-accent").trim();
    if (accent) setInk(inkOn(accent));
  });
  return ink;
}
