"use client";

import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { clampDelay, motion } from "../motion";

export type RevealProps = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  children: ReactNode;
  /** Retard de cascade en millisecondes, plafonné à 280 ms. */
  delay?: number;
  /** Révéler une seule fois puis garder visible (par défaut). */
  once?: boolean;
  /** Amplitude réduite pour du contenu dense. */
  variant?: "default" | "small";
};

/**
 * Révélation au défilement (opacité + translation verticale), réservée aux pages éditoriales.
 * Jamais sur les écrans de réservation, d'OTP, de participation, de sécurité ni d'administration.
 * Contenu visible sans JavaScript, avec animations réduites ou sans IntersectionObserver.
 */
export function Reveal({ children, delay = 0, once = true, variant = "default", className, style, ...rest }: RevealProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      setVisible(true);
      setReady(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setVisible(true);
          if (once) observer.unobserve(element);
        } else if (!once) {
          setVisible(false);
        }
      },
      { threshold: motion.viewport.amount, rootMargin: motion.viewport.margin },
    );

    observer.observe(element);
    setReady(true);

    return () => observer.disconnect();
  }, [once]);

  const mergedStyle: CSSProperties = { ...style, transitionDelay: `${clampDelay(delay)}ms` };
  const classes = ["ds-reveal", `ds-reveal--${variant}`, className].filter(Boolean).join(" ");

  return (
    <div ref={elementRef} className={classes} data-ready={ready ? "true" : "false"} data-visible={visible ? "true" : "false"} style={mergedStyle} {...rest}>
      {children}
    </div>
  );
}
