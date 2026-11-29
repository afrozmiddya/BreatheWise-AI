/**
 * Phase 6 Playwright E2E smoke suite covering core user journeys across desktop & mobile.
 * Run with: npx playwright test e2e/smoke.spec.ts
 */
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

export async function runSmokeSuite(): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const consoleErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  try {
    const routes = [
      '/',
      '/air-quality',
      '/smartday',
      '/family',
      '/indoor-air',
      '/sustainability',
      '/assistant',
      '/community',
      '/settings',
    ];

    for (const route of routes) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      const heading = await page.locator('h1').first().textContent();
      if (!heading || heading.trim().length === 0) {
        throw new Error(`Missing h1 heading on route ${route}`);
      }
    }

    // Mobile viewport check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}/indoor-air`, { waitUntil: 'networkidle' });
    const mobileHeading = await page.locator('h1').first().textContent();
    if (!mobileHeading?.includes('Indoor Air Lab')) {
      throw new Error('Mobile Indoor Air Lab failed to render');
    }

    if (consoleErrors.length > 0) {
      throw new Error(`Console errors detected: ${consoleErrors.join('; ')}`);
    }
  } finally {
    await browser.close();
  }
}
