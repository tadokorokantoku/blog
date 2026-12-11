// inok.dev の Worker。ページはどれも静的ファイル（dist）で、wrangler.jsonc の run_worker_first に書いた /api/* だけがここに来る
import { DEEP_DIVE_REQUEST_PATH } from './consts';
import { handleDeepDiveRequest } from './server/deep-dive-request';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  // wrangler secret put ORCA_DEEP_DIVE_WEBHOOK_URL で入れる。未設定なら受け口は 503
  ORCA_DEEP_DIVE_WEBHOOK_URL?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === DEEP_DIVE_REQUEST_PATH) {
      return handleDeepDiveRequest(request, { webhookUrl: env.ORCA_DEEP_DIVE_WEBHOOK_URL, requireAccess: true });
    }
    return env.ASSETS.fetch(request);
  },
};
