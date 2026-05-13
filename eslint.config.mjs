// @ts-check

import nextConfig from "eslint-config-next";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

/**
 * Flat ESLint config for beaverscan-core.
 * eslint-config-next 16 ships flat config arrays natively — no FlatCompat needed.
 *
 * Load order:
 *  1. next base (react, react-hooks, import, jsx-a11y, @next/next rules)
 *  2. next/core-web-vitals (adds stricter @next/next rules)
 *  3. next/typescript (typescript-eslint recommended)
 *  4. Project overrides (react version pin + extra rules)
 *  5. Global ignores
 *
 * eslint-plugin-react 7.x calls context.getFilename() which was removed in
 * ESLint 9+. Pinning settings.react.version to the concrete React version in
 * use avoids the version-detection code path that triggers the crash.
 */

/** @type {import("eslint").Linter.Config[]} */
const config = [
  ...nextConfig,
  ...nextCoreWebVitals,
  ...nextTypescript,

  // Project-level overrides
  {
    settings: {
      // Pin to the installed React version to avoid eslint-plugin-react's
      // getFilename() call (incompatible with ESLint 9+).
      react: { version: "19.0" },
    },
    rules: {
      // Disallow `any` — inline disable requires `// reason: ...` comment
      "@typescript-eslint/no-explicit-any": "error",

      // Enforce `import type` for type-only imports
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],

      // Allow console.warn and console.error; warn on everything else
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },

  // Global ignores (additive on top of what eslint-config-next already ignores)
  {
    ignores: [
      "coverage/**",
      "dist/**",
      "tests/fixtures/saves/raw/**",
    ],
  },
];

export default config;
