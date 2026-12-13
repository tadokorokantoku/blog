// inok.dev の Worker。ページはどれも静的ファイル（dist）で、wrangler.jsonc の run_worker_first に書いた /api/* だけがここに来る
import { DEEP_DIVE_REQUEST_PATH } from './consts';
import { handleDeepDiveRequest, webhookDeliver } from './server/deep-dive-request';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  // どちらも wrangler secret put で入れる。ORCA_DEEP_DIVE_WEBHOOK_URL が無いと依頼は 502、DEEP_DIVE_PASSPHRASE が無いと全部 403
  ORCA_DEEP_DIVE_WEBHOOK_URL?: string;
  DEEP_DIVE_PASSPHRASE?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === DEEP_DIVE_REQUEST_PATH) {
      return handleDeepDiveRequest(request, {
        passphrase: env.DEEP_DIVE_PASSPHRASE,
        deliver: webhookDeliver(env.ORCA_DEEP_DIVE_WEBHOOK_URL),
      });
    }
    return env.ASSETS.fetch(request);
  },
};
