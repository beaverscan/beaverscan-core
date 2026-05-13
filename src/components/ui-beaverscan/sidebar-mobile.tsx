"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import type { SidebarSection } from "./sidebar";
import type { Locale } from "@/i18n/routing";

type SidebarMobileProps = {
  locale: Locale;
  currentSection?: SidebarSection;
  /** The rendered Sidebar server component, passed as children. */
  children: React.ReactNode;
};

/**
 * Client component that wraps the Sidebar inside a radix Sheet (mobile drawer).
 *
 * The hamburger trigger is rendered inline and is hidden on lg+ screens
 * via `lg:hidden`. The Sheet slides from the left with max-width 280px.
 * SheetContent side="left" applies the Beaverscan border + bg tokens
 * as customized in src/components/ui/sheet.tsx.
 */
export function SidebarMobile({
  children,
}: SidebarMobileProps): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation menu"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex items-center justify-center rounded-[var(--radius-chip)] p-2 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:outline-none lg:hidden"
      >
        <Menu size={20} strokeWidth={1.5} aria-hidden />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" showCloseButton={false} className="p-0 gap-0">
          {/* Visually hidden title required by radix Dialog for a11y */}
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>

          {/* Close button positioned inside our custom layout */}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close navigation menu"
            className="absolute top-3 right-3 z-10 flex items-center justify-center rounded-[var(--radius-chip)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>

          {/* Sidebar contents fill the Sheet */}
          <div className="flex h-full flex-col overflow-y-auto">
            {children}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
