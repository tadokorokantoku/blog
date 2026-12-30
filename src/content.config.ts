import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { NEWS_CATEGORY_IDS, NEWS_TAG_IDS } from './consts';

// 長文記事。URL は /posts/<slug>/
const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '*/index.md' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      description: z.string(),
      tags: z.array(z.string()).default([]),
      updated: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      cover: image().optional(),
    }),
});

// 短いポスト。URL は /notes/<slug>/
// title は任意（無いときは日付を見出しに使う）。date は時刻まで持つので同日に何本でも書ける
const notes = defineCollection({
  loader: glob({ base: './src/content/notes', pattern: '*/index.md' }),
  schema: z.object({
    date: z.coerce.date(),
    // Sveltia はタイトル欄を空のまま保存すると '' を書くので、無しと同じ扱いに寄せる
    title: z.string().optional().transform((v) => (v?.trim() ? v : undefined)),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

// AI が収集したニュース。1ファイルが <category>/<YYYY-MM-DD>.json で1日分の束
const news = defineCollection({
  loader: glob({ base: './src/content/news', pattern: '**/*.json' }),
  schema: z.object({
    category: z.enum(NEWS_CATEGORY_IDS),
    collectedAt: z.coerce.date(),
    items: z
      .array(
        z.object({
          title: z.string(),
          url: z.url(),
          source: z.string(),
          // カテゴリの中の分類（coding-agent なら claude-code や codex、ade なら orca）。src/consts.ts の NEWS_TAGS のどれか
          tag: z.enum(NEWS_TAG_IDS).optional(),
          summary: z.string().optional(),
          // 特筆すべき内容を Markdown で。これがある記事だけ一覧でモーダルが開く。
          // Sveltia は空欄のまま保存すると '' を書くので、無しと同じ扱いに寄せる
          detail: z
            .string()
            .optional()
            .transform((v) => (v?.trim() ? v : undefined)),
          image: z.url().optional(),
          publishedAt: z.coerce.date().optional(),
          // rank は githubtrend と hackernews、stars は githubtrend だけが使う。
          // Sveltia は数値欄を空のまま保存すると null を書くので、無しと同じ扱いに寄せる
          rank: z
            .number()
            .int()
            .positive()
            .nullish()
            .transform((v) => v ?? undefined),
          stars: z
            .number()
            .int()
            .nonnegative()
            .nullish()
            .transform((v) => v ?? undefined),
          // skills だけが使う。その日のコミットで増えた・消えた skill の名前（ディレクトリ名）。
          // どちらかがあると、カードとモーダルに破壊的変更として出る
          skillsAdded: z.array(z.string()).optional(),
          skillsRemoved: z.array(z.string()).optional(),
          // ここから下は hackernews だけが使う。title は日本語訳、originalTitle が HN に出ている英語の見出し
          originalTitle: z.string().optional(),
          points: z
            .number()
            .int()
            .nonnegative()
            .nullish()
            .transform((v) => v ?? undefined),
          comments: z
            .number()
            .int()
            .nonnegative()
            .nullish()
            .transform((v) => v ?? undefined),
          // HN のコメントページ（https://news.ycombinator.com/item?id=<id>）。Ask HN などリンク先が無い投稿は url もこれになる
          commentsUrl: z.url().optional(),
        }),
      )
      .default([]),
  }),
});

// 週のまとめの文章。1ファイルが <YYYY-Www>.json（ISO 週、月曜始まり、日本時間）で1週ぶん。
// 件数や時系列は news から自動で出すので、ここには人（か AI）が読んで書く部分だけを入れる。
// ファイルが無い週は自動集計だけが出る。書き方は README の「週のまとめ」
const newsWeekly = defineCollection({
  loader: glob({ base: './src/content/news-weekly', pattern: '*.json' }),
  schema: z.object({
    // ファイル名と揃える。2026-W47 の形
    week: z.string().regex(/^\d{4}-W\d{2}$/),
    // 今週の要点。1行1文で3〜5行
    highlights: z.array(z.string()).min(1).max(5),
    // 注目トピックの短い解説。body は Markdown、links はその根拠になった記事の URL
    topics: z
      .array(
        z.object({
          title: z.string(),
          body: z.string(),
          links: z.array(z.url()).default([]),
        }),
      )
      .default([]),
  }),
});

// /news の「深掘り」。読者が気になった語を issue で頼み、調べて・試して書いた記事。URL は /news/deep-dive/<slug>/。
// 1本が <slug>/meta.json（ここで定義するメタデータ）と <slug>/article.html（図解中心の本文。src/lib/deep-dive.ts が読む）の2ファイル。
// 3行まとめはページの頭に meta から出す。出典は本文の最後にリンクで書き、sources にも同じものを持つ
const deepDive = defineCollection({
  loader: glob({
    base: './src/content/deep-dive',
    pattern: '*/meta.json',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: z.object({
    title: z.string(),
    // 深掘りした語。元のニュースの項目からのリンクにこの語を出す
    term: z.string(),
    summary: z.array(z.string()).length(3),
    publishedAt: z.coerce.date(),
    // 元のニュース。url は項目の url（ニュースの項目には id が無いので、これで突き合わせる）。date は日本時間の日
    source: z.object({
      category: z.enum(NEWS_CATEGORY_IDS),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      url: z.url(),
    }),
    // 依頼の issue 番号。手で書いた記事には無い
    issue: z.number().int().positive().optional(),
    // tried は実際に動かして確かめた、partial は一部だけ、sources-only は資料を読んだだけ
    verification: z.enum(['tried', 'partial', 'sources-only']),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
    // 雑誌の特集として組んだ記事だけが true。記事ページは article.html を扉からクレジットまでそのまま特集として組む。
    // 表紙に出す見出しや絵は記事ではなく号（deep-dive-issues）の cover が持つ
    feature: z.boolean().default(false),
  }),
});

// 深掘りの雑誌「DEEG」の号。1ファイルが <id>.json で1冊。URL は /news/deep-dive/<id>/（記事と同じ階層なので id は記事の slug とぶつけない。
// ぶつかったら src/lib/deep-dive-issues.ts がビルドを止める）。
// 月の号は id を 2026-12 の形にする。カテゴリの号は id を英小文字とハイフンにして category に分野の名前を書く。
// 記事はいくつの号に入ってもよいが、どれか1冊には必ず入れる
const issueCover = z.object({
  // 表紙を飾る記事の slug。articles にも入れる
  article: z.string(),
  kicker: z.string(),
  // <br> で改行してよい（set:html で出す）
  headline: z.string(),
  deck: z.string(),
  image: z.object({ src: z.string(), alt: z.string(), credit: z.string() }),
  // 目次に出す絵（表紙と違う一枚）
  thumb: z.object({ src: z.string(), alt: z.string() }),
});
const issueBase = {
  // 表紙と棚に出す号の名前。「2026年12月号」「言語の号」
  title: z.string(),
  cover: issueCover,
  // 目次の順に並べる slug
  articles: z.array(z.string()).min(1),
};
const deepDiveIssues = defineCollection({
  loader: glob({ base: './src/content/deep-dive-issues', pattern: '*.json' }),
  schema: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('month'), ...issueBase }),
    z.object({ kind: z.literal('category'), category: z.string(), ...issueBase }),
  ]),
});

export const collections = { posts, notes, news, newsWeekly, 'deep-dive': deepDive, 'deep-dive-issues': deepDiveIssues };
