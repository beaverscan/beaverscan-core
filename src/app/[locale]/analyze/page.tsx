"use client";

/**
 * /[locale]/analyze — parse-in-progress screen.
 *
 * Client component: reads Zustand world store.
 *
 * Status routing:
 *   idle    → replace to landing (no save loaded, nothing to show)
 *   parsing → show ParseProgress centered with the file name below
 *   ready   → replace to /dashboard
 *   error   → replace to /analyze/error
 *
 * Layout: minimal, no sidebar. Header with wordmark + ThemeToggle.
 */

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { useWorldStatus, useWorldFileName } from "@/hooks/use-world";
import { ParseProgress } from "@/components/ui-beaverscan/parse-progress";
import { BeaverGlyph } from "@/components/ui-beaverscan/beaver-glyph";
import { ThemeToggle } from "@/components/ui-beaverscan/theme-toggle";

export default function AnalyzePage(): React.JSX.Element | null {
  const status = useWorldStatus();
  const fileName = useWorldFileName();
  const router = useRouter();

  useEffect(() => {
    if (status === "idle") {
      router.replace("/");
    } else if (status === "ready") {
      router.replace("/dashboard");
    } else if (status === "error") {
      router.replace("/analyze/error");
    }
    // "parsing" — stay on this page and show progress
  }, [status, router]);

  // During an active redirect render nothing visible so there is no flash.
  if (status === "idle" || status === "ready" || status === "error") {
    return null;
  }

  // status === "parsing"
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        background: "var(--color-bg)",
      }}
    >
      {/* Minimal header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          borderBottom: "1px solid var(--color-border)",
          background: "var(--color-bg)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <BeaverGlyph
            size={20}
            className="text-[var(--color-primary)]"
            title="Beaverscan"
          />
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 600,
              fontSize: "1rem",
              color: "var(--color-text)",
              letterSpacing: "-0.01em",
            }}
          >
            Beaverscan
          </span>
        </div>
        <ThemeToggle />
      </header>

      {/* Centered progress area */}
      <main
        id="main-content"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "48px 24px",
          gap: "24px",
        }}
      >
        <ParseProgress status={status} />

        {/* File name in mono below the progress steps */}
        {fileName !== null && (
          <p
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8125rem",
              color: "var(--color-text-muted)",
              textAlign: "center",
              maxWidth: "360px",
              wordBreak: "break-all",
            }}
          >
            {fileName}
          </p>
        )}
      </main>
    </div>
  );
}
