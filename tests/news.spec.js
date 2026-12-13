const { test, expect } = require('@playwright/test');
const { sources, tiers } = require('../news-editions');

// Synthetic test entries only. No claims, dates or links from this fixture are published.
const today = '2026-12-12T18:00:00Z';
const sample = {
  lastSuccessfulRefresh: today,
  sources: {
    phac: { available: true, lastSuccess: today },
    hc: { available: true, lastSuccess: today },
    statcan: { available: true, lastSuccess: today }
  },
  items: [
    { source: 'hc', title: 'Example policy', category: 'Policy & programs', subject: 'systems', type: 'Policy / Legislation', updated: '2026-12-04',
      url: 'https://www.canada.ca/en/health-canada/news/example.html' },
    { source: 'phac', title: 'Example guidance', category: 'Guidance', subject: 'communicable', type: 'Practice Guideline', published: '2026-12-11',
      url: 'https://www.canada.ca/en/public-health/news/example.html?a=1&b=2#part', excerpt: 'Sample text for search.' },
    { source: 'statcan', title: 'Example survey', category: 'Surveillance', subject: 'methods', type: 'Surveillance Report', updated: '2026-10-01',
      url: 'https://www.statcan.gc.ca/daily-quotidien/sample.html' }
  ]
};

async function openNews(page, data = sample) {
  await page.clock.setFixedTime(new Date(today));
  await page.route('**/content/news.json', route => route.fulfill({ json: data }));
  await page.goto('/news.html');
}

test('shared navigation works in both directions and hides during written practice', async ({ page }) => {
  await page.goto('/index.html');
  const nav = page.locator('.site-tabs');
  await nav.getByText('Public Health News').click();
  await expect(nav.locator('[aria-current]')).toHaveText('Public Health News');
  await nav.getByText('Applied Exam Hub').click();
  await expect(page.locator('#framework-day-name')).not.toBeEmpty();
  await nav.getByText('Public Health News').click();
  await nav.getByText('Written SAQ Simulator').click();
  await page.locator('#start-ahd').click();
  await expect(nav).toBeHidden();
});

test('source dates, original links and combined filters', async ({ page }) => {
  await openNews(page);
  const first = page.locator('article').first();
  await expect(page.locator('#freshness')).toContainText('Up to date');
  await expect(first).toContainText('Public Health Agency of Canada');
  await expect(first).toContainText('Published Dec 11, 2026');
  await expect(first.locator('a')).toHaveAttribute('href', sample.items[1].url);
  await expect(page.locator('article').nth(1)).toContainText('Updated Dec 4, 2026');
  await page.getByLabel('Date range').selectOption('7');
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByLabel('Source', { exact: true }).selectOption('phac');
  await page.getByLabel('Knowledge product').selectOption('Practice Guideline');
  await page.getByRole('searchbox').fill('SAMPLE text');
  await expect(first).toContainText('Example guidance');
  await page.getByLabel('Knowledge product').selectOption('Surveillance Report');
  await expect(page.locator('#notice')).toContainText('No updates match');
  await page.getByText('Clear filters').click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.locator('article')).toHaveCount(3);
  await page.getByLabel('Source', { exact: true }).selectOption('statcan');
  await expect(page.locator('article')).toHaveCount(1);
  await expect(first).toContainText('Example survey');
});

