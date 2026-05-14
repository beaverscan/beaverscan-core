/**
 * lighthouse-local.ts
 *
 * Runs Lighthouse audits against the production build of beaverscan-core.
 *
 * Audited URLs:
 *   1. Landing page (/en/) — does not require store state.
 *   2. Dashboard empty state (/en/dashboard) — store is idle (EmptyState shown).
 *   3. Production dashboard empty state (/en/dashboard/production) — EmptyState shown.
 *   4. Survival dashboard empty state (/en/dashboard/survival) — EmptyState shown.
 *   5. Power dashboard empty state (/en/dashboard/power) — EmptyState shown.
 *   6. Postmortem dashboard empty state (/en/dashboard/postmortem) — EmptyState shown.
 *
 * All dashboard routes are measured with an empty Zustand store (no save loaded).
 * This is intentional for CI/smoke Lighthouse runs. Measuring the loaded-state
 * experience requires a save fixture injected into the store and is deferred to
 * week 11 dogfooding (PLAN.md §8).
 *
 * Thresholds (week 5-6):
 *   Performance >= 80, Accessibility >= 80, Best Practices >= 80, SEO >= 80.
 *   (Week 11 target raises all to >= 90.)
 *
 * Usage:
 *   bun run lighthouse:local
 *
 * Requirements:
 *   - Chrome or Chromium in $PATH (or default system location).
 *   - Production build must exist: `bun run build` before running this script.
 *     Or the script will attempt to start `next start` if the build exists.
 */

import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawn } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REPORTS_DIR = path.resolve(ROOT, "tests/lighthouse");
const PORT = 3088; // Use a non-default port so we don't conflict with dev server.
const THRESHOLD_PERF = 80;
const THRESHOLD_A11Y = 80;
const THRESHOLD_BEST_PRACTICES = 80;
const THRESHOLD_SEO = 80;

interface LighthouseResult {
  url: string;
  form: "mobile" | "desktop";
  performance: number;
  accessibility: number;
  bestPractices: number;
  seo: number;
}

interface LighthouseCategory {
  score: number | null;
}

async function runLighthouse(
  url: string,
  form: "mobile" | "desktop",
  port: number
): Promise<LighthouseResult> {
  const formFactor = form === "desktop" ? "desktop" : "mobile";

  // Lighthouse config for desktop vs mobile.
  const config =
    form === "desktop"
      ? {
          extends: "lighthouse:default" as const,
          settings: {
            formFactor: "desktop" as const,
            throttling: {
              rttMs: 40,
              throughputKbps: 10 * 1024,
              cpuSlowdownMultiplier: 1,
              requestLatencyMs: 0,
              downloadThroughputKbps: 0,
              uploadThroughputKbps: 0,
            },
            screenEmulation: {
              mobile: false,
              width: 1350,
              height: 940,
              deviceScaleFactor: 1,
              disabled: false,
            },
          },
        }
      : undefined; // undefined = use default mobile config.

  const result = await lighthouse(
    url,
    {
      port,
      output: "json",
      logLevel: "error",
      formFactor,
      screenEmulation:
        form === "mobile"
          ? undefined
          : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
    },
    config
  );

  if (!result || !result.lhr) {
    throw new Error(`Lighthouse returned no result for ${url} (${form})`);
  }

  const lhr = result.lhr;

  const getScore = (key: string): number => {
    const cat = lhr.categories[key] as LighthouseCategory | undefined;
    return Math.round((cat?.score ?? 0) * 100);
  };

  return {
    url,
    form,
    performance: getScore("performance"),
    accessibility: getScore("accessibility"),
    bestPractices: getScore("best-practices"),
    seo: getScore("seo"),
  };
}

