// Copies the browser libraries and fonts the page uses into public/vendor.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/vendor/fonts", { recursive: true });
copyFileSync("node_modules/marked/lib/marked.esm.js", "public/vendor/marked.esm.js");
copyFileSync("node_modules/@supabase/supabase-js/dist/umd/supabase.js", "public/vendor/supabase.js");
copyFileSync("node_modules/dompurify/dist/purify.es.mjs", "public/vendor/purify.es.mjs");
for (const w of [500, 600, 700]) {
  copyFileSync(`node_modules/@fontsource/fredoka/files/fredoka-latin-${w}-normal.woff2`, `public/vendor/fonts/fredoka-${w}.woff2`);
}
for (const w of [400, 600, 700, 800]) {
  copyFileSync(`node_modules/@fontsource/nunito/files/nunito-latin-${w}-normal.woff2`, `public/vendor/fonts/nunito-${w}.woff2`);
}
console.log("Copied marked, DOMPurify, supabase-js and fonts into public/vendor");
