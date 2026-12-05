import { defineConfig, type Plugin } from "vite";
import { renderCollection } from "./src/collection/render";

/*
 * The collection is written into index.html from src/data/collection.ts
 * before Vite processes the page, so its images are bundled like any other
 * and the products are in the HTML without JavaScript.
 */
const collection = (): Plugin => ({
  name: "aurelle-collection",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => html.replace("<!-- collection:items -->", renderCollection()),
  },
});

export default defineConfig({
  base: "./",
  plugins: [collection()],
  server: {
    port: 5180,
    strictPort: true,
  },
  build: {
    target: "es2020",
    sourcemap: false,
  },
});
