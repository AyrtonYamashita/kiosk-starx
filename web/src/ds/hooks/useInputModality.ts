"use client";

import { useEffect } from "react";

/** Marca no <html> se o último uso foi ponteiro ou teclado (`data-input`), para o anel de foco só aparecer no teclado. */
export function useInputModality() {
  useEffect(() => {
    const root = document.documentElement;
    const pointer = () => root.setAttribute("data-input", "pointer");
    const keyboard = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey && !e.altKey)
        root.setAttribute("data-input", "keyboard");
    };
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("keydown", keyboard, true);
    return () => {
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("keydown", keyboard, true);
      root.removeAttribute("data-input");
    };
  }, []);
}
