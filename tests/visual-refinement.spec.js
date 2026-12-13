const { test, expect } = require('@playwright/test');

// Guard the release's visible workflows, containment and unchanged prompt copying.
for (const width of [1366, 768, 390, 320]) {
  test(`V5 presentation and controls at ${width}px`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const noOverflow = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    };
    const capture = async name => {
      await page.screenshot({ path: testInfo.outputPath(`${name}-${width}.png`) });
    };

    await page.goto('/index.html');
    await expect(page.locator('#start-full')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await noOverflow();
    await expect(page.locator('#exam')).toBeHidden();
    if (width === 1366) {
      const start = await page.locator('#start-full').boundingBox();
      expect(start.y + start.height).toBeLessThan(900);
    }
    await capture('written');
    const checkGuide = async () => {
      const help = page.locator('.practice-help');
      await help.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('.guide-copy p').first()).toBeVisible();
      await noOverflow();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(help).toBeFocused();
    };
    await checkGuide();
    await page.locator('#start-ahd').click();
    await expect(page.locator('#question-content input').first()).toBeVisible();
    await expect(page.locator('#landing')).toBeHidden();
    await noOverflow();
    await capture('exam');

    await page.goto('/applied-exam.html');
    await expect(page.locator('#framework-day-name')).not.toBeEmpty();
    await page.evaluate(() => document.fonts.ready);
    await noOverflow();
    await capture('applied-home');
    await checkGuide();
    const sections = page.locator('.applied-subtabs, #applied-home > article');
    await expect(sections).toHaveCount(4);
    await expect(page.locator('#applied-home h2')).toHaveText([
      'Official Royal College resources', 'Today’s Challenge', 'Framework of the Day'
    ]);
    const bounds = await sections.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    for (let i = 1; i < bounds.length; i++) expect(bounds[i].top).toBeGreaterThan(bounds[i - 1].bottom);
    await expect(page.locator('.applied-resource-strip a')).toHaveCount(4);
    const challenge = page.locator('.today-challenge-card');
    const names = new Set();
    for (let i = 0; i < 6; i++) {
      names.add(await challenge.locator('h3').textContent());
      const picture = await challenge.locator('img').boundingBox();
      const next = await challenge.locator('.today-challenge-next').boundingBox();
      expect(next.y + next.height + 10).toBeLessThanOrEqual(picture.y);
      const controls = await challenge.locator('.feature-card-actions').boundingBox();
      expect(picture.y + picture.height + 10).toBeLessThanOrEqual(controls.y);
      await expect(challenge.getByRole('button')).toHaveCount(2);
      await challenge.getByRole('button', { name: 'New challenge', exact: true }).click();
    }
    expect(names.size).toBe(6);
    await challenge.getByRole('button', { name: 'Open in Challenge Scenarios' }).click();
    await expect(page.locator('#panel-challenge-scenarios')).toBeVisible();
    await expect(page.locator('.applied-banner')).toBeHidden();
    await page.locator('[data-open-home]').click();
    await expect(page.locator('.applied-banner')).toBeVisible();
    await page.locator('#tab-start-practising').click();
    await expect(page.locator('.gpt-launcher-item')).toHaveCount(9);
    await noOverflow();
    await page.locator('#panel-start-practising').scrollIntoViewIfNeeded();
    await capture('topic-cards');
    await expect(page.locator('.launch-now-btn').first()).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(page.locator('.launch-now-btn').first()).toHaveCSS('text-decoration-line', 'none');
    await page.locator('.launch-now-btn').first().focus();
    // Use real keyboard navigation so :focus-visible reflects keyboard modality.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.launch-now-btn').first()).toHaveCSS('outline-style', 'solid');

    // Arrow navigation must continue to select the existing panels.
    await page.locator('#tab-start-practising').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#panel-challenge-scenarios')).toBeVisible();
    const neighbour = await page.locator('.challenge-scenario-card').nth(1).boundingBox();
    await page.locator('.challenge-toggle').first().click();
    const expandedNeighbour = await page.locator('.challenge-scenario-card').nth(1).boundingBox();
    expect(Math.abs(neighbour.height - expandedNeighbour.height)).toBeLessThan(2);
    const scenarioPrompt = await page.locator('#challenge-prompt-0').inputValue();
    await page.locator('.copy-prompt-btn').first().click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(scenarioPrompt);
    await noOverflow();
    await page.locator('.challenge-scenario-card').first().scrollIntoViewIfNeeded();
    await capture('expanded-challenge');

    await page.locator('#tab-builder').click();
    await page.locator('#builder-topic').selectOption('emergency');
    const prompt = await page.locator('#builder-prompt').inputValue();
    expect(prompt).toContain('Emergency Preparedness');
    await page.locator('#builder-output .copy-prompt-btn').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(prompt);
    const promptBox = await page.locator('#builder-prompt').evaluate(el => ({
      width: el.getBoundingClientRect().width,
      available: el.parentElement.getBoundingClientRect().width,
      overflow: getComputedStyle(el).overflowY
    }));
    expect(promptBox.width).toBeLessThanOrEqual(promptBox.available + 1);
    expect(promptBox.overflow).toBe('auto');
    await noOverflow();
    await page.locator('#builder-output').scrollIntoViewIfNeeded();
    await capture('builder');
    for (const tab of ['exam-tests', 'hot-topics', 'study-planner']) {
      await page.locator(`#tab-${tab}`).click();
      await noOverflow();
    }
    expect(errors).toEqual([]);
  });
}

test('Applied tools lift on hover and the daily cards advance without queuing or losing focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/applied-exam.html');
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(6);
  for (const tab of await tabs.all()) {
    const start = await tab.boundingBox();
    await tab.hover();
    await expect(tab.locator('.applied-subtab-icon')).toHaveCSS('animation-name', 'tool-hop');
    await expect.poll(async () => (await tab.boundingBox()).y).toBeLessThan(start.y - 2);
  }
  await page.mouse.move(0, 0);

  for (const [selector, effect, total] of [
    ['.today-challenge-card', 'deal-case', 6], ['.framework-day-card', 'raise-point', 8]
  ]) {
    const card = page.locator(selector);
    const advance = card.locator('.daily-heading button');
    const start = await card.locator('h3').textContent();
    await advance.press('Enter');
    await expect(advance).toBeFocused();
    await expect(card.locator('h3')).not.toHaveText(start);
    // The new title is available synchronously even when the reveal is still playing.
    const result = await card.evaluate((node, count) => {
      const names = [];
      for (let i = 1; i < count; i++) {
        names.push(node.querySelector('h3').textContent);
        node.querySelector('.daily-heading button').click();
      }
      return {
        names,
        animations: node.getAnimations({ subtree: true }).map(animation => animation.animationName)
      };
    }, total);
    expect(new Set([...result.names, start]).size).toBe(total);
    expect(result.animations).toEqual(expect.arrayContaining([effect, 'refresh-turn', 'card-glow']));
    await expect(card.locator('h3')).toHaveText(start);
    await expect(card).not.toHaveClass(/advancing/);
    await expect(advance).toBeFocused();
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await tabs.first().hover();
  await expect(tabs.first()).toHaveCSS('transform', 'none');
  await expect(tabs.first().locator('.applied-subtab-icon')).toHaveCSS('animation-name', 'none');
  for (const advance of await page.locator('.daily-heading button').all()) {
    await advance.click();
    await expect(advance).toBeFocused();
  }
  expect(await page.locator('#applied-home').evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
});
