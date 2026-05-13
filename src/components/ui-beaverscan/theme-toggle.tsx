"use client";

import React, { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "beaverscan.theme";

function resolvePreference(value: string | null): ThemePreference {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "system";
}

function applyTheme(preference: ThemePreference, systemDark: boolean): void {
  const shouldBeDark =
    preference === "dark" || (preference === "system" && systemDark);
  if (shouldBeDark) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

function cyclePreference(current: ThemePreference): ThemePreference {
  if (current === "system") return "light";
  if (current === "light") return "dark";
  return "system";
}

function nextAriaLabel(current: ThemePreference): string {
  const next = cyclePreference(current);
  if (next === "light") return "Switch to light mode";
  if (next === "dark") return "Switch to dark mode";
  return "Use system theme";
}

export function ThemeToggle(): React.JSX.Element {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const initial = resolvePreference(stored);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");

    // reason: these calls synchronize with external sources read at mount time
    // (localStorage + matchMedia), not derived from React state. The rule
    // react-hooks/set-state-in-effect is a false positive in this pattern.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSystemDark(mq.matches);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreference(initial);
    applyTheme(initial, mq.matches);

    function onSystemChange(e: MediaQueryListEvent): void {
      setSystemDark(e.matches);
      setPreference((prev) => {
        applyTheme(prev, e.matches);
        return prev;
      });
    }

    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, []);

  function handleClick(): void {
    const next = cyclePreference(preference);
    setPreference(next);
    localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next, systemDark);
  }

  const icon =
    preference === "light" ? (
      <Sun size={18} strokeWidth={1.5} aria-hidden />
    ) : preference === "dark" ? (
      <Moon size={18} strokeWidth={1.5} aria-hidden />
    ) : (
      <Monitor size={18} strokeWidth={1.5} aria-hidden />
    );

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={nextAriaLabel(preference)}
      style={{
        width: 36,
        height: 36,
        borderRadius: "var(--radius-pill)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "1px solid var(--color-border)",
        background: "transparent",
        color: "var(--color-text-muted)",
        cursor: "pointer",
        transition: "background-color 150ms ease, color 150ms ease",
        outline: "none",
      }}
      /*
       * Focus ring via CSS rather than inline style so it respects
       * the global focus-visible ring token without duplicating values.
       */
      className="hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2"
    >
      {icon}
    </button>
  );
}
