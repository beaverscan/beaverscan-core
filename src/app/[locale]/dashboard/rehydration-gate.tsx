"use client";

/**
 * RehydrationGate — mounts the rehydration hook and renders a brief skeleton
 * while the store is loading from IndexedDB (status === 'rehydrating').
 *
 * Placed in the dashboard layout so every /dashboard/* page benefits from
 * rehydration without duplicating the hook in each client page component.
 *
 * WHY a separate component (not inline in layout.tsx):
 * - layout.tsx is a Server Component (calls setRequestLocale).
 * - React Server Components cannot use hooks.
 * - This wrapper is the minimal "use client" boundary that bridges the two worlds.
 *
 * Loading state (rehydrating):
 * - A simple centered spinner prevents the empty-state flash that would occur if
 *   we rendered children while status is still 'idle' mid-rehydration.
 * - The skeleton is intentionally plain (no layout shift) and very short-lived
 *   (IDB reads are typically <5ms for JSON up to a few MB).
 */

import React from "react";
import { useWorldStore } from "@/stores/world-store";
import { useWorldRehydration } from "@/hooks/use-world-rehydration";

interface RehydrationGateProps {
  children: React.ReactNode;
}

export function RehydrationGate({ children }: RehydrationGateProps): React.JSX.Element {
  // Trigger the rehydration side-effect.
  useWorldRehydration();

  const status = useWorldStore((s) => s.status);

  if (status === "rehydrating") {
    return (
      <div
        aria-label="Loading saved session"
        aria-busy="true"
        role="status"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "60vh",
          color: "var(--color-text-muted)",
          fontFamily: "var(--font-sans)",
          fontSize: "0.875rem",
        }}
      >
        {/* Visually minimal — avoids a full skeleton that would flash briefly. */}
        <span
          style={{
            width: "20px",
            height: "20px",
            borderRadius: "50%",
            border: "2px solid var(--color-border)",
            borderTopColor: "var(--color-primary)",
            animation: "spin 0.7s linear infinite",
            display: "inline-block",
          }}
          aria-hidden
        />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return <>{children}</>;
}
