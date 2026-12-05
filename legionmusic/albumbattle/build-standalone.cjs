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
// Перевірено: на iOS 18+ Safari взагалі не відкриває локальні файли, а пункту
// «Відкрити в Safari» у «Файлах» більше немає. Тому в звичайній збірці
// попередження веде на окремий файл duel-iphone.html.
const WARNING =
  "iPhone? Відкрий duel-iphone.html — звичайний файл там не запускає скриптів.";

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
  () => `<script>\n${data}\n</script>\n<script>\n${app}\n</script>`,
);

// 3. іконки в <head> теж мають стати data URI
html = inlineAssets(html);

// 4. preconnect до Apple на file:// нешкідливий, але й непотрібний — лишаємо:
//    він не заважає і прискорює завантаження обкладинок, коли мережа є.

// у збірці попередження-коментар уже є, окремий <noscript> зайвий
html = html.replace(/<noscript>[\s\S]*?<\/noscript>\s*/g, "");

/* ── iPhone-версія ────────────────────────────────────────────────────────
 * На iOS Safari не відкриває локальні файли взагалі (ні file://, ні через
 * «Поділитися» → «Відкрити в Safari» — цього пункту вже немає). Єдиний шлях,
 * який справді запускає скрипт: data:-адреса в Safari.
 *
 * Тому ця збірка — крихітна сторінка, яка вміє перетворити себе саму на
 * data:URL і відкрити. Уся «Дуель» лежить усередині як base64 (безпечніше,
 * ніж екранування лапок у JS-рядку).
 */
function buildIphone() {
  const payload = Buffer.from(html, "utf8").toString("base64");
  const dataUrl = "data:text/html;charset=utf-8;base64," + payload;
  const size = Math.round(html.length / 1024);

  // Кнопка тут без JavaScript: це звичайне посилання на data:-адресу.
  // Раніше я робив <button> зі скриптом — і це була та сама помилка, що й
  // раніше: у перегляді файлів скрипт не запускається, тож кнопка мовчала.
  // Посилання працює завжди, бо для нього скрипт не потрібен.
  const page = `<!doctype html>
<html lang="uk">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Дуель — відкрити на iPhone</title>
    <style>
      :root { color-scheme: light dark; }
      body {
        margin: 0; padding: 20px 18px 40px; max-width: 560px;
        margin-left: auto; margin-right: auto;
        font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0b0b0c; color: #f2f2f4;
      }
      h1 { font-size: 21px; margin: 0 0 10px; }
      p { color: #b6b6bd; font-size: 15px; }
      .go {
        display: block; width: 100%; box-sizing: border-box;
        padding: 18px; margin: 18px 0 12px; text-align: center;
        font-size: 17px; font-weight: 650; text-decoration: none;
        border-radius: 14px; background: #f2f2f4; color: #0b0b0c;
      }
      .go:active { opacity: 0.75; }
      ol { padding-left: 20px; color: #b6b6bd; font-size: 15px; }
      li + li { margin-top: 6px; }
      .note {
        padding: 12px 14px; border-left: 3px solid #d9a300;
        background: #33290a; color: #f6e7b4; border-radius: 8px; font-size: 14px;
      }
      details { margin-top: 14px; font-size: 14px; color: #b6b6bd; }
      summary { cursor: pointer; }
      textarea {
        width: 100%; box-sizing: border-box; height: 110px; margin-top: 10px;
        font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
        padding: 10px; border-radius: 10px; border: 1px solid #3a3a40;
        background: #17171a; color: #d8d8dd;
      }
      @media (prefers-color-scheme: light) {
        body { background: #fff; color: #111; }
        p, ol, details { color: #56565e; }
        .go { background: #111; color: #fff; }
        textarea { background: #f4f4f6; color: #222; border-color: #d6d6dc; }
        .note { background: #fff6d8; color: #3a2d00; }
      }
    </style>
  </head>
  <body>
    <h1>Торкнись посилання — Дуель відкриється</h1>
    <p>
      Звичайний файл на iPhone не запускає скриптів, а Safari локальні файли не
      відкриває. Тому «Дуель» тут лежить як адреса: торкнись її — Safari
      відкриє сторінку вже по-справжньому, зі звуком і кнопками.
    </p>

    <a class="go" id="go" href="${dataUrl}">Відкрити Дуель (${size} КБ)</a>

    <ol>
      <li>Торкнись посилання вище.</li>
      <li>Якщо Safari запитає дозвіл — дозволь відкрити адресу.</li>
      <li>Далі все як звичайно: обери пару, слухай, відповідай.</li>
    </ol>

    <p class="note">
      Не відкрилось? Тоді цей перегляд не дає навіть переходити за посиланнями.
      Скинь цей файл у Telegram «Збережене» і відкрий там — або напиши мені,
      і я зроблю інакше.
    </p>

    <details>
      <summary>Запасний шлях: скопіювати адресу вручну</summary>
      <p>
        Натисни в полі нижче, виділи все й скопіюй. Далі відкрий Safari, встав
        це в рядок адреси й натисни «Перейти».
      </p>
      <textarea id="manual" readonly>${dataUrl}</textarea>
    </details>
  </body>
</html>
`;
  fs.writeFileSync(path.join(ROOT, "duel-iphone.html"), page, "utf8");
  console.log(`\niPhone-версія → duel-iphone.html`);
  console.log(`  розмір: ${Math.round(page.length / 1024)} КБ (без скриптів)`);
}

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

buildIphone();
