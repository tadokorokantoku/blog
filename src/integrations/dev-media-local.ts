import fs from 'node:fs';
import path from 'node:path';
import type { AstroIntegration } from 'astro';

// 深掘り記事の読み上げ音声を、R2 に上げる前に dev サーバーで聞くための口。
// scripts/deep-dive-audio/out/<キー> を /media-local/<キー> で返す（Range 付きで、シークできるように）。ビルドには何も出ない
const ROOT = path.resolve('scripts/deep-dive-audio/out');
const TYPES: Record<string, string> = { '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' };

export function devMediaLocal(): AstroIntegration {
  return {
    name: 'dev-media-local',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/media-local', (req, res) => {
          const file = path.join(ROOT, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
          if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) {
            res.statusCode = 404;
            res.end();
            return;
          }
          const size = fs.statSync(file).size;
          const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
          const start = range?.[1] ? Number(range[1]) : 0;
          const end = range?.[2] ? Number(range[2]) : size - 1;
          res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Content-Length', end - start + 1);
          if (range) {
            res.statusCode = 206;
            res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
          }
          fs.createReadStream(file, { start, end }).pipe(res);
        });
      },
    },
  };
}
