import { readFileSync } from 'node:fs';
import type { AstroIntegration } from 'astro';
import { DEEP_DIVE_REQUEST_PATH } from '../consts';
import { handleDeepDiveRequest, webhookDeliver, type DeepDiveRequestEnv } from '../server/deep-dive-request';

// 「調査依頼」の受け口を astro dev にも生やす。本番の Worker と同じ関数を呼ぶ。
// 設定は依頼が来るたびに env、無ければ .dev.vars（wrangler dev と同じファイル）から読むので、書き換えたら再起動なしで効く。
// - ORCA_DEEP_DIVE_WEBHOOK_URL に値があれば、本番と同じ webhookDeliver でその URL に送る（本当に Orca に届く）
// - 無ければ webhook は呼ばず、受け取った body をログに出すだけ
// - DEEP_DIVE_PASSPHRASE が無い・空なら dev 用の決め打ち
const DEV_PASSPHRASE = 'dev-deep-dive';

// 空の値（KEY=）は未設定と同じに扱う
export function devVar(name: string, dotDevVars = '.dev.vars'): string | undefined {
  if (process.env[name]) return process.env[name];
  try {
    const line = readFileSync(dotDevVars, 'utf8')
      .split('\n')
      .find((l) => l.startsWith(`${name}=`));
    const value = line?.slice(name.length + 1).trim().replace(/^"(.*)"$/, '$1');
    return value || undefined;
  } catch {
    // .dev.vars が無い
    return undefined;
  }
}

type Logger = { info: (message: string) => void; error: (message: string) => void };

export function devDeliver(logger: Logger, webhookUrl = devVar('ORCA_DEEP_DIVE_WEBHOOK_URL')): DeepDiveRequestEnv['deliver'] {
  if (webhookUrl) return webhookDeliver(webhookUrl, logger);
  return async (payload) => {
    logger.info(`deep-dive-request（webhook 未設定なので送らない）: ${JSON.stringify(payload)}`);
    return true;
  };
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
            passphrase: devVar('DEEP_DIVE_PASSPHRASE') ?? DEV_PASSPHRASE,
            deliver: devDeliver(logger),
          });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        });
      },
    },
  };
}
