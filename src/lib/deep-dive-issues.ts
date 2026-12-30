import { getCollection, type CollectionEntry } from 'astro:content';
import { getDeepDives, type DeepDive } from './deep-dive';

// 雑誌「DEEG」の号。src/content/deep-dive-issues/<id>.json（形は content.config.ts の deep-dive-issues）
export type IssueEntry = CollectionEntry<'deep-dive-issues'>;

// 号と、その号に入る記事（articles の順。表紙の記事は cover、残りは others）
export interface Issue {
  entry: IssueEntry;
  id: string;
  title: string;
  cover: IssueEntry['data']['cover'] & { entry: DeepDive };
  articles: DeepDive[];
  others: DeepDive[];
}

const MONTH_ID = /^\d{4}-(0[1-9]|1[0-2])$/;

function fail(message: string): never {
  throw new Error(`deep-dive-issues: ${message}`);
}

// 号を棚の順（月の号を新しい順、そのあとカテゴリの号を id 順）で返す。
// id と記事の slug の衝突、無い記事の参照、どの号にも入っていない記事があればビルドを止める
export async function getIssues(): Promise<Issue[]> {
  const deepDives = await getDeepDives();
  const bySlug = new Map(deepDives.map((entry) => [entry.id, entry]));
  const entries = await getCollection('deep-dive-issues');
  const listed = new Set<string>();

  const issues = entries.map((entry): Issue => {
    const { id, data } = entry;
    if (bySlug.has(id)) fail(`号の id「${id}」が記事の slug とぶつかっている。どちらも /news/deep-dive/${id}/ になる`);
    if (data.kind === 'month' && !MONTH_ID.test(id)) fail(`月の号「${id}」の id は 2026-12 の形にする`);
    if (data.kind === 'category' && MONTH_ID.test(id)) fail(`カテゴリの号「${id}」の id が月の号の形になっている`);
    if (new Set(data.articles).size !== data.articles.length) fail(`「${id}」の articles に同じ記事が2回ある`);
    if (!data.articles.includes(data.cover.article)) fail(`「${id}」の表紙の記事「${data.cover.article}」が articles に無い`);
    const articles = data.articles.map((slug) => {
      const article = bySlug.get(slug);
      if (!article) fail(`「${id}」の articles にある「${slug}」という記事が無い`);
      listed.add(slug);
      return article;
    });
    const coverEntry = bySlug.get(data.cover.article)!;
    return {
      entry,
      id,
      title: data.title,
      cover: { ...data.cover, entry: coverEntry },
      articles,
      others: articles.filter((article) => article !== coverEntry),
    };
  });

  const orphans = deepDives.filter((entry) => !listed.has(entry.id)).map((entry) => entry.id);
  if (orphans.length) fail(`どの号にも入っていない記事がある: ${orphans.join(', ')}`);

  const months = issues.filter((issue) => issue.entry.data.kind === 'month').sort((a, b) => b.id.localeCompare(a.id));
  const categories = issues.filter((issue) => issue.entry.data.kind === 'category').sort((a, b) => a.id.localeCompare(b.id));
  return [...months, ...categories];
}

// 記事が入っている号（棚の順）
export async function getIssuesOf(entry: DeepDive): Promise<Issue[]> {
  return (await getIssues()).filter((issue) => issue.articles.some((article) => article.id === entry.id));
}

export function issueHref(issue: Issue, hash?: 'contents') {
  return `/news/deep-dive/${issue.id}/${hash ? `#${hash}` : ''}`;
}

// 月の号は「2026.12」、カテゴリの号は分野の名前。表紙と棚の号数の欄に出す
export function issueNumber(issue: Issue): string {
  const { data } = issue.entry;
  return data.kind === 'month' ? issue.id.replace('-', '.') : data.category;
}
