"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

type LocaleSwitcherProps = {
  currentLocale: Locale;
};

/**
 * Two-button locale switcher (EN / ES) rendered in the sidebar footer.
 *
 * The active locale is highlighted with the primary color. Clicking the
 * inactive locale replaces the current pathname keeping the same route but
 * switching locale. Uses locale-aware router from @/i18n/navigation.
 */
export function LocaleSwitcher({
  currentLocale,
}: LocaleSwitcherProps): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();

  function handleSwitch(locale: Locale): void {
    if (locale === currentLocale) return;
    router.replace(pathname, { locale });
  }

  return (
    <div
      role="group"
      aria-label="Select language"
      className="flex items-center gap-1"
    >
      {routing.locales.map((locale) => {
        const isActive = locale === currentLocale;
        return (
          <button
            key={locale}
            type="button"
            onClick={() => handleSwitch(locale)}
            aria-pressed={isActive}
            aria-label={locale === "en" ? "English" : "Español"}
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.75rem",
              fontWeight: 500,
              letterSpacing: "0.05em",
              padding: "2px 8px",
              borderRadius: "var(--radius-chip)",
              border: isActive
                ? "1px solid var(--color-primary)"
                : "1px solid var(--color-border)",
              background: isActive ? "var(--color-primary)" : "transparent",
              color: isActive
                ? "var(--color-surface)"
                : "var(--color-text-muted)",
              cursor: isActive ? "default" : "pointer",
              transition: "all 150ms ease",
              outline: "none",
            }}
            className={
              isActive
                ? undefined
                : "hover:border-[var(--color-primary)] hover:text-[var(--color-text)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2"
            }
          >
            {locale.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
