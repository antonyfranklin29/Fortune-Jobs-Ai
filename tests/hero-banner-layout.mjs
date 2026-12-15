// Hosted, secret-free UI check. Serve only built files and synthetic API responses.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve('react/dist'), output = resolve(process.env.QA_OUTPUT || '../hero-banner-qa');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
const artwork = JSON.parse(await readFile('react/src/seeker/banner-art/retina-manifest.json','utf8'));
const cases=[{width:320,dpr:3},{width:390,dpr:3},{width:1440,dpr:3},{width:390,dpr:2},{width:390,dpr:1}];
try {
  for (const {width,dpr} of cases) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor:dpr, serviceWorkers: 'block', reducedMotion: 'no-preference' });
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
    if (width === 390 && dpr === 3) await page.getByRole('group', { name: '2 of 10: Free ATS score', exact: true }).waitFor({ timeout: 4500 });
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
      // Read actual candidate pixel dimensions: img.naturalWidth is density-corrected
      // with srcset and cannot prove that a 3x screen received enough physical pixels.
      const resolution=await slide.locator('img').evaluate(async image=>{
        const decoded=new Image(); decoded.src=image.currentSrc; await decoded.decode();
        return {src:image.currentSrc,pixels:decoded.naturalWidth,cssWidth:image.getBoundingClientRect().width};
      });
      assert(resolution.pixels >= resolution.cssWidth*dpr - 1, `Banner ${i}: insufficient native pixels for ${dpr}x`);
      const delivered=await readFile(resolve(root,'.'+new URL(resolution.src).pathname));
      const fingerprint=createHash('sha256').update(delivered).digest('hex');
      const candidate=artwork.slides[i].variants.find(v=>v.sha256===fingerprint);
      assert(candidate, `Banner ${i}: not one of the reviewed production files`);
      assert.equal(candidate.width,resolution.pixels);
      assert(candidate.bytes <= (candidate.width<=640?60000:candidate.width<=1280?150000:275000), `Banner ${i}: file budget exceeded`);
      await page.locator('.home-banner-intro').screenshot({ path: join(output, `${width}-${dpr}x-banner-${i + 1}.png`), animations: 'disabled' });
    }
    if (width < 700) {
      const saved = page.locator('nav.mobile-tabs').getByRole('link', { name: 'Saved', exact: true });
      assert(await saved.evaluate(element => { const r = element.getBoundingClientRect(); return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), 'Mobile Saved tab is covered');
    }
    assert.deepEqual(errors, []); assert.deepEqual(writes, []);
    results.push({ width, dpr, slides:10, passed:true, nativeDensityVerified:true, reviewedAssetHashesVerified:true, automaticAdvanceVerified:width===390&&dpr===3 });
    await context.close();
  }
  await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally { await browser.close(); }

