// 「調査依頼」の受け口（POST /api/deep-dive-request）。本番は Worker（src/worker.ts）、ローカルは astro dev の口
// （src/integrations/dev-deep-dive-request.ts）がこの関数を呼ぶ。
// 依頼を確かめて Orca の webhook（automation「調査依頼ボタンから受け取る」）に渡すだけで、何も保存しない
import type { DeepDiveRequest } from '../scripts/deep-dive-request';

export interface DeepDiveRequestEnv {
  // Orca の webhook の URL。鍵を含むので、コードにもログにも出さない
  webhookUrl: string | undefined;
  // Cloudflare Access を通ってきたかを確かめるか。外すのは astro dev だけ
  requireAccess: boolean;
}

const REQUEST_MAX = 2000;
const FIELD_MAX = { tab: 100, tabLabel: 100, page: 500 } as const;
// 依頼文 2000 字が全部エスケープされても収まる大きさ
const BODY_MAX = 32 * 1024;
const WEBHOOK_TIMEOUT_MS = 10_000;

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

// Access はアプリの前で本人確認し、通したリクエストにこのどちらかを付ける。Access を設定し忘れても素通りさせない
function passedAccess(request: Request): boolean {
  return request.headers.has('cf-access-authenticated-user-email') || request.headers.has('cf-access-jwt-assertion');
}

// ログインが切れたとき、ダイアログはこの URL を新しいタブで開かせる。Access のログインを終えて戻ってくると GET でここに来る
const LOGGED_IN_PAGE = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>ログインできた</title>
<style>:root{color-scheme:light dark}body{font-family:system-ui,'Hiragino Sans',sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;line-height:1.8}</style>
</head><body><h1>ログインできた</h1><p>このタブを閉じて、元のページの「調査依頼」でもう一度「送信」を押して。</p></body></html>`;

export function parseDeepDiveRequest(value: unknown): DeepDiveRequest | string {
  if (typeof value !== 'object' || value === null) return 'JSON のオブジェクトで送って';
  const input = value as Record<string, unknown>;
  const request = typeof input.request === 'string' ? input.request.trim() : '';
  if (request.length === 0) return 'request が空';
  if (request.length > REQUEST_MAX) return `request は ${REQUEST_MAX} 字まで`;
  const fields = {} as Omit<DeepDiveRequest, 'request'>;
  for (const key of Object.keys(FIELD_MAX) as (keyof typeof FIELD_MAX)[]) {
    const field = input[key];
    if (typeof field !== 'string' || field.length > FIELD_MAX[key]) return `${key} は ${FIELD_MAX[key]} 字までの文字列`;
    fields[key] = field;
  }
  return { request, ...fields };
}

export async function handleDeepDiveRequest(request: Request, env: DeepDiveRequestEnv): Promise<Response> {
  if (env.requireAccess && !passedAccess(request)) return json(403, { error: 'Cloudflare Access を通っていない' });
  if (request.method === 'GET') {
    return new Response(LOGGED_IN_PAGE, {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  if (request.method !== 'POST') return json(405, { error: 'POST だけ受ける' });
  if (!env.webhookUrl) return json(503, { error: '送り先がまだ設定されていない' });

  const raw = await request.text();
  if (raw.length > BODY_MAX) return json(413, { error: '大きすぎる' });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'JSON として読めない' });
  }
  const parsed = parseDeepDiveRequest(body);
  if (typeof parsed === 'string') return json(400, { error: parsed });

  try {
    const response = await fetch(env.webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'deep-dive-request', ...parsed }),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`deep-dive-request: webhook が ${response.status} を返した`);
      return json(502, { error: '依頼を渡せなかった' });
    }
  } catch (error) {
    console.error(`deep-dive-request: webhook に届かなかった (${error instanceof Error ? error.name : 'unknown'})`);
    return json(502, { error: '依頼を渡せなかった' });
  }
  return json(200, { ok: true });
}
