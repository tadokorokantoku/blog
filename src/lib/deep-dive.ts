import { getCollection, type CollectionEntry } from 'astro:content';
import { NEWS_CATEGORIES } from '../consts';

export type DeepDive = CollectionEntry<'deep-dive'>;
export type Verification = DeepDive['data']['verification'];

export const VERIFICATION_LABELS = {
  tried: '動かして確かめた',
  partial: '一部だけ動かした',
  'sources-only': '資料だけで確かめた',
} as const satisfies Record<Verification, string>;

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
