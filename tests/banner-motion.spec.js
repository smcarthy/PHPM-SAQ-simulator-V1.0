const { test, expect } = require('@playwright/test');

// Read the actual drawing layer or SVG paths so a working button alone can't
// pass the test when a scene has stopped rendering.
async function scene(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('.library-scene canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      const sample = (...area) => {
        const pixels = ctx.getImageData(...area).data;
        return pixels.reduce((hash, byte) => (Math.imul(31, hash) + byte) | 0, 0);
      };
      return {
        snow: sample(310, 165, 145, 120),
        steam: sample(230, 455, 85, 52),
        cat: sample(670, 515, 120, 65)
      };
    }
    const svg = document.querySelector('.shore-art').contentDocument;
    const position = id => svg.querySelector('#' + id + ' path').getAttribute('transform');
    return { clouds: position('clouds'), birds: position('gulls'), water: position('ripples') };
  });
}

async function expectMotion(page) {
  const before = await scene(page);
  await expect.poll(async () => {
    const after = await scene(page);
    return Object.keys(before).filter(part => before[part] === after[part]);
  }).toEqual([]);
}

async function expectStill(page) {
  const before = await scene(page);
  await page.evaluate(() => new Promise(resolve => {
    const start = performance.now();
    function check(now) {
      if (now - start > 200) resolve();
      else requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  }));
  expect(await scene(page)).toEqual(before);
}

for (const name of ['reading', 'news']) {
  test(name + ' banner moves, pauses via keyboard and stops offscreen', async ({ page }) => {
    await page.goto(name + '.html');
    const toggle = page.locator('.banner-toggle');
    await expect(toggle).toHaveAccessibleName('Pause banner animation');
    await expectMotion(page);
    await toggle.press('Enter');
    await expect(toggle).toHaveAccessibleName('Play banner animation');
    await expectStill(page);
    await toggle.press('Space');
    await expectMotion(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('main section').first()).not.toBeInViewport();
    await expectStill(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectMotion(page);
  });

  test(name + ' starts still on a phone with reduced motion and allows opt-in', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(name + '.html');
    const play = page.getByRole('button', { name: 'Play banner animation' });
    await expect(play).toBeInViewport();
    await expectStill(page);
    await play.click();
    await expectMotion(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expectMotion(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(play).toBeVisible();
    await expectStill(page);
  });
}

test('pausing one banner also pauses the other in the same tab', async ({ page }) => {
  await page.goto('reading.html');
  await page.getByRole('button', { name: 'Pause banner animation' }).click();
  await page.locator('.site-tabs').getByText('Public Health News').click();
  await expect(page.getByRole('button', { name: 'Play banner animation' })).toBeVisible();
  await expectStill(page);
});
