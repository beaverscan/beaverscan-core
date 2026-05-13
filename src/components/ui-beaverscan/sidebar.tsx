import { getTranslations } from "next-intl/server";
import {
  Home,
  Factory,
  Droplets,
  Zap,
  Map,
  Skull,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { type Locale } from "@/i18n/routing";
import { BeaverGlyph } from "./beaver-glyph";
import { ThemeToggle } from "./theme-toggle";
import { LocaleSwitcher } from "./locale-switcher";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type SidebarSection =
  | "overview"
  | "production"
  | "survival"
  | "power"
  | "map"
  | "postmortem";

type SidebarProps = {
  locale: Locale;
  currentSection?: SidebarSection;
};

type NavEntry = {
  key: SidebarSection;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean | "true" | "false" }>;
  href: string;
  enabled: boolean;
};

const NAV_ENTRIES: NavEntry[] = [
  { key: "overview", icon: Home, href: "/dashboard", enabled: true },
  { key: "production", icon: Factory, href: "/dashboard/production", enabled: false },
  { key: "survival", icon: Droplets, href: "/dashboard/survival", enabled: false },
  { key: "power", icon: Zap, href: "/dashboard/power", enabled: false },
  { key: "map", icon: Map, href: "/dashboard/map", enabled: false },
  { key: "postmortem", icon: Skull, href: "/dashboard/postmortem", enabled: false },
];

/**
 * Server component: renders the full sidebar UI (header + nav + footer).
 * Used both by the desktop layout (fixed panel) and by SidebarMobile (inside Sheet).
 */
export async function Sidebar({
  locale,
  currentSection = "overview",
}: SidebarProps): Promise<React.JSX.Element> {
  const t = await getTranslations("sidebar");

  return (
    <div
      className="flex h-full flex-col"
      style={{
        background: "var(--color-surface)",
        borderRight: "2px solid var(--color-border)",
      }}
    >
      {/* Header: wordmark */}
      <div
        className="flex items-center gap-2.5 px-4 py-5"
        aria-label="Beaverscan"
      >
        <BeaverGlyph
          size={24}
          className="text-[var(--color-primary)] shrink-0"
          title="Beaverscan"
        />
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 600,
            fontSize: "1.125rem",
            color: "var(--color-text)",
            letterSpacing: "-0.01em",
          }}
        >
          Beaverscan
        </span>
      </div>

      <Separator />

      {/* Nav */}
      <nav aria-label="Dashboard navigation" className="flex-1 px-2 py-3">
        <ul role="list" className="flex flex-col gap-0.5">
          {NAV_ENTRIES.map((entry) => {
            const isActive = entry.key === currentSection;
            const Icon = entry.icon;
            const label = t(entry.key);

            if (entry.enabled) {
              return (
                <li key={entry.key}>
                  <Link
                    href={entry.href}
                    locale={locale}
                    aria-current={isActive ? "page" : undefined}
                    className="flex items-center gap-3 rounded-[var(--radius-chip)] px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:outline-none"
                    style={{
                      background: isActive
                        ? "color-mix(in srgb, var(--color-primary) 12%, transparent)"
                        : "transparent",
                      color: isActive
                        ? "var(--color-primary)"
                        : "var(--color-text-muted)",
                    }}
                  >
                    <Icon
                      size={18}
                      strokeWidth={isActive ? 2 : 1.5}
                      aria-hidden
                    />
                    <span>{label}</span>
                  </Link>
                </li>
              );
            }

            /* Disabled entries: aria-disabled, no href, tooltip "Coming soon" */
            return (
              <li key={entry.key}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      role="link"
                      aria-disabled="true"
                      tabIndex={-1}
                      className="flex items-center gap-3 rounded-[var(--radius-chip)] px-3 py-2 text-sm font-medium"
                      style={{
                        opacity: 0.6,
                        cursor: "not-allowed",
                        color: "var(--color-text-muted)",
                      }}
                    >
                      <Icon size={18} strokeWidth={1.5} aria-hidden />
                      <span>{label}</span>
                      <Badge
                        variant="secondary"
                        className="ml-auto text-[10px] px-1.5 py-0"
                      >
                        {t("comingSoon")}
                      </Badge>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {t("comingSoon")}
                  </TooltipContent>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      </nav>

      <Separator />

      {/* Footer: ThemeToggle + LocaleSwitcher */}
      <div className="flex items-center justify-between px-3 py-3">
        <ThemeToggle />
        <LocaleSwitcher currentLocale={locale} />
      </div>
    </div>
  );
}
