// /news の「調査依頼」。Worker の受け口（src/server/deep-dive-request.ts）に合言葉を付けて送り、Orca の webhook に届ける。
// 合言葉はこの端末の localStorage にだけ持つ。無ければダイアログで聞き、通ったら保存する
import { DEEP_DIVE_KEY_HEADER, DEEP_DIVE_REQUEST_PATH } from '../consts';

export interface DeepDiveRequest {
  // 読者が書いた依頼文
  request: string;
  // 依頼したページの本番の URL
  page: string;
  // そのページのタイトル（タブ名が入る）
  title: string;
}

const STORAGE_KEY = 'deep-dive-key';

// プライベートモードなどで localStorage が使えなければ、合言葉は無いものとして扱う
export function savedKey(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveKey(key: string): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, key);
    return true;
  } catch {
    return false;
  }
}

export function forgetKey() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 消せなくても次に読めないだけ
  }
}

// ok: 通った。forbidden: 合言葉が違う（403）。failed: それ以外（送り先の失敗、ネットワーク）
export type SendResult = 'ok' | 'forbidden' | 'failed';

export async function sendDeepDiveRequest(input: DeepDiveRequest, key: string): Promise<SendResult> {
  try {
    const response = await fetch(DEEP_DIVE_REQUEST_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [DEEP_DIVE_KEY_HEADER]: key },
      body: JSON.stringify(input),
      credentials: 'same-origin',
    });
    if (response.status === 403) return 'forbidden';
    return response.ok ? 'ok' : 'failed';
  } catch {
    return 'failed';
  }
}
