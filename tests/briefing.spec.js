const { test, expect } = require('@playwright/test');
const { validIssue, classified, calendar, products, sources, tiers } = require('../news-editions');
const feed = require('../content/news.json');
const firstEdition = feed.briefings.find(issue => issue.date === '2026-12-07');

test('all scheduled editions have dated sources and complete, distinct study prompts', async ({ page }) => {
  await page.goto('/news.html');
  const topics = await page.evaluate(() => TOPIC_META);
  const dates = new Set();
  for (const issue of feed.briefings) {
    expect(validIssue(issue, topics), issue.date).toBe(true);
    expect(dates.has(issue.date)).toBe(false);
    dates.add(issue.date);
    for (const key of ['title', 'saq', 'oral']) {
      expect(new Set(issue.picks.map(item => item[key])).size).toBe(issue.picks.length);
    }
  }
});

test('Ottawa switches at 9 a.m. Monday in winter and summer', () => {
  for (const [monday, hour] of [['2026-12-14', 14], ['2027-03-15', 13], ['2027-11-08', 14]]) {
    const boundary = Date.parse(monday + 'T' + hour + ':00:00Z');
    expect(calendar(new Date(boundary - 1)).monday).not.toBe(monday);
    expect(calendar(new Date(boundary)).monday).toBe(monday);
  }
});

test('the guide searches beyond the weekly picks, without changing the 14-day count', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T18:00:00Z'));
  await page.goto('/news.html#guide');
  const guide = page.getByRole('dialog');
  await expect(guide).toHaveAccessibleName('Getting the most out of Public Health News');
  await expect(guide).toContainText('Monday at 9 a.m. Eastern');
  await expect(guide).toContainText('14 days');
  await expect(page.locator('#count')).toHaveText('45');
  await guide.getByRole('button', { name: /oral health/i }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('oral health');
  await expect(page.locator('article')).toHaveCount(2);
  await expect(page.locator('#count')).toHaveText('45');
  await page.locator('#recent').click();
  await expect(page.locator('article')).toHaveCount(9);
  await page.locator('#weekly').click();
  await expect(page.locator('article')).toHaveCount(3);
  await page.getByRole('searchbox').fill('Measles');
  await expect(page.locator('article')).toHaveCount(2);
  await page.locator('#reset').click();
  await expect(page.locator('article')).toHaveCount(3);
  await page.locator('#period').selectOption('7');
  await page.locator('#period').selectOption('90');
  await expect(page.locator('#archive')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('searchbox').fill('Canada');
  await expect(page.locator('article').first()).toBeVisible();
  await page.locator('#archive').click();
  while (await page.locator('#more').isVisible()) await page.locator('#more').click();
  await expect(page.locator('article')).toHaveCount(129);
});

test('the original source and both prompts stay together, including on touch layouts', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T18:00:00Z'));
  await page.goto('/news.html');
  for (const [index, item] of firstEdition.picks.entries()) {
    const row = page.locator('article').nth(index);
    const title = row.locator('a');
    await expect(title).toHaveAttribute('href', item.url);
    await title.hover();
    await expect(row.locator('.study')).toBeVisible();
    await expect(row.locator('.saq')).toHaveText(item.saq);
    await expect(row.locator('.oral')).toHaveText(item.oral);
    await page.keyboard.press('Escape');
    await expect(row.locator('.study')).toBeHidden();
  }
  await page.setViewportSize({ width: 320, height: 780 });
  const button = page.locator('.talk').first();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#help')).toBeVisible();
  await page.locator('#help').press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('#help')).toBeFocused();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
});

