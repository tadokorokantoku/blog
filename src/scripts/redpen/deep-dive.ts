// 吹き出しの「深掘りして記事にする」。選んだ語と前後の文を入れた GitHub の issue 作成画面の URL を作る。
// サーバーもトークンも使わない。オーナーが「作成」を押した時点で依頼になり、Orca の automation が deep-dive ラベルで拾う
import { DEEP_DIVE_LABEL, DEEP_DIVE_REPO, NEWS_CATEGORIES, type NewsCategory } from '../../consts';

// 前後の文として切り出す長さの上限（片側）。URL が長くなりすぎないように
const AROUND = 160;
// 文の切れ目。日本語の句点と、英語の文末・改行
const SENTENCE_END = /[。！？!?\n]|\.\s/g;
// 選んだ文字を含むひとまとまりの文章。記事の root そのものだと見出しやメタ行まで1本につながってしまう
const BLOCK = 'p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, dd, figcaption';

// 選んだ範囲を含む文。前は直前の文の切れ目から、後ろは次の文の切れ目まで
function sentenceAround(root: HTMLElement, range: Range) {
  const start = range.startContainer;
  const el = start instanceof Element ? start : start.parentElement;
  const block = el?.closest<HTMLElement>(BLOCK);
  const container = block && root.contains(block) ? block : root;
  const before = document.createRange();
  before.selectNodeContents(container);
  before.setEnd(range.startContainer, range.startOffset);
  const head = before.toString();
  const text = container.textContent ?? '';
  const quote = range.toString();
  const end = head.length + quote.length;

  const lead = head.slice(-AROUND);
  let cut = 0;
  for (const match of lead.matchAll(SENTENCE_END)) cut = match.index + match[0].length;
  const from = head.length - lead.length + cut;
  const rest = text.slice(end, end + AROUND);
  const stop = rest.search(SENTENCE_END);
  const to = stop === -1 ? end + rest.length : end + stop + 1;
  return text.slice(from, to).replace(/\s+/g, ' ').trim();
}

function canonicalUrl() {
  // ローカルの dev サーバーで開いていても、依頼には本番の URL を書く（Base.astro が site から作る）
  return document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? location.href;
}

// ニュースの項目（data-deep-dive-category を持つ root）の中を選んだときだけ URL を返す
export function deepDiveIssueUrl(root: HTMLElement, range: Range): string | undefined {
  const category = root.dataset.deepDiveCategory as NewsCategory | undefined;
  const day = root.dataset.deepDiveDay;
  const term = range.toString().replace(/\s+/g, ' ').trim();
  if (!category || !(category in NEWS_CATEGORIES) || !day || !term) return undefined;

  const request = {
    term,
    sentence: sentenceAround(root, range),
    category,
    date: day,
    newsTitle: root.dataset.redpenTitle ?? '',
    newsUrl: root.dataset.redpenUrl ?? '',
    page: canonicalUrl(),
  };
  const body = [
    '## 深掘りしてほしい語',
    '',
    request.term,
    '',
    '## 前後の文',
    '',
    `> ${request.sentence}`,
    '',
    '## 元のニュース',
    '',
    `- 見出し: ${request.newsTitle}`,
    `- 記事: ${request.newsUrl}`,
    `- カテゴリ: ${NEWS_CATEGORIES[category].label}（\`${category}\`）`,
    `- 日付: ${request.date}`,
    `- ニュースのページ: ${request.page}`,
    '',
    // automation はこの1行を読む。人が読む部分を書き換えても依頼の中身はずれない
    // 語に --> が入っていてもコメントが途中で閉じないよう、> だけ JSON のエスケープにする
    `<!-- deep-dive: ${JSON.stringify(request).replaceAll('>', '\\u003e')} -->`,
  ].join('\n');

  const url = new URL(`https://github.com/${DEEP_DIVE_REPO}/issues/new`);
  url.searchParams.set('title', `深掘り: ${term.length > 60 ? `${term.slice(0, 60)}…` : term}`);
  url.searchParams.set('body', body);
  url.searchParams.set('labels', DEEP_DIVE_LABEL);
  return url.href;
}
