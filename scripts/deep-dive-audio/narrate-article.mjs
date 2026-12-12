// pnpm deep-dive-audio <slug> [--dry]
// 深掘り記事を週まとめ動画と同じ声（AivisSpeech の morioki / ノーマル、速度 0.92）で読み上げた音声と、
// 文ごとの開始・終了時刻（src/content/deep-dive/<slug>/narration.json）を作る。
// 文の切り方はページと同じ src/scripts/narration/segments.ts をヘッドレス Chrome で記事に当てて決める。
// 1文ずつ合成して無音をはさんでつなぐので、時刻は推定ではなく合成した長さそのもの。
// 音声は scripts/deep-dive-audio/out/deep-dive/<slug>/narration-<hash>.m4a に出る（R2 の blog-media に同じキーで上げる）。
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SPEED, STYLE_ID, startEngine, synthesize } from '../weekly-video/narrate.mjs';
import { concatWavs } from './wav.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const HERE = import.meta.dirname;
const PAUSE = { sentence: 0.25, block: 0.5, heading: 0.7 };

const slug = process.argv[2];
const dir = path.join(ROOT, 'src/content/deep-dive', slug ?? '');
if (!slug || !fs.existsSync(path.join(dir, 'meta.json'))) {
  console.error('usage: pnpm deep-dive-audio <slug>   (src/content/deep-dive/<slug>/meta.json があること)');
  process.exit(2);
}
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const article = fs.readFileSync(path.join(dir, 'article.html'), 'utf8');

// ページの [slug].astro と同じクラス名の骨組みに本文を入れ、segments.ts で文に切る
async function segmentsOf() {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<h1 class="deep-dive-title">${escape(meta.title)}</h1>
<section class="deep-dive-summary"><h2>3行まとめ</h2><ol>${meta.summary.map((l) => `<li>${escape(l)}</li>`).join('')}</ol></section>
<div class="dd-article">${article}</div>`;
  const code = stripTypeScriptTypes(fs.readFileSync(path.join(ROOT, 'src/scripts/narration/segments.ts'), 'utf8'));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    return await page.evaluate(async (src) => {
      const m = await import(`data:text/javascript,${encodeURIComponent(src)}`);
      return m.narrationSegments(m.narrationRoots(document)).map(({ text, spoken, pause }) => ({ text, spoken, pause }));
    }, code);
  } finally {
    await browser.close();
  }
}

// 読み間違える語の言い換え（字幕の readings と同じ考え）。共通と記事ごと
function readingsFor() {
  const load = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});
  const all = { ...load(path.join(HERE, 'readings/common.json')), ...load(path.join(HERE, `readings/${slug}.json`)) };
  // 長い語から当てる（短い語が長い語の一部を先に書き換えないように）
  return Object.entries(all).sort(([a], [b]) => b.length - a.length);
}

const segments = await segmentsOf();
const readings = readingsFor();
const speak = (text) => readings.reduce((t, [from, to]) => t.split(from).join(to), text);
console.log(`${slug}: ${segments.length} 文`);
// --dry: 合成せず、読ませる文字を並べるだけ（言い換えを決めるときに見る）
if (process.argv.includes('--dry')) {
  for (const s of segments) console.log(`[${s.pause}] ${speak(s.spoken)}`);
  process.exit(0);
}

// 合成した文はキャッシュする（言い換えや本文を少し直して作り直すとき、変わった文だけ合成し直す）
const cacheDir = path.join(ROOT, '.cache/deep-dive-audio', slug);
fs.mkdirSync(cacheDir, { recursive: true });
const engine = await startEngine();
const wavs = [];
try {
  for (const [i, s] of segments.entries()) {
    const text = speak(s.spoken);
    const key = crypto.createHash('sha1').update(`${STYLE_ID}:${SPEED}:${text}`).digest('hex').slice(0, 16);
    const wav = path.join(cacheDir, `${key}.wav`);
    if (!fs.existsSync(wav)) await synthesize(text, wav);
    wavs.push(wav);
    if ((i + 1) % 10 === 0 || i === segments.length - 1) console.log(`  ${i + 1}/${segments.length}`);
  }
} finally {
  engine?.kill();
}

const { buffer, times } = concatWavs(wavs, segments.map((s) => PAUSE[s.pause]));
const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 10);
const key = `deep-dive/${slug}/narration-${hash}.m4a`;
const outFile = path.join(HERE, 'out', key);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
const tmpWav = path.join(cacheDir, 'full.wav');
fs.writeFileSync(tmpWav, buffer);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmpWav, '-ac', '1', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', outFile]);
fs.unlinkSync(tmpWav);

const round = (n) => Math.round(n * 1000) / 1000;
const narration = {
  audio: key,
  duration: round(times.at(-1).end),
  voice: { engine: 'AivisSpeech Engine', speaker: 'morioki', style: 'ノーマル', styleId: STYLE_ID, speedScale: SPEED },
  segments: segments.map((s, i) => ({ text: s.text, start: round(times[i].start), end: round(times[i].end) })),
};
fs.writeFileSync(path.join(dir, 'narration.json'), `${JSON.stringify(narration, null, 2)}\n`);
console.log(`音声: ${path.relative(ROOT, outFile)}（${narration.duration.toFixed(1)} 秒）`);
console.log(`時刻: ${path.relative(ROOT, path.join(dir, 'narration.json'))}`);
console.log(`本番に上げる: pnpm exec wrangler r2 object put "blog-media/${key}" --file "${path.relative(ROOT, outFile)}" --content-type audio/mp4 --cache-control "public, max-age=31536000, immutable" --remote`);
