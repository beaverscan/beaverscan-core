import { type Locale } from "@/i18n/routing";
import { BeaverGlyph } from "./beaver-glyph";
import { Sidebar, type SidebarSection } from "./sidebar";
import { SidebarMobile } from "./sidebar-mobile";
import { TooltipProvider } from "@/components/ui/tooltip";

type AppShellProps = {
  locale: Locale;
  currentSection?: SidebarSection;
  children: React.ReactNode;
};

/**
 * Server component: full-page layout combining the sidebar (desktop) with a
 * mobile header + Sheet drawer (mobile).
 *
 * Desktop (lg+): fixed 240px sidebar on the left, content fills the rest.
 * Mobile (<lg): sticky top header with wordmark + hamburger; sidebar hidden.
 *
 * TooltipProvider wraps everything so Tooltip in Sidebar works on both
 * desktop and mobile. It is a client component but renders no visible DOM.
 */
export async function AppShell({
  locale,
  currentSection,
  children,
}: AppShellProps): Promise<React.JSX.Element> {
  /* Render the sidebar once — shared between desktop panel and mobile Sheet */
  const sidebarContent = (
    <Sidebar locale={locale} currentSection={currentSection} />
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="min-h-screen" style={{ background: "var(--color-bg)" }}>
        {/* ── Mobile header (hidden on lg+) ─────────────────────────────── */}
        <header
          className="sticky top-0 z-40 flex items-center gap-3 border-b px-4 py-3 lg:hidden"
          style={{
            background: "var(--color-surface)",
            borderColor: "var(--color-border)",
          }}
        >
          {/* Hamburger trigger + Sheet drawer */}
          <SidebarMobile locale={locale} currentSection={currentSection}>
            {sidebarContent}
          </SidebarMobile>

          {/* Wordmark centered in header */}
          <div className="flex flex-1 items-center justify-center gap-2">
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

          {/* Right spacer keeps wordmark visually centered */}
          <div className="w-9" aria-hidden />
        </header>

        {/* ── Body: sidebar (desktop) + content ─────────────────────────── */}
        <div className="flex">
          {/* Desktop sidebar (hidden on mobile) */}
          <aside
            className="hidden lg:flex lg:w-60 lg:flex-col lg:shrink-0"
            style={{
              position: "sticky",
              top: 0,
              height: "100vh",
              overflowY: "auto",
            }}
          >
            {sidebarContent}
          </aside>

          {/* Main content */}
          <main
            className="flex-1 min-w-0 px-4 py-6 lg:px-8 lg:py-8"
            id="main-content"
          >
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
