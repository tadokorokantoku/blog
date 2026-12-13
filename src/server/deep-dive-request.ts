// 「調査依頼」の受け口。本番は Worker（src/worker.ts）、ローカルは astro dev の口（src/integrations/dev-deep-dive-request.ts）が呼ぶ。
// POST /api/deep-dive-request で依頼を確かめ、Orca の webhook（automation「深掘り依頼を受け取る（拡張から）」）に渡す。
// X-Deep-Dive-Key の合言葉が secret の DEEP_DIVE_PASSPHRASE と同じときだけ通す（違えば 403。ブラウザはそれを見て保存した合言葉を消す）。何も保存しない
import { DEEP_DIVE_KEY_HEADER } from '../consts';

// Orca の webhook が読む形
export interface DeepDivePayload {
  kind: 'deep-dive-request';
  request: string;
  memo: string;
  page: string;
  title: string;
}

export interface DeepDiveRequestEnv {
  // 合言葉。未設定なら全部 403
  passphrase: string | undefined;
  // 依頼を渡す先。本番は webhook への POST、dev はログに出すだけ。渡せたら true
  deliver: (payload: DeepDivePayload) => Promise<boolean>;
}

const REQUEST_MAX = 2000;
const FIELD_MAX = { page: 500, title: 200 } as const;
// 依頼文 2000 字が全部エスケープされても収まる大きさ
const BODY_MAX = 32 * 1024;

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

// 長さの違いも漏らさないよう、どちらも SHA-256 にしてから全バイトを比べる（途中で抜けない）
export async function sameKey(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function parseDeepDiveRequest(value: unknown): DeepDivePayload | string {
  if (typeof value !== 'object' || value === null) return 'JSON のオブジェクトで送って';
  const input = value as Record<string, unknown>;
  const request = typeof input.request === 'string' ? input.request.trim() : '';
  if (request.length === 0) return 'request が空';
  if (request.length > REQUEST_MAX) return `request は ${REQUEST_MAX} 字まで`;
  const fields = { page: '', title: '' };
  for (const key of Object.keys(FIELD_MAX) as (keyof typeof FIELD_MAX)[]) {
    const field = input[key];
    if (typeof field !== 'string' || field.length > FIELD_MAX[key]) return `${key} は ${FIELD_MAX[key]} 字までの文字列`;
    fields[key] = field;
  }
  return { kind: 'deep-dive-request', request, memo: '', ...fields };
}

export async function handleDeepDiveRequest(request: Request, env: DeepDiveRequestEnv): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'POST だけ受ける' });
  const key = request.headers.get(DEEP_DIVE_KEY_HEADER) ?? '';
  if (!env.passphrase || !(await sameKey(key, env.passphrase))) return json(403, { error: '合言葉が違う' });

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
  if (!(await env.deliver(parsed))) return json(502, { error: '依頼を渡せなかった' });
  return json(200, { ok: true });
}

const WEBHOOK_TIMEOUT_MS = 10_000;

// webhook に POST する deliver。本番の Worker と、.dev.vars に URL があるときの astro dev が使う。
// URL は鍵を含むので、ログには送れたかどうかと HTTP 状態だけ出す
export interface DeliverLog {
  info: (message: string) => void;
  error: (message: string) => void;
}

export function webhookDeliver(webhookUrl: string | undefined, log: DeliverLog = console): DeepDiveRequestEnv['deliver'] {
  return async (payload) => {
    if (!webhookUrl) {
      log.error('deep-dive-request: ORCA_DEEP_DIVE_WEBHOOK_URL が未設定');
      return false;
    }
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      if (response.ok) log.info(`deep-dive-request: webhook に送った (HTTP ${response.status})`);
      else log.error(`deep-dive-request: webhook が HTTP ${response.status} を返した`);
      return response.ok;
    } catch (error) {
      log.error(`deep-dive-request: webhook に届かなかった (${error instanceof Error ? error.name : 'unknown'})`);
      return false;
    }
  };
}
