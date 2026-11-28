"use client";

import { motion, useReducedMotion } from "framer-motion";
import { type ReactNode, useCallback, useState } from "react";
import { PageLoader } from "@/components/common/PageLoader";

interface HomeExperienceProps {
  header: ReactNode;
  hero: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}

export function HomeExperience({
  header,
  hero,
  children,
  footer,
}: HomeExperienceProps) {
  const prefersReducedMotion = useReducedMotion();
  const [revealReady, setRevealReady] = useState(false);

  const handleLoaderComplete = useCallback(() => {
    setRevealReady(true);
  }, []);

  const shouldAnimate = revealReady && !prefersReducedMotion;

  return (
    <>
      <PageLoader onComplete={handleLoaderComplete} />

      <div className="flex min-h-screen flex-col">
        <motion.div
          className="fixed top-0 left-0 right-0 z-50 bg-transparent"
          initial={false}
          animate={
            prefersReducedMotion
              ? { opacity: 1, y: 0 }
              : shouldAnimate
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: -10 }
          }
          transition={{
            duration: prefersReducedMotion ? 0 : 0.55,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {header}
        </motion.div>

        <main className="flex-1">
          <motion.div
            initial={false}
            animate={
              prefersReducedMotion
                ? { opacity: 1, y: 0 }
                : shouldAnimate
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 18 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.7,
              delay: prefersReducedMotion ? 0 : 0.12,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {hero}
          </motion.div>

          {children}
        </main>

        {footer}
      </div>
    </>
  );
}
