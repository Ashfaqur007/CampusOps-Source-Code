import { build } from "esbuild";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { readAssets } from "../server/node.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const bundledAssets = [...await readAssets()].map(([path, { type, bytes }]) => [path, [type, bytes.toString("base64")]]);
const manifest = JSON.parse(await readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"));
if (!manifest.project_id || manifest.d1 !== "DB") throw new Error("Sites requires a project ID and DB binding.");

await mkdir(new URL("../dist/.openai/", import.meta.url), { recursive: true });
await mkdir(new URL("../dist/drizzle/", import.meta.url), { recursive: true });
await copyFile(new URL("../.openai/hosting.json", import.meta.url), new URL("../dist/.openai/hosting.json", import.meta.url));
await copyFile(new URL("../drizzle/0001_initial.sql", import.meta.url),
  new URL("../dist/drizzle/0001_initial.sql", import.meta.url));

await build({
  stdin: {
    contents: `
      import { createHandler } from "./server/dispatch.mjs";
      const assets = new Map(${JSON.stringify(bundledAssets)}.map(([path, [type, encoded]]) => [
        path, { type, bytes: Uint8Array.from(atob(encoded), char => char.charCodeAt(0)) }
      ]));
      export default { fetch: createHandler(assets) };
    `,
    resolveDir: root,
    sourcefile: "campus-worker.mjs",
    loader: "js",
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  legalComments: "inline",
  outfile: new URL("../dist/server/index.js", import.meta.url).pathname,
  logLevel: "info",
});
