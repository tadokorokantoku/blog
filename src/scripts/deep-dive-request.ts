// /news の「調べてほしいことを依頼」。書いた依頼文を入れた GitHub の issue 作成画面の URL を作る。
// サーバーもトークンも使わない。オーナーが「作成」を押した時点で依頼になり、Orca の automation が deep-dive ラベルで拾う
import { DEEP_DIVE_LABEL, DEEP_DIVE_REPO } from '../consts';

export interface DeepDiveRequest {
  // 読者が書いた依頼文
  request: string;
  // 依頼したときに開いていたタブ。ニュースのカテゴリ id か weekly / deep-dive
  tab: string;
  tabLabel: string;
  // 開いていたページの本番の URL
  page: string;
}

const TITLE_MAX = 50;

export function deepDiveIssueUrl(input: DeepDiveRequest): string {
  const request = input.request.trim();
  const firstLine = request.split('\n')[0].trim();
  const title = firstLine.length > TITLE_MAX ? `${firstLine.slice(0, TITLE_MAX)}…` : firstLine;
  const body = [
    '## 調べてほしいこと',
    '',
    request,
    '',
    '## どこから',
    '',
    `- タブ: ${input.tabLabel}（\`${input.tab}\`）`,
    `- ページ: ${input.page}`,
    '',
    // automation はこの1行を読む。人が読む部分を書き換えても依頼の中身はずれない。
    // 依頼文に --> が入っていてもコメントが途中で閉じないよう、> だけ JSON のエスケープにする
    `<!-- deep-dive: ${JSON.stringify({ ...input, request }).replaceAll('>', '\\u003e')} -->`,
  ].join('\n');

  const url = new URL(`https://github.com/${DEEP_DIVE_REPO}/issues/new`);
  url.searchParams.set('title', `深掘り: ${title}`);
  url.searchParams.set('body', body);
  url.searchParams.set('labels', DEEP_DIVE_LABEL);
  return url.href;
}
