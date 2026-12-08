import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

/**
 * Summer's week, end to end, on a phone (docs/QA-REVIEW.md §2.3). The steps share one database and
 * run in order: the app starts empty, the sample week is uploaded through the Upload screen, and
 * every later step looks at that data.
 */
test.describe.configure({ mode: 'serial' });

const SAMPLE_DIR = path.join(import.meta.dirname, '..', 'sample-data');
const sampleFiles = readdirSync(SAMPLE_DIR).map((name) => path.join(SAMPLE_DIR, name));

const card = (page: Page, fileName: string) =>
  page.locator('article', { has: page.getByRole('heading', { name: fileName }) });

/** A tile or row on the overview, found by what a screen reader hears: status first. */
const fridgeLink = (page: Page, status: string, branch: string, name: string) =>
  page.getByRole('link', { name: new RegExp(`^${status}: ${branch} ${name}\\b`) });

/** WCAG 2.1 A and AA, the level SPEC's accessibility decision promises. */
async function expectAccessible(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help}\n    ` +
      violation.nodes.map((node) => node.target.join(' ')).join('\n    '),
  );
  expect(found, `accessibility on ${screen}`).toEqual([]);
}

async function expectNoSideways(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('E1 first run: nothing uploaded yet, and no screen is a dead end', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No readings yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: /uploading this week/ })).toBeVisible();

  await page.goto('/report');
  await expect(page.getByRole('alert')).toContainText('Choose dates for the report');
  await expect(page.getByRole('button', { name: 'Choose dates' })).toBeVisible();
});

test('E2/E7 the sample week through the Upload screen, Haifa read as °F', async ({ page }) => {
  await page.goto('/upload');
  await page.getByLabel(/Choose files/).setInputFiles(sampleFiles);

  const haifa = card(page, 'haifa dairy.csv');
  await expect(haifa).toContainText('°F');
  await expect(haifa).toContainText('(converted to °C)');
  await expect(haifa).toContainText('error reading');

  await expect(page.getByRole('button', { name: 'Choose a logger to save' })).toBeDisabled();
  await card(page, 'export (3).csv').getByLabel('Logger').selectOption('TL-0702');

  const save = page.getByRole('button', { name: /^Save \d+ new readings$/ });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toContainText(
    `Saved 13413 new readings from ${sampleFiles.length} files.`,
  );
});

test('E2 the overview shows every case from the README table', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Mon 14/09 – Sun 20/09')).toBeVisible();

  await expect(fridgeLink(page, 'Problem', 'Beersheba', 'Walk-in')).toContainText('Above 5°C');
  await expect(fridgeLink(page, 'Problem', 'Rishon LeZion', 'Cream cakes')).toBeVisible();
  await expect(fridgeLink(page, 'Check', 'Rishon LeZion', 'Dairy')).toContainText('Warming');
  await expect(fridgeLink(page, 'Check', 'Jerusalem', 'Dairy')).toContainText(
    'No data for 2 h 15 m',
  );
  await expect(fridgeLink(page, 'Check', 'Netanya', 'Dairy')).toContainText('No data for 5 h');
  await expect(fridgeLink(page, 'Check', 'Haifa', 'Dairy')).toContainText('error reading');
  await expect(fridgeLink(page, 'Check', 'Tel Aviv', 'Walk-in')).toBeVisible();
  await expect(fridgeLink(page, 'OK', 'Tel Aviv', 'Display 2')).toBeVisible();
  await expect(fridgeLink(page, 'No data', 'Eilat', 'Dairy')).toBeVisible();
  await expectNoSideways(page);
});

test('E3 the same files again save nothing', async ({ page }) => {
  await page.goto('/upload');
  await page.getByLabel(/Choose files/).setInputFiles(sampleFiles);
  await card(page, 'export (3).csv').getByLabel('Logger').selectOption('TL-0702');

  await expect(
    page.getByText('Nothing new to save: these readings are already saved.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save 0 new readings' })).toBeDisabled();
});

test('E4 the inspector report for one branch, and the same report as a PDF', async ({ page }) => {
  await page.goto('/report');
  await page.getByLabel('Branch').selectOption('Rishon LeZion');
  await page.getByLabel('Times above the limit').selectOption('over');
  await expect(page).toHaveURL(/\/report\?branch=Rishon\+LeZion&times=over$/);

  const creamCakes = page.locator('article', {
    has: page.getByRole('heading', { name: /Cream cakes/ }),
  });
  await expect(creamCakes).toContainText('Over 30 min');
  await expect(creamCakes).toContainText('peak');
  await expect(page.getByText('Only times over 30 minutes.', { exact: false })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(
    'fridge-temperatures-rishon-lezion-2026-09-14-to-2026-09-20-over-30-minutes.pdf',
  );
  const pdf = readFileSync(await download.path(), 'latin1');
  expect(pdf.startsWith('%PDF-1.4')).toBe(true);
  expect(pdf).toContain('(Cream cakes)');
  expect(pdf).toContain('Only times over 30 minutes.');
});

test('E5 filters survive a fridge page, every way back, a refresh, and the way to the report', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Problem/ }).click();
  await expect(page).toHaveURL(/\/\?status=red$/);
  await page.getByLabel('Branch').selectOption('Beersheba');
  await expect(page).toHaveURL(/\/\?status=red&branch=Beersheba$/);
  const overviewUrl = page.url();

  await fridgeLink(page, 'Problem', 'Beersheba', 'Walk-in').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Walk-in' })).toBeVisible();
  await page.getByRole('link', { name: '← All fridges' }).click();
  await expect(page).toHaveURL(overviewUrl);

  await page.reload();
  await expect(page.getByLabel('Branch')).toHaveValue('Beersheba');
  await expect(page.getByRole('button', { name: /^Problem/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // On a phone the menu is the bar at the bottom.
  await fridgeLink(page, 'Problem', 'Beersheba', 'Walk-in').click();
  await page.getByRole('link', { name: 'Fridges' }).click();
  await expect(page).toHaveURL(overviewUrl);

  await page.getByRole('link', { name: 'Report' }).click();
  await expect(page).toHaveURL(/\/report\?branch=Beersheba$/);
  await expect(page.getByLabel('Branch')).toHaveValue('Beersheba');
});

test('E6 a fridge page: the move split, the door opening, and error readings on the chart', async ({
  page,
}) => {
  await page.goto('/');
  await fridgeLink(page, 'OK', 'Tel Aviv', 'Display 2').click();
  await expect(page.getByText('since Thu 17/09/2026 06:00')).toBeVisible();

  await page.goto('/');
  await fridgeLink(page, 'Check', 'Tel Aviv', 'Walk-in').click();
  await expect(page.getByText('Door opening').first()).toBeVisible();
  await expect(page.getByText(/TL-0417.*to Thu 17\/09\/2026 06:00/)).toBeVisible();

  await page.goto('/');
  await fridgeLink(page, 'Check', 'Haifa', 'Dairy').click();
  await expect(
    page.getByRole('img', {
      name: /Temperature chart with the 5°C limit, \d+ error readings? marked/,
    }),
  ).toBeVisible();
  await expect(page.getByText('Error (ERR)')).toBeVisible();
  await expectNoSideways(page);
});

test('E8 a file with no logger ID: a new logger, put in a new fridge, without a second branch', async ({
  page,
}) => {
  // Hourly through the last day of the sample week, so the new fridge is not missing any time.
  const rows = Array.from(
    { length: 24 },
    (_, hour) => `2026-09-20 ${String(hour).padStart(2, '0')}:00,3.${hour % 10}`,
  );
  await page.goto('/upload');
  await page.getByLabel(/Choose files/).setInputFiles({
    name: 'export (9).csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(['Time,Temp', ...rows].join('\n')),
  });

  const file = card(page, 'export (9).csv');
  await file.getByLabel('Logger').selectOption({ label: 'New logger…' });
  await file.getByLabel('New logger ID').fill('tl 0900');
  await file.getByLabel('New logger ID').press('Enter');
  await expect(file).toContainText('TL-0900');

  await file.getByLabel('Branch').fill('tel aviv');
  await file.getByLabel('Fridge').fill('Display 3');
  await file.getByRole('button', { name: 'Put TL-0900 in this fridge' }).click();
  await expect(file).toContainText('Display 3');

  await page.getByRole('button', { name: 'Save 24 new readings' }).click();
  await expect(page.getByText('Saved 24 new readings')).toBeVisible();

  await page.goto('/');
  await expect(fridgeLink(page, 'OK', 'Tel Aviv', 'Display 3')).toBeVisible();
  const branches = await page.getByLabel('Branch').locator('option').allTextContents();
  expect(branches.filter((name) => name.toLowerCase() === 'tel aviv')).toEqual(['Tel Aviv']);
});

test('E9 moving a logger: an earlier date corrects it, a typo is caught twice', async ({
  page,
}) => {
  await page.goto('/');
  await fridgeLink(page, 'OK', 'Tel Aviv', 'Display 3').click();
  await expect(page.getByText('since Sun 20/09/2026 00:00')).toBeVisible();

  await page.getByRole('button', { name: 'Change logger' }).click();
  await page.getByLabel('Logger').fill('TL-0900');
  await page.getByLabel('From').fill('2026-09-19T08:00');
  await page.getByRole('button', { name: 'Put in this fridge' }).click();
  await expect(page.getByText('since Sat 19/09/2026 08:00')).toBeVisible();

  await page.getByRole('button', { name: 'Change logger' }).click();
  await page.getByLabel('Logger').fill('TL-0900');
  await page.getByLabel('From').fill('2099-09-21T00:00');
  await page.getByRole('button', { name: 'Put in this fridge' }).click();
  await expect(page.getByRole('alert')).toContainText('more than 31 days after the newest reading');

  let asked = '';
  page.once('dialog', (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await page.getByLabel('Logger').fill('TL-09000');
  await page.getByLabel('From').fill('2026-09-21T00:00');
  await page.getByRole('button', { name: 'Put in this fridge' }).click();
  await expect.poll(() => asked).toBe('TL-09000 is new. Create it?');
  await expect(page.getByText('since Sat 19/09/2026 08:00')).toBeVisible();
});

test('E12a every screen passes the WCAG 2.1 AA checks, with data on it', async ({ page }) => {
  await page.goto('/');
  await expect(fridgeLink(page, 'Problem', 'Beersheba', 'Walk-in')).toBeVisible();
  await expectAccessible(page, 'the overview');

  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page).toHaveURL(/status=amber/);
  await expectAccessible(page, 'the overview filtered to Check');

  await fridgeLink(page, 'Check', 'Haifa', 'Dairy').click();
  await expect(page.getByText('Error (ERR)')).toBeVisible();
  await expectAccessible(page, 'a fridge page with a chart');
  await page.getByRole('button', { name: 'Change dates' }).click();
  await expectAccessible(page, 'a fridge page with the date picker open');

  await page.goto('/upload');
  await page.getByLabel(/Choose files/).setInputFiles(sampleFiles.slice(0, 3));
  await expect(page.locator('article').first()).toBeVisible();
  await expectAccessible(page, 'the upload previews');

  await page.goto('/report?branch=Rishon+LeZion');
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeVisible();
  await expectAccessible(page, 'the report');

  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectAccessible(page, 'settings');

  await page.goto('/?from=2026-09-20&to=2026-09-14');
  await expect(page.getByText(/can't be shown/)).toBeVisible();
  await expectAccessible(page, 'a fixed link with its note');

  await page.goto('/nope');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expectAccessible(page, 'the not-found page');
});

test('E10 links that cannot be shown as sent are fixed and explained', async ({ page }) => {
  await page.goto('/?from=2025-01-01&to=2026-09-20&status=red');
  await expect(page.getByRole('status').filter({ hasText: "can't be shown" })).toContainText(
    'choose at most 366 days',
  );
  await expect(page).toHaveURL(/\/\?status=red$/);

  await page.goto('/fridges/1?from=2026-09-14');
  await expect(page.getByText(/Those dates can't be shown: choose both dates/)).toBeVisible();

  await page.goto('/report?branch=haifa');
  await expect(page.getByLabel('Branch')).toHaveValue('Haifa');
  await expect(page).toHaveURL(/branch=Haifa$/);

  await page.goto('/report?branch=Nowhere');
  await expect(
    page.getByText('There is no branch called "Nowhere". Showing all branches.'),
  ).toBeVisible();

  await page.goto('/fridges/abc');
  await expect(page.getByRole('alert')).toContainText('Invalid id', { timeout: 10_000 });
  await page.goto('/fridges/9999');
  await expect(page.getByRole('alert')).toContainText('Fridge not found', { timeout: 10_000 });
  await page.goto('/nope');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('E12b phone layout: no sideways scrolling, thumb-sized buttons, one heading per page', async ({
  page,
}) => {
  for (const url of ['/', '/upload', '/report', '/settings', '/fridges/1']) {
    await page.goto(url);
    await expect(page.locator('h1')).toHaveCount(1);
    await expectNoSideways(page);
  }
  // The arrow sits at the right edge, as far in as the text is on the left: no blank strip.
  await page.goto('/report');
  for (const label of ['Branch', 'Times above the limit']) {
    const padding = await page
      .getByLabel(label)
      .evaluate((menu) => [
        getComputedStyle(menu).paddingLeft,
        getComputedStyle(menu).paddingRight,
      ]);
    expect(padding[1], `${label} menu`).toBe(padding[0]);
  }
  await page.goto('/');
  const box = await page.getByRole('button', { name: 'Change dates' }).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(40);
});

test('E13 the browser is told to load only the app own files', async ({ request }) => {
  for (const url of ['/', '/api/overview', '/api/nope']) {
    const response = await request.get(url);
    const headers = response.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-powered-by']).toBeUndefined();
  }
});
