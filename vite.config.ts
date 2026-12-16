import { existsSync, readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { renderCollection } from "./src/collection/render";

/*
 * The collection is written into index.html from src/data/collection.ts
 * before Vite processes the page, so its images are bundled like any other
 * and the products are in the HTML without JavaScript.
 */
const catalog = new URL("./src/assets/products/catalog/", import.meta.url);

/* The pictures in the folder, and the 600px copies in small/ (named "small/x"). */
const list = (dir: URL, prefix = "") => (existsSync(dir) ? readdirSync(dir).map((f) => prefix + f) : []);

const collection = (): Plugin => ({
  name: "aurelle-collection",
  transformIndexHtml: {
    order: "pre",
    // Only pictures that are really there are written into the page.
    handler: (html) =>
      html.replace(
        "<!-- collection:items -->",
        renderCollection(new Set([...list(catalog), ...list(new URL("small/", catalog), "small/")])),
      ),
  },
});

/*
 * First paint: the one stylesheet goes inside the page (no request that
 * blocks rendering), and the three fonts of the first screen are fetched at
 * once instead of after the styles ask for them.
 */
const firstPaint = (): Plugin => ({
  name: "aurelle-first-paint",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const page = bundle["index.html"];
    if (!page || page.type !== "asset") return;
    let html = String(page.source);
    for (const [file, asset] of Object.entries(bundle)) {
      if (!file.endsWith(".css") || asset.type !== "asset") continue;
      const link = new RegExp(`<link[^>]+href="\\./${file}"[^>]*>`);
      if (!link.test(html)) continue;
      // url()s were relative to assets/; the page sits one level above.
      const css = String(asset.source).replace(/url\((["']?)\.\//g, "url($1./assets/");
      html = html.replace(link, () => `<style>${css}</style>`);
      delete bundle[file];
    }
    const fonts = Object.keys(bundle).filter((f) =>
      /(playfair-display-latin-(600-normal|500-italic)|montserrat-latin-400-normal)-[\w-]+\.woff2$/.test(f),
    );
    const preloads = fonts.map((f) => `<link rel="preload" href="./${f}" as="font" type="font/woff2" crossorigin />`);
    page.source = html.replace("</title>", `</title>\n    ${preloads.join("\n    ")}`);
  },
});

export default defineConfig({
  base: "./",
  plugins: [collection(), firstPaint()],
  server: {
    port: 5180,
    strictPort: true,
  },
  build: {
    target: "es2020",
    sourcemap: false,
  },
});
