import type { AstroIntegration } from 'astro';
import { DEEP_DIVE_REQUEST_PATH } from '../consts';
import { handleDeepDiveRequest } from '../server/deep-dive-request';

// 「調査依頼」の受け口を astro dev にも生やす。本番の Worker と同じ関数を呼ぶが、Cloudflare Access の確認だけ外す。
// 送り先は環境変数 ORCA_DEEP_DIVE_WEBHOOK_URL（ローカルの偽 webhook に向ける）。無ければ本番の未設定と同じく 503
export function devDeepDiveRequest(): AstroIntegration {
  return {
    name: 'dev-deep-dive-request',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(DEEP_DIVE_REQUEST_PATH, async (req, res) => {
          let body = '';
          for await (const chunk of req) body += chunk;
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
          const request = new Request(`http://localhost${DEEP_DIVE_REQUEST_PATH}`, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          });
          const response = await handleDeepDiveRequest(request, {
            webhookUrl: process.env.ORCA_DEEP_DIVE_WEBHOOK_URL,
            requireAccess: false,
          });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        });
      },
    },
  };
}
