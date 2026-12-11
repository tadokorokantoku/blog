// 深掘り記事ページを PC/スマホ × ライト/ダーク（ヘッダーのテーマボタンで切り替える。PC ライトは reduced-motion も）で撮り、
// 切り替えたときに本文の色が変わるか（図が追従するか）も調べ、
// 外部リクエスト・script・横スクロール・figure/figcaption の数・動いているアニメーションの数を JSON で出す。
// 動く図は 1.8 秒あけて2コマ撮る。
// 使い方: node shots.cjs <slug> <出力フォルダ> [ベース URL]
// playwright はリポジトリの依存に無い。PLAYWRIGHT にパスを渡すか、npx でキャッシュに入れておく
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');
const [slug, OUT, BASE = 'http://127.0.0.1:4410'] = process.argv.slice(2);
if (!slug || !OUT) throw new Error('usage: node shots.cjs <slug> <out-dir> [base-url]');
require('node:fs').mkdirSync(OUT, { recursive: true });
const TAG = slug;
const PATH = `/news/deep-dive/${slug}/`;
(async () => {
  const browser = await chromium.launch();
  const report = [];
  for (const device of ['pc', 'sp']) {
    for (const scheme of ['light', 'dark']) {
      for (const motion of scheme === 'light' && device === 'pc' ? ['no-preference', 'reduce'] : ['no-preference']) {
        const context = await browser.newContext(
          device === 'pc'
            ? { viewport: { width: 1280, height: 900 }, colorScheme: scheme, reducedMotion: motion }
            : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, reducedMotion: motion },
        );
        const page = await context.newPage();
        const errors = [];
        const external = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        page.on('request', (r) => { const u = new URL(r.url()); if (![new URL(BASE).hostname, 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(u.hostname)) external.push(r.url()); });
        const res = await page.goto(BASE + PATH, { waitUntil: 'networkidle' });
        // OS の設定とは逆から始め、テーマボタンで目的の色に切り替える（ボタンへの追従を確かめる）
        const colorOf = () => page.evaluate(() => getComputedStyle(document.querySelector('.dd-article figure') ?? document.body).color);
        const before = await colorOf();
        if ((await page.evaluate(() => document.documentElement.dataset.theme)) === scheme) {
          await page.locator('.theme-toggle').click();
        }
        const flipped = await colorOf();
        await page.locator('.theme-toggle').click();
        const theme = await page.evaluate(() => document.documentElement.dataset.theme);
        const followsToggle = flipped !== (await colorOf()) || before !== flipped;
        const info = await page.evaluate(() => {
          const root = document.querySelector('.dd-article');
          const anims = document.getAnimations().filter((a) => root.contains(a.effect?.target ?? null));
          const wide = [...root.querySelectorAll('*')].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.right > document.documentElement.clientWidth + 1 && !el.closest('pre');
          }).map((el) => el.tagName + '.' + el.className).slice(0, 5);
          return {
            h2: [...root.querySelectorAll('h2')].map((h) => h.textContent.trim()),
            figures: root.querySelectorAll('figure').length,
            figcaptions: root.querySelectorAll('figcaption').length,
            scripts: root.querySelectorAll('script').length,
            runningAnimations: anims.filter((a) => a.playState === 'running').length,
            animations: anims.length,
            pageScrollX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            wide,
            textLength: root.innerText.replace(/\s/g, '').length,
          };
        });
        const name = `${TAG}-article-${device}-${scheme}${motion === 'reduce' ? '-reduce' : ''}`;
        await page.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true });
        // 動く図を2コマ撮る（最初の figure の中で animation を持つもの）
        const figs = await page.$$('.dd-article figure');
        let shot = 0;
        for (const fig of figs) {
          const has = await fig.evaluate((f) => document.getAnimations().some((a) => f.contains(a.effect?.target ?? null)));
          if (!has && motion !== 'reduce') continue;
          await fig.scrollIntoViewIfNeeded();
          await fig.screenshot({ path: `${OUT}/${name}-fig${shot}-a.png` });
          await page.waitForTimeout(1800);
          await fig.screenshot({ path: `${OUT}/${name}-fig${shot}-b.png` });
          shot += 1;
          if (shot >= 2) break;
        }
        report.push({ name, status: res.status(), theme, followsToggle, errors, external, ...info });
        await context.close();
      }
    }
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 1));
})();
