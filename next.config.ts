import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  /**
   * Produce a self-contained build under .next/standalone/.
   * Required by the Docker deployment described in CLAUDE.md §Architecture.
   */
  output: "standalone",
};

export default withNextIntl(nextConfig);
