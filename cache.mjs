import { build } from "esbuild";
import { readFileSync, readdirSync } from "node:fs";
const assets = [
  "/",
  "/manifest.webmanifest",
  "/192.png",
  "/512.png",
  "/mark.svg",
  "/buddies.svg",
  ...readdirSync(".next/static", { recursive: true })
    .filter((x) => /\.(js|css|woff2)$/.test(x))
    .map((x) => "/_next/static/" + x),
];
await build({
  entryPoints: ["src/worker.js"],
  bundle: true,
  minify: true,
  outfile: "public/sw.js",
  define: {
    assets: JSON.stringify(assets),
    cacheName: JSON.stringify(
      "kitna-" + readFileSync(".next/BUILD_ID", "utf8").trim(),
    ),
    "process.env.NODE_ENV": '"production"',
  },
});
