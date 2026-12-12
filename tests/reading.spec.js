const { test, expect } = require('@playwright/test');
const collection = require('../content/reading.json');

test('all four destinations share navigation and reading uses the Applied subjects in order', async ({ page }) => {
  const nav = page.locator('.site-tabs');
  const labels = ['Written SAQ Simulator', 'Applied Exam Hub', 'Foundational Reading', 'Public Health News'];
  await page.goto('/index.html');
  await expect(nav.locator('a')).toHaveText(labels);
  await nav.getByText('Applied Exam Hub').click();
  await expect(nav.locator('a')).toHaveText(labels);
  await page.locator('#tab-start-practising').click();
  const launchers = page.locator('.gpt-launcher-item');
  await expect(launchers).toHaveCount(9);
  const topics = await launchers.evaluateAll(items => items.map(item => ({
    id: item.dataset.topicId,
    label: item.querySelector('.gpt-launcher-title').textContent,
    color: item.style.getPropertyValue('--topic-color')
  })));
  await nav.getByText('Foundational Reading').click();
  await expect(nav.locator('a')).toHaveText(labels);
  await expect(nav.locator('[aria-current]')).toHaveText('Foundational Reading');
  const subjects = page.locator('#subjects button');
  await expect(subjects).toHaveCount(9);
  for (const [i, topic] of topics.entries()) {
    const button = subjects.nth(i);
    await expect(button).toHaveText((i + 1) + '. ' + topic.label);
    await expect(button).toHaveAttribute('data-id', topic.id);
    expect(await button.evaluate(el => el.style.getPropertyValue('--subject'))).toBe(topic.color);
    const primary = collection.filter(book => book.subjects[0] === topic.id);
    expect(new Set(primary.map(book => book.publisher)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(primary.map(book => book.level))).toEqual(new Set(['Essential', 'Recommended', 'Further reading']));
    await button.click();
    const matches = collection.filter(book => topic.id === 'all' || book.subjects.includes(topic.id));
    await expect(page.locator('#count')).toHaveText(String(matches.length));
    await expect(page.locator('article .title')).toHaveText(matches.slice(0, 9).map(book => book.title));
  }
  await nav.getByText('Public Health News').click();
  await expect(nav.locator('a')).toHaveText(labels);
  await nav.getByText('Foundational Reading').click();
  await expect(page.locator('#count')).toHaveText(String(collection.length));
});

test('every reading has an attributed, distinct HTTPS source and a complete study guide', async ({ page }) => {
  await page.goto('/reading.html');
  const more = page.locator('#more');
  await expect(page.locator('article')).toHaveCount(9);
  for (let i = 9; i < collection.length; i += 9) {
    await more.press('Enter');
    await expect(page.locator('article .title').nth(i)).toBeFocused();
  }
  await expect(more).toBeHidden();
  await expect(page.locator('article')).toHaveCount(collection.length);
  const urls = await page.locator('article .open').evaluateAll(links => links.map(link => link.href));
  expect(new Set(urls).size).toBe(collection.length);
  expect(urls.every(url => new URL(url).protocol === 'https:')).toBe(true);
  expect(await page.locator('article .title').evaluateAll(links => links.map(link => link.href))).toEqual(urls);
  expect(await page.locator('article').evaluateAll(cards => cards.every(card =>
    ['.citation', '.when', '.focus', '.quick', '.saq', '.oral'].every(selector => card.querySelector(selector).textContent.trim())
  ))).toBe(true);
});

test('filters combine with acronym searches and keyboard-accessible guides', async ({ page }) => {
  await page.goto('/reading.html');
  await page.locator('[data-id="communicable"]').click();
  const search = page.getByRole('searchbox');
  await search.fill('tb PHAC');
  await page.getByLabel('Reading level').selectOption('Essential');
  await expect(page.locator('article .title')).toHaveText('Canadian Tuberculosis Standards');
  await expect(page.locator('article .open')).toHaveAttribute('href', /canada\.ca\/.*canadian-tuberculosis-standards\.html$/);
  await expect(page.locator('article .open')).toHaveAttribute('target', '_blank');
  await page.locator('article .expand').press('Enter');
  await expect(page.locator('.notes')).toBeVisible();
  await expect(page.locator('.focus')).toContainText('chapters');
  await page.locator('article .expand').press('Space');
  await expect(page.locator('.notes')).toBeHidden();
  await page.getByLabel('Reading level').selectOption('Further reading');
  await expect(page.locator('#notice')).toContainText('No readings match');
  await page.locator('#clear').click();
  await expect(search).toBeFocused();
  await search.fill('CCHS');
  await expect(page.locator('article .title')).toHaveText('Canadian Community Health Survey');
});

test('bookmarks persist as IDs in this browser and can be removed from Saved', async ({ page }) => {
  await page.goto('/reading.html');
  const save = page.getByRole('button', { name: 'Save Indigenous Health Primer' });
  await save.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('phpm.reading.saved.v1')))).toEqual(['primer']);
  await page.reload();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#saved').click();
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.locator('article .open')).toHaveAttribute('href', /royalcollege\.ca\/.*indigenous-health-primer-e\.pdf$/);
  await save.click();
  await expect(page.locator('#notice')).toContainText('saved list is empty');
  await expect(page.locator('#saved')).toBeFocused();
  await page.reload();
  await expect(page.locator('#saved-count')).toHaveText('0');
  await expect(save).toHaveAttribute('aria-pressed', 'false');
});

