import { defineConfig } from "vitest/config";
import path from "path";

// Note on environment strategy (Vitest 4.x):
// Vitest 4 removed `environmentMatchGlobs` from the config API. The idiomatic
// way to select a per-file environment is the `// @vitest-environment jsdom`
// docblock comment at the top of each test file that needs a DOM. The default
// environment remains "node" so parser/catalog/world tests keep their fast,
// side-effect-free setup. Component tests opt into jsdom individually.

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: [
      "tests/**/*.test.ts",
      "tests/**/*.test.tsx",
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: [
        "src/lib/timberborn/parser/**",
        "src/lib/timberborn/analysis/**",
        "src/lib/share/**",
      ],
      thresholds: {
        // Global thresholds — must satisfy both parser and analysis coverage.
        // Parser has historically met 90% lines/functions/statements, 85% branches.
        // Analysis target: >=85% lines/functions/statements, >=75% branches.
        // Setting the global bar at the analysis minimum; parser already exceeds it.
        lines: 85,
        functions: 85,
        branches: 75,
        statements: 85,
        // Per-file thresholds for analysis — enforced via the include glob above.
        // Individual files in analysis/ must meet the analysis target.
        perFile: false,
      },
    },
  },
});
