// Hosted, secret-free UI check. Serve only built files and synthetic API responses.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve('react/dist'), output = resolve(process.env.QA_OUTPUT || '../hero-banner-qa');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    const page = await context.newPage(), errors = [], writes = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('fj_optional_analytics_v1', JSON.stringify({ choice: 'deny', at: Date.now() })));
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.hostname === 'fortunejobsai.com') {
        if (request.method() !== 'GET') { writes.push(url.pathname); return route.abort(); }
        const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
        if (!file.startsWith(root + sep)) return route.abort();
        try { return route.fulfill({ status: 200, contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[extname(file)] || 'application/octet-stream', body: await readFile(file) }); }
        catch { return route.fulfill({ status: 404, body: 'Not found' }); }
      }
      if (url.hostname.endsWith('.supabase.co')) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
      return route.abort();
    });
    await page.goto('https://fortunejobsai.com/find-jobs.html');
    await page.getByRole('group', { name: '1 of 10: Find your next role', exact: true }).waitFor();
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /play|pause|resume automatic/i }).count(), 0);
    if (width === 390) await page.getByRole('group', { name: '2 of 10: Free ATS score', exact: true }).waitFor({ timeout: 4500 });
    for (const i of Array.from({ length: 10 }, (_, i) => i)) {
      await page.getByRole('combobox', { name: 'Choose a banner', exact: true }).selectOption(String(i));
      const slide = page.locator('.hero-banner-slide:not([hidden])');
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.hero-banner-slide:not([hidden]) img')).every(image => image.complete && image.naturalWidth > 0));
      const geometry = await slide.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const textClipped = Array.from(element.querySelectorAll('h2,.hero-banner-description,.hero-banner-link,.hero-banner-brand')).some(text => {
          const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT); let node;
          while ((node = walker.nextNode())) {
            const range = document.createRange(); range.selectNodeContents(node);
            if (Array.from(range.getClientRects()).some(r => r.right > bounds.right - 3 || r.left < bounds.left + 3 || r.bottom > bounds.bottom - 3)) return true;
          }
          return false;
        });
        const description = element.querySelector('.hero-banner-description').getBoundingClientRect();
        const cta = element.querySelector('.hero-banner-link').getBoundingClientRect();
        const image = element.querySelector('img');
        const heading = element.querySelector('h2'), link = element.querySelector('.hero-banner-link');
        return { textClipped, textOverlap: description.bottom > cta.top + 1, imageLoaded: !image || (image.complete && image.naturalWidth > 0), width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
          headlineLines: heading.getBoundingClientRect().height / parseFloat(getComputedStyle(heading).lineHeight),
          linkBottomSpace: element.getBoundingClientRect().bottom - link.getBoundingClientRect().bottom };
      });
      assert.equal(geometry.textClipped, false, `Banner ${i} at ${width}px: text is clipped`);
      assert.equal(geometry.textOverlap, false, `Banner ${i} at ${width}px: copy overlaps link`);
      assert(geometry.imageLoaded, `Banner ${i}: artwork did not load`);
      assert(geometry.scrollWidth <= width, `Document overflows ${width}px`);
      assert(geometry.headlineLines < 4.2, `Banner ${i} at ${width}px: headline wraps beyond four lines`);
      assert(geometry.linkBottomSpace >= 8, `Banner ${i} at ${width}px: link is too close to the clipped edge`);
      await page.locator('.home-banner-intro').screenshot({ path: join(output, `${width}-banner-${i + 1}.png`), animations: 'disabled' });
    }
    if (width < 700) {
      const saved = page.locator('nav.mobile-tabs').getByRole('link', { name: 'Saved', exact: true });
      assert(await saved.evaluate(element => { const r = element.getBoundingClientRect(); return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), 'Mobile Saved tab is covered');
    }
    assert.deepEqual(errors, []); assert.deepEqual(writes, []);
    results.push({ width, slides: 10, passed: true, automaticAdvanceVerified: width === 390 });
    await context.close();
  }
  await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally { await browser.close(); }