test('bookmarks still work for the visit when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Blocked'); } });
  });
  await page.goto('/reading.html');
  await page.locator('.save').first().click();
  await expect(page.locator('#saved-tip')).toContainText('until you leave');
  await page.locator('#saved').click();
  await expect(page.locator('article')).toHaveCount(1);
});

test('the collection recovers on retry and skips invalid or duplicate entries', async ({ page }) => {
  const [item] = collection;
  const replies = [{ status: 404 }, { body: 'broken' }, { json: [] }, { json: [
    null, {}, { ...item, subjects: ['unknown'] }, { ...item, url: 'javascript:void(0)' },
    { ...item, title: '<b>Plain text</b>' }, item
  ] }];
  await page.route('**/content/reading.json*', route => route.fulfill(replies.shift()));
  await page.goto('/reading.html');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#retry')).toBeHidden();
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.locator('article .title')).toHaveText('<b>Plain text</b>');
  await expect(page.locator('article b')).toHaveCount(0);
});

test('subject menu, help and expanded guides fit small screens', async ({ page }, testInfo) => {
  await page.goto('/reading.html');
  await expect(page.locator('#subjects button')).toHaveCount(9);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: testInfo.outputPath('reading-' + width + '.png') });
  }
  await page.locator('#help').press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#help')).toBeFocused();
  await page.locator('#browse').click();
  await page.locator('[data-id="environment"]').click();
  await expect(page.locator('#browse')).toBeFocused();
  await expect(page.locator('#subjects')).toBeHidden();
  await page.locator('.expand').first().click();
  await expect(page.locator('.notes').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('revised help, citations and both forms of practice are available for each reading', async ({ page }) => {
  await page.goto('/reading.html');
  await expect(page.locator('#level option').first()).toHaveText('All readings');
  await page.locator('#help').click();
  const guide = page.getByRole('dialog');
  await expect(guide).toHaveAccessibleName('Getting the most out of the Reading Room');
  await expect(guide.locator('h3')).toHaveCount(3);
  await expect(guide).toContainText('The goal is familiarity, not yet memorization.');
  await expect(guide.getByRole('link', { name: 'Public Health News' })).toHaveAttribute('href',
    'https://smcarthy.github.io/PHPM-SAQ-simulator-V1.0/news.html');
  await page.keyboard.press('Escape');
  await expect(page.locator('article')).toHaveCount(9);
  while (await page.locator('#more').isVisible()) await page.locator('#more').click();
  const shown = await page.locator('article').evaluateAll(nodes => nodes.map(node => ({
    citation: node.querySelector('.citation').textContent,
    url: node.querySelector('.quick').href,
    saq: node.querySelector('.saq').textContent,
    oral: node.querySelector('.oral').textContent,
    topic: node.querySelector('.when a').hash
  })));
  expect(shown).toHaveLength(collection.length);
  for (const [i, book] of collection.entries()) {
    expect(shown[i].citation).toContain(book.publisher + ' · ' + (/\.pdf(?:$|\?)/i.test(book.url) ? 'PDF' : 'Website') + ' · ');
    expect(shown[i].citation).toContain(String(book.year));
    expect(book.year).toBeGreaterThan(1900);
    expect(shown[i].url).toBe(new URL(book.quickUrl || book.url).href);
    expect(shown[i].url).toMatch(/^https:\/\//);
    expect(shown[i].topic).toBe('#practice-' + (book.rotation || book.subjects[0]));
    expect(shown[i].saq).not.toBe(shown[i].oral);
  }
  for (const field of ['saq', 'oral']) expect(new Set(shown.map(row => row[field])).size).toBe(shown.length);
  const charter = page.locator('article').filter({ hasText: 'Ottawa Charter for Health Promotion' }).first();
  await charter.locator('.expand').click();
  await expect(charter.locator('.citation')).toContainText('Website · 1986');
  await expect(charter.locator('.saq')).toContainText(/five action areas.*alcohol/i);
  await expect(charter.locator('.oral')).toContainText(/nicotine pouch.*teenagers.*three activities/i);
});

test('rotation links open the corresponding Start Practising card on all nine subjects', async ({ page }) => {
  await page.goto('/reading.html');
  await expect(page.locator('article')).toHaveCount(9);
  const links = await page.locator('.when a').evaluateAll(nodes => nodes.map(a => ({
    url: a.href, label: a.textContent, id: a.hash.slice(1)
  })));
  expect(new Set(links.map(link => link.id)).size).toBe(9);
  await page.locator('article').nth(1).locator('.expand').click();
  await page.locator('article').nth(1).locator('.when a').click();
  await expect(page.locator('#practice-health-promotion')).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  for (const { url, label, id } of links) {
    await page.goto(url);
    const card = page.locator('#' + id);
    await expect(page.locator('#tab-start-practising')).toHaveAttribute('aria-selected', 'true');
    await expect(card).toBeInViewport();
    await expect(card).toBeFocused();
    if (id !== 'practice-all') await expect(card.locator('.gpt-launcher-descriptor')).toContainText(label, { ignoreCase: true });
  }
  await page.goto('/applied-exam.html');
  await expect(page.locator('[data-home-panel]')).toBeVisible();
  await page.goto('/applied-exam.html#practice-methods');
  await expect(page.locator('#practice-methods')).toBeFocused();
  await page.goto('/applied-exam.html#practice-unknown');
  await expect(page.locator('[data-home-panel]')).toBeVisible();
});

test('returning readers see the matching cards even with the previous assets cached', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // The previous script expects a single .question field. Those unversioned
  // URLs may still be fresh in a returning visitor’s cache after deployment.
  await page.route('**/reading.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'throw new Error("Stale Reading Room script")'
  }));
  await page.route('**/content/reading.json', route => route.fulfill({ json: [{ question: 'Old guide' }] }));
  const data = page.waitForResponse('**/content/reading.json*');
  await page.goto('/reading.html');
  const version = new URL((await data).url()).searchParams.get('v');
  expect(version).toBeTruthy();
  const versions = await page.locator('script[src], link[href*="reading.css"], link[href*="banner-motion.css"]').evaluateAll(nodes =>
    nodes.map(el => new URL(el.src || el.href).searchParams.get('v')));
  expect(versions).toEqual(Array(5).fill(version));
  const heading = 'Getting the most out of the Reading Room';
  await page.getByRole('button', { name: heading }).click();
  await expect(page.getByRole('dialog', { name: heading })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-id="health-promotion"]').click();
  const expected = collection.filter(book => book.subjects.includes('health-promotion'));
  await expect(page.locator('#count')).toHaveText(String(expected.length));
  await expect(page.locator('#readings article').first()).toBeInViewport();
  await expect(page.locator('#readings .title')).toHaveText(expected.slice(0, 9).map(book => book.title));
  await page.locator('#more').click();
  await expect(page.locator('#readings .title')).toHaveText(expected.map(book => book.title));
  expect(errors).toEqual([]);
});
