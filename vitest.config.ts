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
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/lib/timberborn/parser/**"],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
      },
    },
  },
});
