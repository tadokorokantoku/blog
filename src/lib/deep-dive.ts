import { getCollection, type CollectionEntry } from 'astro:content';
import { MEDIA_ORIGIN, NEWS_CATEGORIES } from '../consts';

export type DeepDive = CollectionEntry<'deep-dive'>;
export type Verification = DeepDive['data']['verification'];

export const VERIFICATION_LABELS = {
  tried: '動かして確かめた',
  partial: '一部だけ動かした',
  'sources-only': '資料だけで確かめた',
} as const satisfies Record<Verification, string>;

// 本文の HTML。meta.json と同じフォルダの article.html を文字列のままビルドに埋め込む
const ARTICLES = import.meta.glob<string>('../content/deep-dive/*/article.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export function articleHtml(entry: DeepDive): string {
  const html = ARTICLES[`../content/deep-dive/${entry.id}/article.html`];
  if (html === undefined) throw new Error(`deep-dive/${entry.id}/article.html が無い`);
  return html;
}

// 目次。本文の h2 / h3 に id を振り（agy が付けた id はそのまま使う）、見出しの並びを返す
export interface TocItem {
  id: string;
  level: 2 | 3;
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

export function withToc(html: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const out = html.replace(/<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g, (_, level: string, attrs = '', inner: string) => {
    const id = /\sid="([^"]+)"/.exec(attrs)?.[1] ?? `dd-sec-${toc.length + 1}`;
    const text = inner
      .replace(/<[^>]+>/g, '')
      .replace(/&(amp|lt|gt|quot|#39);/g, (_m: string, e: string) => ENTITIES[e])
      .replace(/\s+/g, ' ')
      .trim();
    toc.push({ id, level: Number(level) as 2 | 3, text });
    return `<h${level}${attrs.includes(' id=') ? attrs : `${attrs} id="${id}"`}>${inner}</h${level}>`;
  });
  return { html: out, toc };
}

// 読み上げ。scripts/deep-dive-audio が作る <slug>/narration.json（音声の R2 のキー、文ごとの開始・終了の秒）。
// segments の並びと text は、ページで src/scripts/narration/segments.ts が本文から切り出した文と一致する
export interface Narration {
  audio: string;
  duration: number;
  voice: { engine: string; speaker: string; style: string; styleId: number; speedScale: number };
  segments: { text: string; start: number; end: number }[];
}

const NARRATIONS = import.meta.glob<Narration>('../content/deep-dive/*/narration.json', {
  import: 'default',
  eager: true,
});

// 音声は本番では R2（media.inok.dev）、dev では scripts/deep-dive-audio/out を /media-local/ で配る（src/integrations/dev-media-local.ts）
export function narrationOf(entry: DeepDive): (Narration & { src: string }) | undefined {
  const narration = NARRATIONS[`../content/deep-dive/${entry.id}/narration.json`];
  if (!narration) return undefined;
  const base = import.meta.env.DEV ? '/media-local' : MEDIA_ORIGIN;
  return { ...narration, src: `${base}/${narration.audio}` };
}

// 新しい順
export async function getDeepDives(): Promise<DeepDive[]> {
  return (await getCollection('deep-dive')).sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf());
}

// ニュースの項目（url）を深掘りした記事。同じ項目から別の語を深掘りすることもあるので配列
export async function getDeepDivesFor(url: string): Promise<DeepDive[]> {
  return (await getDeepDives()).filter(({ data }) => data.source.url === url);
}

export function deepDiveHref(entry: DeepDive) {
  return `/news/deep-dive/${entry.id}/`;
}

// 元のニュースが載っているページ。snapshot のカテゴリはその日のページ、ほかは最新の一覧（古い項目は押し出されている）
export function sourcePage({ category, date }: DeepDive['data']['source']) {
  const info = NEWS_CATEGORIES[category];
  return { label: info.label, href: 'snapshot' in info ? `/news/${category}/${date}/` : `/news/${category}/` };
}
