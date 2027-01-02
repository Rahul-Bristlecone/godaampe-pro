const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('All five pages share the same responsive typography', async t => {
  const browser = await chromium.launch({ channel: 'msedge' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const references = new Map();
  for (const folder of ['', 'about', 'downloads', 'support', 'privacy']) {
    await page.setContent(read(path.join(folder, 'index.html')).match(/<main[\s\S]*?<\/main>/)[0]);
    await page.addStyleTag({ content: read('assets/site.css') });
    for (const width of [360, 768, 1366]) {
      await page.setViewportSize({ width, height: 850 });
      const typography = await page.evaluate(() => {
        const styles = {};
        for (const selector of ['.eyebrow', '.hero-title', '.hero-description', '.card-title', 'body']) {
          const { fontSize, lineHeight, fontFamily, fontWeight, fontStyle } =
            getComputedStyle(document.querySelector(selector));
          styles[selector] = { fontSize, lineHeight, fontFamily, fontWeight, fontStyle };
        }
        return styles;
      });
      if (!folder) {
        assert.equal(typography['.hero-title'].fontSize, Math.min(36, Math.max(28, width * 0.04)) + 'px');
        assert.equal(typography['.card-title'].fontSize, '18px');
        assert.equal(typography['.hero-description'].fontSize, '14px');
        const headline = page.locator('#product');
        assert.equal(await headline.evaluate(el => getComputedStyle(el).color), 'rgb(125, 109, 152)');
        assert.equal(await headline.locator('span').evaluate(el => getComputedStyle(el).color), 'rgb(81, 128, 89)');
        references.set(width, typography);
      } else {
        assert.deepEqual(typography, references.get(width), folder + ' at ' + width + 'px');
      }
    }
  }
});

test('Trade cards loop in order, pause, and allow browsing without motion', async t => {
  const browser = await chromium.launch({ channel: 'msedge' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  page.setDefaultTimeout(5000);
  const home = read('index.html');
  await page.setContent(home.match(/<section class="home-intro"[\s\S]*?<\/section>/)[0]);
  await page.addStyleTag({ content: read('assets/site.css') });
  const list = page.locator('.check-list');
  const pause = page.locator('.check-pause');
  const browse = page.locator('.check-browse');
  const state = () => list.evaluate(el => getComputedStyle(el.firstElementChild).animationPlayState);
  const count = () => list.evaluate(el => el.getAnimations({ subtree: true }).length);

  assert.equal(await count(), 15);
  const colours = await page.locator('.trade-checks').evaluate(el => ['.card-title', '.icon-tile'].map(
    selector => getComputedStyle(el.querySelector(selector)).backgroundColor));
  assert.deepEqual(colours, ['rgb(125, 109, 152)', 'rgb(125, 109, 152)']);
  await list.hover();
  assert.equal(await state(), 'paused');
  await page.mouse.move(0, 0);
  assert.equal(await state(), 'running');
  await pause.click();
  assert.equal(await state(), 'paused');
  await page.keyboard.press('Space');
  assert.equal(await state(), 'running');

  // Seek through the entire cycle, including the last-to-first transition.
  for (const width of [320, 390, 861, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    const positions = await list.evaluate(el => {
      const animations = el.getAnimations({ subtree: true });
      const viewport = el.getBoundingClientRect();
      const bar = el.previousElementSibling;
      const top = bar.getBoundingClientRect().top;
      function seek(time) {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = time;
        }
      }
      return Array.from({ length: 16 }, (_, step) => {
        // Sample just after the 450ms slide, then well into the rest period.
        seek(step * 6000 + 5460);
        const cards = Array.from(el.children, (card, i) => ({ id: i + 1, rect: card.getBoundingClientRect() }))
          .filter(({ rect }) => rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1)
          .sort((a, b) => a.rect.top - b.rect.top);
        const untransformed = cards.every(({ id }) => getComputedStyle(el.children[id - 1]).transform === 'none');
        seek(step * 6000 + 8500);
        const stable = cards.every(({ id, rect }) => el.children[id - 1].getBoundingClientRect().top === rect.top);
        seek(step * 6000 + 5225);
        const moving = el.children[step % 15].getBoundingClientRect();
        return {
          ids: cards.map(card => card.id),
          untransformed,
          stable,
          sliding: moving.top < viewport.top && moving.bottom > viewport.top &&
            Math.abs(moving.width - viewport.width) < 1,
          fixed: bar.getBoundingClientRect().top === top && bar.getBoundingClientRect().bottom <= viewport.top
        };
      });
    });
    positions.forEach(({ ids, untransformed, stable, sliding, fixed }, step) => {
      const label = width + 'px, step ' + step;
      assert.deepEqual(ids, [1, 2, 3].map(i => (step + i) % 15 + 1), label);
      assert.ok(untransformed && stable, 'Cards should settle immediately at ' + label);
      assert.ok(sliding && fixed, label);
    });
  }

  await browse.click();
  assert.equal(await count(), 0);
  assert.ok(await list.evaluate(el => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto'));
  await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
  assert.ok(await list.evaluate(el => el.lastElementChild.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1));
  await browse.click();
  assert.equal(await count(), 15);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await count(), 0);
  assert.ok(await browse.isHidden());
  assert.equal(await list.locator('article:visible').count(), 15);
  assert.equal(await list.evaluate(el => getComputedStyle(el).overflowY), 'auto');
});

test('MSME examples rotate without controls and pause on hover or keyboard focus', async t => {
  const browser = await chromium.launch({ channel: 'msedge' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  page.setDefaultTimeout(5000);
  await page.setContent(read('index.html').match(/<main[\s\S]*?<\/main>/)[0]);
  await page.addStyleTag({ content: read('assets/site.css') });
  const deck = page.locator('.scenario-deck');
  assert.equal(await page.locator('.scenarios .check-controls, .scenarios input, .scenarios button').count(), 0);
  const state = () => deck.evaluate(el => getComputedStyle(el.firstElementChild).animationPlayState);
  await deck.hover();
  assert.equal(await state(), 'paused');
  assert.equal(await page.locator('.check-list li').first().evaluate(el => getComputedStyle(el).animationPlayState), 'running');
  await page.mouse.move(0, 0);
  assert.equal(await state(), 'running');
  await page.keyboard.press('Tab');
  await deck.focus();
  assert.equal(await state(), 'paused');
  await deck.blur();
  assert.equal(await state(), 'running');
  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    const frames = await deck.evaluate(el => {
      const animations = el.getAnimations({ subtree: true });
      return Array.from({ length: 5 }, (_, i) => {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = i * 20000 + 1000;
        }
        const visible = [...el.children].filter(story => getComputedStyle(story).visibility === 'visible');
        return {
          titles: visible.map(story => story.querySelector('h2').id),
          cards: visible.flatMap(story => [...story.querySelectorAll('article')]).length,
          height: el.clientHeight,
          fits: el.scrollWidth <= el.clientWidth
        };
      });
    });
    const order = ['supply-chain', 'food-distribution', 'textile-pricing', 'gift-packs', 'supply-chain'];
    frames.forEach((frame, i) => {
      assert.deepEqual(frame, { titles: [order[i]], cards: 3, height: frames[0].height, fits: true });
    });
  }
  assert.equal(await page.locator('.check-list').evaluate(el => el.getAnimations({ subtree: true }).length), 15);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await deck.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  assert.equal(await deck.locator('article:visible').count(), 12);
});