test('invalid entries, duplicate URLs, titles, IDs and untrusted markup', async ({ page }) => {
  const [item] = sample.items;
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await openNews(page, {
    ...sample,
    items: [
      null, 0, {}, { ...item, title: {} }, { ...item, source: 'constructor' },
      { ...item, url: 'javascript:alert(1)' }, { ...item, url: 'https://www.canada.ca.invalid/test' },
      { ...item, title: 'Old title', updated: '2025-01-01', url: item.url + '#old' },
      { ...item, title: 'EXAMPLE POLICY!', updated: '2025-05-01', url: item.url + 'other' },
      { ...item, id: 'stable', title: 'Earlier', updated: '2025-01-01', url: item.url + 'older' },
      { ...item, id: 'stable' },
      { ...item, title: '<img src=x>', excerpt: '<b>not HTML</b>', updated: '2026-12-01', url: item.url + '2' }
    ]
  });
  await expect(page.locator('article')).toHaveCount(2);
  await expect(page.locator('article').first()).toContainText('Example policy');
  await expect(page.locator('article').last()).toContainText('<img src=x>');
  await expect(page.locator('article h3 img, article b')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('stale, partial and unknown refresh status remain distinct', async ({ page }) => {
  await openNews(page, { ...sample, lastSuccessfulRefresh: '2026-12-10T18:00:00Z',
    sources: { ...sample.sources, hc: { available: false, lastSuccess: '2026-12-08T18:00:00Z' } } });
  await expect(page.locator('#freshness')).toContainText('Refresh overdue');
  await expect(page.locator('#freshness')).toContainText('Dec 10, 2026');
  await expect(page.locator('#source-warning')).toContainText('Health Canada');
  await expect(page.locator('article')).toHaveCount(3);
  await page.route('**/content/news.json', route => route.fulfill({ json: { ...sample, lastSuccessfulRefresh: null } }));
  await page.reload();
  await expect(page.locator('#freshness')).toHaveText('Last refresh unknown');
});

test('missing, malformed and empty data recover on retry', async ({ page }) => {
  await page.clock.setFixedTime(new Date(today));
  const replies = [{ status: 404 }, { body: 'broken' }, { json: { items: [] } }, { json: sample }];
  await page.route('**/content/news.json', route => route.fulfill(replies.shift()));
  await page.goto('/news.html');
  const retry = page.getByRole('button', { name: 'Try again' });
  for (const message of ['could not be loaded', 'could not be loaded', 'No updates are available']) {
    await expect(page.locator('#notice')).toContainText(message);
    await expect(page.locator('footer a')).toHaveCount(Object.keys(sources).length);
    await retry.click();
  }
  await expect(page.locator('article')).toHaveCount(3);
  await expect(retry).toBeHidden();
});

test('the footer lists every source by tier and works without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 820 } });
  await page.goto('/news.html');
  const groups = page.locator('footer details');
  await expect(groups).toHaveCount(Object.keys(tiers).length);
  for (const [index, [tier, ids]] of Object.entries(tiers).entries()) {
    const group = groups.nth(index);
    const summary = group.locator('summary');
    const [number, name] = tier.split(' · ');
    await expect(summary).toHaveText([number, name, ids.length, 'sources'].join(' '));
    await summary.press('Enter');
    const links = group.locator('a');
    await expect(links.first()).toBeVisible();
    await expect(links).toHaveCount(ids.length);
    const labels = await links.allTextContents();
    ids.forEach((id, i) => expect(labels[i]).toContain(sources[id][0]));
  }
  const urls = await page.locator('footer a:visible').evaluateAll(links => links.map(link => link.href));
  expect(new Set(urls).size).toBe(Object.keys(sources).length);
  for (const url of urls) expect(new URL(url).protocol).toBe('https:');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.close();
});

test('keyboard navigation, layout toggle and pagination preserve focus', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const items = Array.from({ length: 11 }, (_, i) => ({
    ...sample.items[0], title: 'Sample ' + i, url: sample.items[0].url + i
  }));
  await openNews(page, { ...sample, items });
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.locator('#recent')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#archive')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.getByRole('searchbox')).toHaveCSS('outline-style', 'solid');
  await expect(page.locator('#options')).toBeVisible();
  for (const id of ['subject', 'product', 'source', 'period']) {
    await page.keyboard.press('Tab');
    await expect(page.locator('#' + id)).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('List view')).toBeFocused();
  await expect(page.getByLabel('List view')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Grid view')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#cards')).not.toHaveClass('list');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('List view')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#cards')).toHaveClass('list');
  await expect(page.locator('article')).toHaveCount(9);
  await page.locator('#more').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('article')).toHaveCount(11);
  await expect(page.locator('article a').nth(9)).toBeFocused();
  await expect(page.locator('#more')).toBeHidden();
});

test('desktop and mobile layouts contain long titles, excerpts and filters', async ({ page }, testInfo) => {
  await openNews(page, { ...sample, items: [
    ...sample.items, { ...sample.items[0], url: sample.items[0].url + 'x', title: 'x'.repeat(230), excerpt: 'y'.repeat(290) }
  ] });
  await expect(page.locator('article')).toHaveCount(4);
  for (const width of [1366, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.locator('article').evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('news-' + width + '.png') });
  }
});

test('90-day search uses Ottawa dates and excludes missing, impossible, future and expired entries', async ({ page }) => {
  const dates = ['2026-09-13', '2026-09-14', '2026-12-12', '2026-12-13', null, '2026-02-30'];
  const items = dates.map((updated, i) => ({
    ...sample.items[0], updated, title: 'Boundary ' + i, url: sample.items[0].url + i
  }));
  await page.clock.setFixedTime(new Date('2026-12-13T03:00:00Z'));
  await page.route('**/content/news.json', route => route.fulfill({ json: { ...sample, items } }));
  await page.goto('/news.html');
  await expect(page.locator('#period')).toHaveValue('90');
  await page.getByRole('searchbox').fill('Boundary');
  await expect(page.locator('article a')).toHaveText(['Boundary 2', 'Boundary 1']);
  await page.locator('#period').selectOption('30');
  await expect(page.locator('article a')).toHaveText(['Boundary 2']);
  await expect(page.locator('#source option[value=hc]')).toContainText('· 1');
  await page.locator('#reset').click();
  await expect(page.locator('#period')).toHaveValue('90');
  await expect(page.locator('#source option[value=hc]')).toContainText('· 2');
});