function saveReport(name: string, data: LighthouseResult): void {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const filePath = path.join(REPORTS_DIR, `${name}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  console.log(`  Saved: tests/lighthouse/${name}.json`);
}

function printResult(r: LighthouseResult): void {
  const fail = (score: number, threshold: number) =>
    score < threshold ? " [FAIL]" : "";

  console.log(`\n  ${r.url} (${r.form})`);
  console.log(
    `    Performance:    ${r.performance}${fail(r.performance, THRESHOLD_PERF)}`
  );
  console.log(
    `    Accessibility:  ${r.accessibility}${fail(r.accessibility, THRESHOLD_A11Y)}`
  );
  console.log(
    `    Best Practices: ${r.bestPractices}${fail(r.bestPractices, THRESHOLD_BEST_PRACTICES)}`
  );
  console.log(`    SEO:            ${r.seo}${fail(r.seo, THRESHOLD_SEO)}`);
}

async function main(): Promise<void> {
  console.log("Lighthouse local audit — beaverscan-core");
  console.log(
    `Thresholds: Performance >= ${THRESHOLD_PERF}, Accessibility >= ${THRESHOLD_A11Y}, Best Practices >= ${THRESHOLD_BEST_PRACTICES}, SEO >= ${THRESHOLD_SEO}`
  );
  console.log("");

  // Check that the .next/standalone output exists (requires `bun run build` first).
  const standalonePath = path.join(ROOT, ".next");
  if (!fs.existsSync(standalonePath)) {
    console.error(
      "ERROR: .next/ directory not found. Run `bun run build` first."
    );
    process.exit(1);
  }

  // Start Next.js production server in background.
  console.log(`Starting next start on port ${PORT}...`);
  const serverProcess = spawn("bun", ["run", "start", "--", "--port", String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: "pipe",
  });

  // Wait for server to be ready.
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      serverProcess.kill();
      reject(new Error("Server did not start within 30s"));
    }, 30000);

    serverProcess.stdout?.on("data", (data: Buffer) => {
      const text = data.toString();
      if (text.includes("Ready") || text.includes("started server")) {
        clearTimeout(timeout);
        resolve();
      }
    });

    serverProcess.stderr?.on("data", (data: Buffer) => {
      const text = data.toString();
      if (text.includes("Ready") || text.includes("started server") || text.includes("Listening")) {
        clearTimeout(timeout);
        resolve();
      }
    });

    serverProcess.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });

  console.log("Server ready. Launching Chrome...\n");

  // Launch Chrome.
  const chrome = await launch({
    chromeFlags: [
      "--headless",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  });

  const baseUrl = `http://localhost:${PORT}`;
  const results: LighthouseResult[] = [];
  let hasFailure = false;

  try {
    const audits: Array<{ path: string; form: "mobile" | "desktop"; name: string }> = [
      { path: "/en/", form: "mobile", name: "landing-mobile" },
      { path: "/en/", form: "desktop", name: "landing-desktop" },
      { path: "/en/dashboard", form: "mobile", name: "dashboard-empty-mobile" },
      { path: "/en/dashboard", form: "desktop", name: "dashboard-empty-desktop" },
      {
        path: "/en/dashboard/production",
        form: "mobile",
        name: "production-empty-mobile",
      },
      {
        path: "/en/dashboard/production",
        form: "desktop",
        name: "production-empty-desktop",
      },
      {
        path: "/en/dashboard/survival",
        form: "mobile",
        name: "survival-empty-mobile",
      },
      {
        path: "/en/dashboard/survival",
        form: "desktop",
        name: "survival-empty-desktop",
      },
      {
        path: "/en/dashboard/power",
        form: "mobile",
        name: "power-empty-mobile",
      },
      {
        path: "/en/dashboard/power",
        form: "desktop",
        name: "power-empty-desktop",
      },
      {
        path: "/en/dashboard/postmortem",
        form: "mobile",
        name: "postmortem-empty-mobile",
      },
      {
        path: "/en/dashboard/postmortem",
        form: "desktop",
        name: "postmortem-empty-desktop",
      },
    ];

    for (const audit of audits) {
      console.log(`Auditing ${audit.path} (${audit.form})...`);
      try {
        const result = await runLighthouse(
          `${baseUrl}${audit.path}`,
          audit.form,
          chrome.port
        );
        results.push(result);
        printResult(result);
        saveReport(audit.name, result);

        if (result.performance < THRESHOLD_PERF) {
          console.error(
            `  FAIL: Performance ${result.performance} < ${THRESHOLD_PERF}`
          );
          hasFailure = true;
        }
        if (result.accessibility < THRESHOLD_A11Y) {
          console.error(
            `  FAIL: Accessibility ${result.accessibility} < ${THRESHOLD_A11Y}`
          );
          hasFailure = true;
        }
        if (result.bestPractices < THRESHOLD_BEST_PRACTICES) {
          console.error(
            `  FAIL: Best Practices ${result.bestPractices} < ${THRESHOLD_BEST_PRACTICES}`
          );
          hasFailure = true;
        }
        if (result.seo < THRESHOLD_SEO) {
          console.error(`  FAIL: SEO ${result.seo} < ${THRESHOLD_SEO}`);
          hasFailure = true;
        }
      } catch (err) {
        console.error(`  ERROR auditing ${audit.path} (${audit.form}): ${err}`);
        hasFailure = true;
      }
    }
  } finally {
    await chrome.kill();
    serverProcess.kill("SIGTERM");
    // Give the server a moment to shut down.
    await new Promise((r) => setTimeout(r, 500));
  }

  console.log("\nSummary table:");
  console.log(
    "  Route                              Form     Perf  A11y  BestP  SEO"
  );
  console.log(
    "  ─────────────────────────────────  ───────  ────  ────  ─────  ───"
  );
  for (const r of results) {
    const slug = r.url.replace(`http://localhost:${PORT}`, "");
    const perfMark = r.performance >= THRESHOLD_PERF ? "" : " [FAIL]";
    const a11yMark = r.accessibility >= THRESHOLD_A11Y ? "" : " [FAIL]";
    const bpMark = r.bestPractices >= THRESHOLD_BEST_PRACTICES ? "" : " [FAIL]";
    const seoMark = r.seo >= THRESHOLD_SEO ? "" : " [FAIL]";
    const slugPad = slug.padEnd(33);
    const formPad = r.form.padEnd(7);
    console.log(
      `  ${slugPad}  ${formPad}  ${String(r.performance).padStart(3)}${perfMark}  ${String(r.accessibility).padStart(3)}${a11yMark}  ${String(r.bestPractices).padStart(4)}${bpMark}  ${String(r.seo).padStart(3)}${seoMark}`
    );
  }

  if (hasFailure) {
    console.error(
      "\nOne or more Lighthouse audits fell below the threshold. Review the reports in tests/lighthouse/."
    );
    process.exit(1);
  } else {
    console.log("\nAll audits passed the threshold. Reports saved to tests/lighthouse/.");
  }
}

main().catch((err) => {
  console.error("Lighthouse script failed:", err);
  process.exit(1);
});
