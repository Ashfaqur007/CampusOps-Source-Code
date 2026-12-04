import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, extname, relative, sep } from "node:path";
import { Readable } from "node:stream";
import { defaultDatabase, openDatabase } from "./sqlite.mjs";
import { createHandler, MIME } from "./dispatch.mjs";

const root = fileURLToPath(new URL("../public/", import.meta.url));

export async function readAssets(directory = root) {
  const files = await readdir(directory, { recursive: true, withFileTypes: true });
  const assets = new Map();
  for (const file of files) {
    const type = MIME[extname(file.name)];
    if (!file.isFile() || !type) continue;
    const pathname = join(file.parentPath, file.name);
    const route = "/" + relative(directory, pathname).split(sep).join("/");
    assets.set(route, { type, bytes: await readFile(pathname) });
  }
  return assets;
}

export async function createCampusServer({ filename = defaultDatabase, enableDemo = "1" } = {}) {
  const db = openDatabase(filename);
  const env = { DB: db, ENABLE_DEMO: enableDemo };
  const handler = createHandler(await readAssets());
  const server = createServer(async (incoming, outgoing) => {
    try {
      const protocol = incoming.headers["x-forwarded-proto"] === "https" ? "https" : "http";
      const host = incoming.headers.host ?? "localhost";
      const url = new URL(incoming.url, `${protocol}://${host}`);
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        for (const item of Array.isArray(value) ? value : [value]) {
          if (item !== undefined) headers.append(name, item);
        }
      }
      const hasBody = !["GET", "HEAD"].includes(incoming.method);
      const request = new Request(url, {
        method: incoming.method,
        headers,
        body: hasBody ? Readable.toWeb(incoming) : null,
        duplex: hasBody ? "half" : undefined,
      });
      const response = await handler(request, env);
      response.headers.forEach((value, key) => {
        if (key !== "set-cookie") outgoing.setHeader(key, value);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length) outgoing.setHeader("Set-Cookie", cookies);
      outgoing.statusCode = response.status;
      if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
      else outgoing.end();
    } catch (error) {
      console.error(error);
      if (!outgoing.headersSent) outgoing.writeHead(500);
      outgoing.end("The server could not complete this request.");
    }
  });
  server.on("close", () => db.close());
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const portFlag = process.argv.indexOf("--port");
  const port = Number(portFlag < 0 ? process.env.PORT ?? 3000 : process.argv[portFlag + 1]);
  const server = await createCampusServer({
    filename: process.env.CAMPUS_DATABASE ?? defaultDatabase,
    enableDemo: process.env.ENABLE_DEMO ?? "1",
  });
  server.listen(port, "0.0.0.0", () => console.log(`CampusOps is listening on port ${port}`));
}
