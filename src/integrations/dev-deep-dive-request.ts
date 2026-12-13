import { readFileSync } from 'node:fs';
import type { AstroIntegration } from 'astro';
import { DEEP_DIVE_REQUEST_PATH } from '../consts';
import { handleDeepDiveRequest } from '../server/deep-dive-request';

// 「調査依頼」の受け口を astro dev にも生やす。本番の Worker と同じ関数を呼ぶが、Orca の webhook は呼ばず、受け取った body をログに出すだけ。
// 合言葉は env の DEEP_DIVE_PASSPHRASE、無ければ .dev.vars（wrangler dev と同じファイル）、それも無ければ dev 用の決め打ち
const DEV_PASSPHRASE = 'dev-deep-dive';

function devPassphrase(): string {
  if (process.env.DEEP_DIVE_PASSPHRASE) return process.env.DEEP_DIVE_PASSPHRASE;
  try {
    const line = readFileSync('.dev.vars', 'utf8')
      .split('\n')
      .find((l) => l.startsWith('DEEP_DIVE_PASSPHRASE='));
    const value = line?.slice('DEEP_DIVE_PASSPHRASE='.length).trim().replace(/^"(.*)"$/, '$1');
    if (value) return value;
  } catch {
    // .dev.vars が無い
  }
  return DEV_PASSPHRASE;
}

export function devDeepDiveRequest(): AstroIntegration {
  return {
    name: 'dev-deep-dive-request',
    hooks: {
      'astro:server:setup': ({ server, logger }) => {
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
            passphrase: devPassphrase(),
            deliver: async (payload) => {
              logger.info(`deep-dive-request（dev なので webhook は呼ばない）: ${JSON.stringify(payload)}`);
              return true;
            },
          });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        });
      },
    },
  };
}
