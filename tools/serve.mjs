// Serves this folder on your own computer, to try the site before you publish it.
// Run: node tools/serve.mjs            then open http://localhost:8080/
//      node tools/serve.mjs 9000       to use another port
// It has no dependencies. It sends the CORS header that lets other agent sites read the
// public agent files, as the published site's host must.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A small static file server for local testing.
 */
class LocalServer {
  static ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

  static TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".hocon": "text/plain; charset=utf-8",
  };

  /**
   * Answer one request with a file from this folder, or 404.
   */
  static async answer(request, response) {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    let file = normalize(join(LocalServer.ROOT, path));
    // Never serve a file outside this folder.
    if (file !== LocalServer.ROOT && !file.startsWith(LocalServer.ROOT + sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    try {
      if ((await stat(file)).isDirectory()) {
        file = join(file, "index.html");
      }
      const body = await readFile(file);
      response.writeHead(200, {
        "Content-Type": LocalServer.TYPES[extname(file)] || "application/octet-stream",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      response.end(body);
    } catch (error) {
      response.writeHead(404, {"Content-Type": "text/plain; charset=utf-8"}).end("Not found");
    }
  }

  static start() {
    const port = Number(process.argv[2]) || 8080;
    // 127.0.0.1 keeps the server on this computer only.
    createServer(LocalServer.answer).listen(port, "127.0.0.1", LocalServer.ready.bind(null, port));
  }

  static ready(port) {
    console.log(`Remote, Really? is at http://localhost:${port}/  (Ctrl+C stops it)`);
  }
}

LocalServer.start();
