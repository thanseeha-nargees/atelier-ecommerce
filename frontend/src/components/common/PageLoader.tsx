"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

interface PageLoaderProps {
  onComplete?: () => void;
  storageKey?: string;
}

const DEFAULT_STORAGE_KEY = "atelier_initial_loader_seen";
const MIN_DISPLAY_MS = 1000;
const MAX_WAIT_MS = 4000;

export function PageLoader({
  onComplete,
  storageKey = DEFAULT_STORAGE_KEY,
}: PageLoaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isVisible, setIsVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem(storageKey) === "1";
    } catch {
      alreadySeen = false;
    }

    if (alreadySeen) {
      const immediateRaf = window.requestAnimationFrame(() => {
        onCompleteRef.current?.();
      });
      return () => window.cancelAnimationFrame(immediateRaf);
    }

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    let pageReady = document.readyState === "complete";
    let rafId = 0;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    let finished = false;
    let shown = false;
    let visibleAt = performance.now();

    const finishLoading = () => {
      if (finished) return;
      finished = true;
      setProgress(100);
      try {
        window.sessionStorage.setItem(storageKey, "1");
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      fadeTimer = setTimeout(() => {
        setIsVisible(false);
      }, prefersReducedMotion ? 40 : 120);
    };

    const handleWindowLoad = () => {
      pageReady = true;
    };

    if (!pageReady) {
      window.addEventListener("load", handleWindowLoad, { once: true });
    }

    // Safety fallback so the preloader can never remain stuck indefinitely
    safetyTimer = setTimeout(() => {
      pageReady = true;
      finishLoading();
    }, MAX_WAIT_MS);

    const tick = (now: number) => {
      if (!shown) {
        shown = true;
        visibleAt = now;
        setIsVisible(true);
      }

      const elapsed = now - visibleAt;
      const ratio = Math.min(1, elapsed / MIN_DISPLAY_MS);
      const eased = 1 - Math.pow(1 - ratio, 2);
      const targetProgress = pageReady
        ? Math.round(eased * 100)
        : Math.min(88, Math.round(eased * 88));
      setProgress(targetProgress);

      if (pageReady && elapsed >= MIN_DISPLAY_MS) {
        finishLoading();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (fadeTimer) clearTimeout(fadeTimer);
      if (safetyTimer) clearTimeout(safetyTimer);
      window.removeEventListener("load", handleWindowLoad);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [prefersReducedMotion, storageKey]);

  return (
    <AnimatePresence
      onExitComplete={() => {
        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
        onCompleteRef.current?.();
      }}
    >
      {isVisible ? (
        <motion.div
          key="atelier-page-loader"
          role="status"
          aria-live="polite"
          aria-label="Loading ATELIER"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: {
              duration: prefersReducedMotion ? 0.15 : 0.45,
              ease: [0.22, 1, 0.36, 1],
            },
          }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FBF9F6] px-6 text-[#3D0014] select-none"
        >
          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, y: 6 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.45,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex flex-col items-center"
            >
              <span className="h-px w-10 bg-[#D8C4A8]" />

              <span className="mt-7 font-serif text-4xl font-normal tracking-[0.34em] text-[#3D0014] sm:text-5xl md:text-6xl">
                ATELIER
              </span>

              <span className="mt-4 text-[10px] font-medium uppercase tracking-[0.3em] text-[#5A1428] sm:text-[11px]">
                CURATED FASHION &amp; HOME LIVING
              </span>
            </motion.div>

            {/* Restrained Burgundy & Champagne Loading Line */}
            <div className="mt-9 w-48 sm:w-60">
              <div className="relative h-[1.5px] w-full overflow-hidden bg-[#E8E2DA]">
                <motion.div
                  className="h-full origin-left bg-[#3D0014]"
                  initial={{ scaleX: prefersReducedMotion ? 1 : 0.08 }}
                  animate={{ scaleX: Math.max(0.08, progress / 100) }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.2,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
                {!prefersReducedMotion ? (
                  <motion.div
                    className="absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-[#D8C4A8]/70 to-transparent"
                    animate={{ x: ["-100%", "420%"] }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.4,
                      ease: "easeInOut",
                    }}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
