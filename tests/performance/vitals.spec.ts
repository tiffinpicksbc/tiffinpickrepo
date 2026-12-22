import { expect, test, type Page } from "@playwright/test";

// Performance budgets on a phone (Pixel 7, Chromium) over a throttled connection and a slowed-down CPU, measured
// on the built Worker. A regression past a budget fails the pull request. Budgets sit above today's numbers with
// room for slower CI machines; tighten them as the site gets faster, never loosen them to make a change pass.
// Measured 2026-12-22 (this container): LCP 1.2–1.3 s, CLS 0, TBT under 100 ms, 656 KB of JavaScript.

const BUDGETS = {
  /** Largest Contentful Paint, ms. Google's "good" threshold is 2,500. */
  lcp: 2500,
  /** Cumulative Layout Shift. Google's "good" threshold is 0.1. */
  cls: 0.1,
  /** Total Blocking Time after first paint, ms (long tasks over 50 ms). */
  tbt: 400,
  /** JavaScript downloaded by the page, KB as sent by the local Worker (uncompressed; Cloudflare compresses). */
  scriptKb: 800,
};

const PAGES = [
  { name: "home", path: "/" },
  { name: "kitchens", path: "/kitchens" },
  { name: "kitchen page", path: "/kitchens/sample-surrey-home-kitchen" },
];

type Vitals = { lcp: number; cls: number; tbt: number; scriptKb: number };

/**
 * Roughly Lighthouse's mobile profile: slow 4G (150 ms, 1.6 Mbps down, 750 kbps up) and a 4x slower CPU.
 * Returns a counter of the script bytes received (Resource Timing reports no sizes under emulation).
 */
async function throttle(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const scripts = new Set<string>();
  let scriptBytes = 0;
  cdp.on("Network.responseReceived", (e) => {
    if (e.type === "Script") scripts.add(e.requestId);
  });
  cdp.on("Network.loadingFinished", (e) => {
    if (scripts.has(e.requestId)) scriptBytes += e.encodedDataLength;
  });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  return () => Math.round(scriptBytes / 1024);
}

async function measure(page: Page, path: string): Promise<Vitals> {
  await page.addInitScript(() => {
    const w = window as unknown as { __vitals: { lcp: number; cls: number; long: [number, number][] } };
    w.__vitals = { lcp: 0, cls: 0, long: [] };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__vitals.lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!e.hadRecentInput) w.__vitals.cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__vitals.long.push([e.startTime, e.duration]);
    }).observe({ type: "longtask", buffered: true });
  });
  const scriptKb = await throttle(page);
  await page.goto(path, { waitUntil: "load" });
  // Let late work (hydration, layout shifts) finish before reading.
  await page.waitForTimeout(3000);
  const timings = await page.evaluate(() => {
    const w = window as unknown as { __vitals: { lcp: number; cls: number; long: [number, number][] } };
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const tbt = w.__vitals.long
      .filter(([start]) => start >= fcp)
      .reduce((sum, [, duration]) => sum + Math.max(0, duration - 50), 0);
    return { lcp: Math.round(w.__vitals.lcp), cls: Number(w.__vitals.cls.toFixed(3)), tbt: Math.round(tbt) };
  });
  return { ...timings, scriptKb: scriptKb() };
}

for (const { name, path } of PAGES) {
  test(`${name} stays within the performance budget`, async ({ page }, testInfo) => {
    const vitals = await measure(page, path);
    testInfo.annotations.push({ type: "vitals", description: JSON.stringify(vitals) });
    console.log(`${name} ${JSON.stringify(vitals)} budget ${JSON.stringify(BUDGETS)}`);
    expect.soft(vitals.lcp, "Largest Contentful Paint (ms)").toBeGreaterThan(0);
    expect.soft(vitals.lcp, "Largest Contentful Paint (ms)").toBeLessThanOrEqual(BUDGETS.lcp);
    expect.soft(vitals.cls, "Cumulative Layout Shift").toBeLessThanOrEqual(BUDGETS.cls);
    expect.soft(vitals.tbt, "Total Blocking Time (ms)").toBeLessThanOrEqual(BUDGETS.tbt);
    expect.soft(vitals.scriptKb, "JavaScript (KB)").toBeLessThanOrEqual(BUDGETS.scriptKb);
  });
}
