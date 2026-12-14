import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('.', import.meta.url)),
  port = Number(process.env.PORT || 4178);
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const file = path.resolve(
        root,
        '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname),
      );
      if (!file.startsWith(root)) throw Error();
      const bytes = await readFile(file);
      res.writeHead(200, {
        'Content-Type':
          { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }[
            path.extname(file)
          ] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  })
  .listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'));
