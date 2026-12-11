// /news の「調査依頼」。ふだんは Worker の受け口（src/server/deep-dive-request.ts）に送り、Orca の webhook に届ける。
// 送れなかったときの予備に、依頼文を入れた GitHub の issue 作成画面の URL も作る（Orca の automation が deep-dive ラベルで拾う）
import { DEEP_DIVE_LABEL, DEEP_DIVE_REPO, DEEP_DIVE_REQUEST_PATH } from '../consts';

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

// sent: 届いた。login: Cloudflare Access のログインが切れている（Access のログイン画面へのリダイレクトか 401/403）。
// failed: それ以外（送り先が未設定の 503、webhook の失敗、ネットワーク）。GitHub の予備を出す
export type SendResult = 'sent' | 'login' | 'failed';

export async function sendDeepDiveRequest(input: DeepDiveRequest): Promise<SendResult> {
  try {
    const response = await fetch(DEEP_DIVE_REQUEST_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      credentials: 'same-origin',
      // Access は別ドメインのログイン画面へ飛ばす。追いかけずに opaqueredirect として受け取る
      redirect: 'manual',
    });
    if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403) return 'login';
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}
