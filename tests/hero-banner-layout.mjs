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
// Each delivered banner is compared with its own approved source file, pixel for pixel.
const bannerFile = i => `react/src/seeker/banner-art/approved-${String(i + 1).padStart(2, '0')}.webp`;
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
        const frame = element.querySelector('.hero-approved-frame').getBoundingClientRect();
        const image = element.querySelector('img'), rect = image.getBoundingClientRect();
        const link = element.querySelector('a'), action = element.querySelector('.hero-banner-action').getBoundingClientRect();
        return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
          notUpscaled: rect.width <= image.naturalWidth + 1, complete: image.complete && image.naturalWidth > 0, fit: getComputedStyle(image).objectFit,
          imageInsideFrame: rect.left >= frame.left - 1 && rect.right <= frame.right + 1 && rect.top >= frame.top - 1 && rect.bottom <= frame.bottom + 1,
          wholeBannerClickable: link.contains(image), linkHeight: link.getBoundingClientRect().height,
          ctaVisible: action.height >= 30 && action.bottom <= element.getBoundingClientRect().bottom + 1 };
      });
      assert(geometry.notUpscaled, `Banner ${i}: artwork enlarged beyond original width`);
      assert(geometry.complete && geometry.imageInsideFrame && geometry.fit === 'contain', `Banner ${i} at ${width}: artwork clipped or missing`);
      assert(geometry.wholeBannerClickable && geometry.linkHeight >= 44 && geometry.ctaVisible, `Banner ${i}: inaccessible link`);
      assert(geometry.scrollWidth <= width, `Document overflows ${width}px`);
      // Compare decoded pixels, not a recreated illustration or an approximate screenshot.
      const reference = 'data:image/webp;base64,' + (await readFile(bannerFile(i))).toString('base64');
      const fidelity = await slide.locator('img').evaluate(async (image, { reference, crop }) => {
        const source = new Image(); source.src = reference; await source.decode();
        const [left,top,right,bottom] = crop, width = right-left, height = bottom-top;
        const canvas = document.createElement('canvas'); canvas.width=width; canvas.height=height;
        const ctx = canvas.getContext('2d', {willReadFrequently:true});
        ctx.drawImage(source,left,top,width,height,0,0,width,height);
        const expected=ctx.getImageData(0,0,width,height).data;
        ctx.clearRect(0,0,width,height);ctx.drawImage(image,0,0);
        const actual=ctx.getImageData(0,0,width,height).data;let differences=0;
        for(let j=0;j<actual.length;j++)if(actual[j]!==expected[j])differences++;
        return { differences, sizeMatches:image.naturalWidth===width && image.naturalHeight===height };
      }, {reference,crop:[0,0,1344,756]});
      assert.equal(fidelity.differences,0,`Banner ${i}: does not match approved artwork`);
      assert(fidelity.sizeMatches);
      await page.locator('.home-banner-intro').screenshot({ path: join(output, `${width}-banner-${i + 1}.png`), animations: 'disabled' });
    }
    if (width < 700) {
      const saved = page.locator('nav.mobile-tabs').getByRole('link', { name: 'Saved', exact: true });
      assert(await saved.evaluate(element => { const r = element.getBoundingClientRect(); return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), 'Mobile Saved tab is covered');
    }
    assert.deepEqual(errors, []); assert.deepEqual(writes, []);
    results.push({ width, slides: 10, passed: true, exactArtworkVerified: true, automaticAdvanceVerified: width === 390 });
    await context.close();
  }
  await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally { await browser.close(); }
