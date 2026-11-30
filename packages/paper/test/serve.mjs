// A static server for the browser tests and examples: this package's folder, or PAPER_SERVE_ROOT.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.PAPER_SERVE_ROOT ?? fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css' };
const port = Number(process.env.PORT ?? 8790);

createServer(async (req, res) => {
  // A folder URL serves its index.html; decided on the URL, before `normalize` turns `/` into `\` on Windows.
  const url = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  const path = normalize(url.endsWith('/') ? `${url}index.html` : url);
  if (path.includes('..')) return res.writeHead(400).end();
  try {
    // The type comes from the file served: `/examples/vanilla/` is its index.html.
    const file = join(root, path);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`serving ${root} at http://127.0.0.1:${port}/`));
