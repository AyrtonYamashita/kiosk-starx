"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import {
  ReducedMotionConfig,
  blur,
  transition,
  useTempoTransition,
} from "@animate-ui/react/utils/motion";
import s from "./SwapText.module.css";

/**
 * Texto que troca no lugar (receita swap do Animate UI): o valor antigo sai e o novo entra com fade e um leve
 * desfoque, sem mexer no tamanho nem na posição. Troca quando `swapKey` muda; nada anima na primeira vez.
 */
export function SwapText({
  swapKey,
  children,
}: {
  swapKey: string | number;
  children: ReactNode;
}) {
  const swap = useTempoTransition(transition.swap);
  return (
    <ReducedMotionConfig>
      <span className={s.wrap}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={swapKey}
            className={s.item}
            initial={{ opacity: 0, filter: blur.icon }}
            animate={{ opacity: 1, filter: "blur(0px)", transition: swap }}
            exit={{ opacity: 0, filter: blur.icon, transition: swap }}
          >
            {children}
          </motion.span>
        </AnimatePresence>
      </span>
    </ReducedMotionConfig>
  );
}
