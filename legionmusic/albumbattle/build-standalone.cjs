/*
 * Збирає всю сторінку «Дуель» в один файл: dueль.html.
 *
 * Навіщо: подвійний клік по файлу має відкривати робочу сторінку в браузері.
 * На file:// частина браузерів ріже зовнішні <script src> і CSS url(...) через
 * політику походження, тому все, що локальне, вшиваємо всередину:
 *   styles.css → <style>,  data.js + app.js → <script>,  assets/*.jpg → data URI.
 *
 * Обкладинки альбомів і 30-секундні уривки живуть на CDN Apple і лишаються
 * зовнішніми: вони не наші, і локальна копія — це вже інша історія з правами.
 *
 * Запуск:  node build-standalone.cjs      (з теки legionmusic/albumbattle)
 * Результат: duel.html (один файл, ~260 КБ, нічого не треба ставити)
 */

const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const OUT = path.join(ROOT, "duel.html");

// Попередження для того, хто відкрив цей файл без JavaScript (швидкий
// перегляд «Файлів» на iPhone показує саме його одним рядком). Коментар — єдине,
// що там видно, тому тримаємо його коротким і дієвим.
const WARNING =
  "Якщо ти бачиш лише цей рядок — натисни «Поділитися» → «Відкрити в Safari». " +
  "Швидкий перегляд файлів на iPhone не запускає JavaScript, тому сторінка без нього порожня.";

const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const mime = (file) =>
  file.endsWith(".jpg") || file.endsWith(".jpeg")
    ? "image/jpeg"
    : file.endsWith(".png")
      ? "image/png"
      : "application/octet-stream";

// картинки з assets/ → data URI, щоб вони працювали і без сервера
function inlineAssets(text) {
  return text.replace(/assets\/[\w.-]+\.(?:jpg|jpeg|png)/g, (rel) => {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) {
      console.warn("  ! немає файлу:", rel);
      return rel;
    }
    return `data:${mime(rel)};base64,${fs.readFileSync(file).toString("base64")}`;
  });
}

let html = read("index.html");

// 1. CSS: зовнішній <link> → <style>, з data URI для картинок
const css = inlineAssets(read("styles.css"));
html = html.replace(
  /<link rel="stylesheet" href="styles\.css[^"]*"\s*\/?>[\s\S]*?/,
  () => `<style>\n${css}\n</style>\n    <!-- ${WARNING} -->\n    `,
);

// 2. JS: два <script src> → один вбудований блок у тому ж порядку
const data = read("data.js");
const app = read("app.js");
html = html.replace(
  /<script src="data\.js[^"]*"><\/script>\s*<script src="app\.js[^"]*"><\/script>/,
  () =>
    `<script>\n${data}\n</script>\n<script>\n${app}\n</script>`,
);

// 3. іконки в <head> теж мають стати data URI
html = inlineAssets(html);

// 4. preconnect до Apple на file:// нешкідливий, але й непотрібний — лишаємо:
//    він не заважає і прискорює завантаження обкладинок, коли мережа є.

// у збірці попередження-коментар уже є, окремий <noscript> зайвий
html = html.replace(/<noscript>[\s\S]*?<\/noscript>\s*/g, "");

const leftover = html.match(/(?:src|href)="(?!data:|#|https?:)[^"]+"/g);
if (leftover) {
  console.warn("  ! лишились локальні посилання:", leftover.join(", "));
}

fs.writeFileSync(OUT, html, "utf8");

const kb = (n) => (n / 1024).toFixed(0) + " КБ";
console.log("готово →", path.relative(process.cwd(), OUT));
console.log("  розмір:", kb(fs.statSync(OUT).size));
console.log("  вбудовано: styles.css, data.js, app.js, assets/*");
console.log("  зовнішнє:  обкладинки та уривки з CDN Apple");
