import React from "react";

type BeaverGlyphProps = {
  size?: number;
  className?: string;
  title?: string;
};

/*
 * Flat geometric beaver silhouette: body + flat tail reading left-to-right.
 * Designed as a single filled shape at 24x24 so it reads at small sizes.
 * Uses currentColor so the consumer controls the color via className.
 */
export function BeaverGlyph({
  size = 24,
  className,
  title,
}: BeaverGlyphProps): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      className={className}
    >
      {title && <title>{title}</title>}
      {/* Rounded body */}
      <ellipse cx="11" cy="13" rx="6" ry="5" fill="currentColor" />
      {/* Head */}
      <circle cx="17" cy="10" r="3.5" fill="currentColor" />
      {/* Ear nub */}
      <ellipse cx="18.5" cy="7" rx="1.2" ry="1" fill="currentColor" />
      {/* Eye cutout — white circle gives illusion of eye on any bg */}
      <circle cx="18" cy="9.5" r="0.9" fill="var(--color-surface, #ffffff)" />
      {/* Incisor teeth */}
      <rect x="19.5" y="11" width="1.2" height="2" rx="0.4" fill="currentColor" />
      <rect x="20.9" y="11" width="1.2" height="2" rx="0.4" fill="currentColor" opacity="0.7" />
      {/* Flat paddle tail */}
      <path
        d="M5 14 C3 13.5 2 15 2.5 16.5 C3 18 5 18 6 17 L7 15 Z"
        fill="currentColor"
      />
    </svg>
  );
}
