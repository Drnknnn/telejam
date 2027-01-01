"use client";

import { useEffect, useRef } from "react";

interface Props {
  /** Inhalt des Knopfs */
  trigger: React.ReactNode;
  label?: string;
  className?: string;
  /** Lage und Größe des Menüs */
  panel?: string;
  children: React.ReactNode;
}

/** Aufklappmenü. Schließt nach einer Auswahl, bei Klick daneben und mit Escape. */
export function Dropdown({ trigger, label, className = "", panel = "right-0 w-52", children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");

  useEffect(() => {
    const outside = (e: Event) => ref.current?.contains(e.target as Node) || close();
    const escape = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <details ref={ref} className="group/menu relative">
      <summary aria-label={label} className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${className}`}>
        {trigger}
      </summary>
      <div onClick={close} className={`absolute z-50 mt-2 rounded-xl border border-line bg-raised p-1.5 shadow-2xl ${panel}`}>
        {children}
      </div>
    </details>
  );
}