test('a staged edition and related articles appear together, only at the Eastern release', async ({ page }) => {
  const [sample] = firstEdition.picks;
  const pick = { ...sample, title: 'Synthetic new reading', updated: '2026-12-13', url: sample.url + '-new' };
  const extra = { ...pick, title: 'Synthetic related item', url: sample.url + '-extra' };
  const issue = { date: '2026-12-14', picks: [pick], related: [extra] };
  const data = { ...feed, briefings: [firstEdition, issue] };
  await page.route('**/content/news.json', route => route.fulfill({ json: data }));
  await page.clock.install({ time: new Date('2026-12-14T13:59:00Z') });
  await page.clock.pauseAt(new Date('2026-12-14T13:59:40Z'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/news.html');
  await expect(page.locator('#heading')).toContainText('December 7');
  await page.getByRole('searchbox').fill('Synthetic');
  await expect(page.locator('article')).toHaveCount(0);
  await page.clock.fastForward(31000);
  await expect(page.locator('article')).toHaveCount(2);
  await page.locator('#weekly').click();
  await expect(page.locator('#heading')).toContainText('December 14');
  await expect(page.locator('.current-pick .pick-label')).toHaveText('This week');
  await expect(page.locator('article a')).toHaveText([pick.title]);
});

test('the 14-day count includes today and day 13, excluding tomorrow, missing dates and day 14', async ({ page }) => {
  const rows = [null, '2026-11-28', '2026-11-29', '2026-12-12', '2026-12-13'].map((updated, i) => ({
    ...firstEdition.picks[0], updated, title: 'Synthetic ' + i, url: firstEdition.picks[0].url + i
  }));
  await page.clock.setFixedTime(new Date('2026-12-13T02:30:00Z'));
  await page.route('**/content/news.json', route => route.fulfill({ json: { items: rows } }));
  await page.goto('/news.html');
  await expect(page.locator('#count')).toHaveText('2');
  await page.locator('#recent').click();
  await expect(page.locator('article a')).toHaveText(['Synthetic 3', 'Synthetic 2']);
});

test('reject malformed or oversized editions and retain the previous issue', async ({ page }) => {
  const base = firstEdition.picks[0];
  const picks = Array.from({ length: 8 }, (_, i) => ({
    ...base, title: 'Synthetic ' + i, url: base.url + i, updated: '2026-12-10'
  }));
  const issue = { date: '2026-12-14', picks, related: [] };
  const topics = { communicable: {} };
  expect(validIssue(issue, topics)).toBe(false);
  expect(validIssue({ ...issue, picks: picks.slice(0, 7) }, topics)).toBe(true);
  for (const bad of [{ saq: '' }, { oral: '' }, { updated: '2026-12-14' },
    { updated: '2026-12-06' }, { source: 'who', url: 'https://who.int.invalid/story' }]) {
    expect(validIssue({ ...issue, picks: [{ ...picks[0], ...bad }] }, topics)).toBe(false);
  }
  await page.clock.setFixedTime(new Date('2026-12-14T14:00:00Z'));
  await page.route('**/content/news.json', route => route.fulfill({ json: {
    ...feed, briefings: [issue, firstEdition]
  } }));
  await page.goto('/news.html');
  await expect(page.locator('#heading')).toContainText('December 7');
  await expect(page.locator('.current-pick')).toHaveCount(0);
  await expect(page.locator('article')).toHaveCount(3);
});

test('the archive covers all nine subjects and products and lists every approved source by tier', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T18:00:00Z'));
  await page.goto('/news.html');
  await expect(page.locator('#cards')).toHaveClass('list');
  await expect(page.locator('article.current-pick')).toHaveCount(3);
  await expect(page.locator('#subject option')).toHaveCount(10);
  await expect(page.locator('#product option')).toHaveText(['All knowledge products', ...products]);
  await expect(page.locator('#source optgroup')).toHaveCount(3);
  expect(Object.values(tiers).flat().sort()).toEqual(Object.keys(sources).sort());
  await expect(page.locator('#source option')).toHaveCount(Object.keys(sources).length + 1);
  const topics = await page.evaluate(() => TOPIC_META);
  for (const item of feed.items) expect(classified(item, topics), item.title).toBe(true);
  const rows = feed.items.filter(item => (item.updated || item.published) >= '2026-09-14');
  expect(new Set(rows.map(item => item.type))).toEqual(new Set(products));
  for (const id of Object.keys(topics)) {
    const publishers = new Set(rows.filter(item => item.subject === id).map(item => item.source));
    expect(publishers.size, id).toBeGreaterThanOrEqual(2);
    await page.locator('#subject').selectOption(id);
    await expect(page.locator('article .topic').first()).toHaveText(topics[id].label);
  }
  await page.locator('#subject').selectOption('environment');
  await page.locator('#product').selectOption('Systematic Review / Meta-analysis');
  await page.locator('#source').selectOption('inspq');
  await page.locator('#period').selectOption('7');
  await page.getByRole('searchbox').fill('quebec chaleur');
  await expect(page.locator('article')).toHaveCount(2);
  await expect(page.locator('#source option[value=inspq]')).toContainText('· 2');
  await expect(page.locator('.current-pick')).toHaveCount(0);
  await page.locator('#source').selectOption('epa');
  await expect(page.locator('#notice')).toContainText('No updates match');
  await page.locator('#reset').click();
  await expect(page.locator('article.current-pick')).toHaveCount(3);
  for (const [term, publisher] of [['CIG', 'cig'], ['WHO', 'who'], ['US CDC', 'cdc'], ['PHAC', 'phac']]) {
    await page.getByRole('searchbox').fill(term);
    await expect(page.locator('article').first()).toContainText(sources[publisher][0]);
    expect(await page.evaluate(() => matches.every(i => i.source === matches[0].source))).toBe(true);
  }
});

test('require recognized subject and knowledge product on picks and related archive releases', () => {
  const pick = firstEdition.picks[0];
  const topics = { [pick.subject]: true };
  const extra = { ...pick, title: 'Additional source', url: pick.url + '-extra' };
  const issue = { ...firstEdition, picks: [pick], related: [extra] };
  expect(validIssue(issue, topics)).toBe(true);
  for (const invalid of [{ subject: 'bogus' }, { type: 'News release' }]) {
    expect(validIssue({ ...issue, related: [{ ...extra, ...invalid }] }, topics)).toBe(false);
    expect(validIssue({ ...issue, picks: [{ ...pick, ...invalid }] }, topics)).toBe(false);
  }
});
