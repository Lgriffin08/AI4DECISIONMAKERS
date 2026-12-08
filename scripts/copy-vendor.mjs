// Copies the browser libraries the page uses into public/vendor.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/vendor", { recursive: true });
copyFileSync("node_modules/marked/lib/marked.esm.js", "public/vendor/marked.esm.js");
copyFileSync("node_modules/dompurify/dist/purify.es.mjs", "public/vendor/purify.es.mjs");
console.log("Copied marked and DOMPurify into public/vendor");
