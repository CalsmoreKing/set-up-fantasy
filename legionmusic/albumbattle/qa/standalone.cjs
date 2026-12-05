/* Перевірка однофайлової збірки: те, що людина відкриє подвійним кліком.
   Запускати після node build-standalone.cjs. */
const ROOT = require("path").join(__dirname, "..") + "/";
const fs = require("fs");
let JSDOM;
try {
  ({ JSDOM } = require("jsdom"));
} catch {
  ({ JSDOM } = require("/home/user/set-up-fantasy/node_modules/jsdom"));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const R = (id, name, pass, note = "") => {
  log.push({ pass });
  console.log(
    `${pass ? "PASS" : "FAIL"} ${id} ${name}${note ? " — " + note : ""}`,
  );
};

const file = ROOT + "duel.html";
if (!fs.existsSync(file)) {
  console.log(
    "FAIL S00 duel.html не зібраний — запусти node build-standalone.cjs",
  );
  process.exit(1);
}
const html = fs.readFileSync(file, "utf8");

// те, що ламається на file:// — перевіряємо на самій розмітці
R(
  "Z01",
  "Жодного зовнішнього <script src> чи <link rel=stylesheet>",
  !/<script[^>]+src=/.test(html) && !/<link[^>]+stylesheet/.test(html),
  "усе вшите в один файл",
);
R(
  "Z02",
  "Усі assets/ перетворені на data URI",
  !/assets\/[\w.-]+\.(jpg|jpeg|png)/.test(html),
  "іконки та логотип їдуть усередині",
);
R(
  "Z03",
  "Розмір файлу в межах «надіслати в месенджері»",
  fs.statSync(file).size < 1.5 * 1024 * 1024,
  (fs.statSync(file).size / 1024).toFixed(0) + " КБ",
);

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "file:///C:/x/duel.html",
  pretendToBeVisual: true,
});
const w = dom.window;
class FakeAudio {
  addEventListener() {}
  pause() {}
  removeAttribute() {}
  play() {
    return Promise.resolve();
  }
}
w.Audio = FakeAudio;
w.scrollTo = () => {};

(async () => {
  await sleep(250);
  const $ = (s) => w.document.querySelector(s);

  R(
    "Z04",
    "Каталог із 8 альбомів завантажився з file://",
    (w.CATALOG || []).length === 8,
    `${(w.CATALOG || []).length} альбомів`,
  );
  R(
    "Z05",
    "Підказки в полі вводу збереглися",
    w.document.querySelectorAll("#albumOptions option").length === 8,
    "",
  );
  R(
    "Z06",
    "Підказка про відсутнє сховище показана",
    !$("#openHint").hidden,
    "file:// без localStorage",
  );

  $("#startBtn").click();
  let pairs = 0,
    sameAlbum = 0,
    badLabel = 0;
  const oct = w.CATALOG[0].tracks.map((t) => (typeof t === "string" ? t : t.t));
  const nit = w.CATALOG[1].tracks.map((t) => (typeof t === "string" ? t : t.t));
  while (!$("#duel").hidden && pairs < 20) {
    const albA = $("#trackAAlbum").textContent;
    const albB = $("#trackBAlbum").textContent;
    const tA = $("#trackATitle").textContent;
    if (albA === albB) sameAlbum++;
    const truth = oct.includes(tA)
      ? "OCTANE"
      : nit.includes(tA)
        ? "NITROUS"
        : null;
    if (truth && albA !== truth) badLabel++;
    $("#trackA").click();
    pairs++;
    await sleep(175);
  }

  R(
    "Z07",
    "10 пар у першому колі без повторів альбому в парі",
    sameAlbum === 0 && pairs > 0,
    `${pairs} пар`,
  );
  R(
    "Z08",
    "Підпис альбому під треком правильний і на file://",
    badLabel === 0,
    `${badLabel} помилок`,
  );
  R(
    "Z09",
    "Результат порахований",
    $("#resultTitle").textContent !== "—",
    $("#verdict").textContent,
  );

  $("#shareBtn").click();
  await sleep(80);
  const box = $("#shareText");
  R(
    "Z10",
    "Без буфера обміну текст показано у полі",
    !!box && !box.hidden && /Пройти так само/.test(box.value),
    "можна виділити й скопіювати вручну",
  );

  // Z11—Z15: iPhone-версія. Головна вимога — жодного скрипта:
  // у перегляді файлів на iOS скрипти не виконуються, тому кнопка зі
  // скриптом мовчить. Посилання працює завжди.
  {
    const iphone = ROOT + "duel-iphone.html";
    const exists = fs.existsSync(iphone);
    R(
      "Z11",
      "duel-iphone.html збирається разом із duel.html",
      exists,
      exists ? `${Math.round(fs.statSync(iphone).size / 1024)} КБ` : "немає",
    );

    if (exists) {
      const page = fs.readFileSync(iphone, "utf8");
      const doc = new JSDOM(page, {
        runScripts: "outside-only",
        url: "file:///x/",
      }).window.document;
      const link = doc.getElementById("go");
      const href = link ? link.getAttribute("href") : "";
      const payload = href.split("base64,")[1] || "";
      const own = fs.readFileSync(ROOT + "duel.html", "utf8");

      R(
        "Z12",
        "У файлі НУЛЬ скриптів — інакше на iOS він мовчить",
        doc.querySelectorAll("script").length === 0,
        `скриптів: ${doc.querySelectorAll("script").length}`,
      );

      R(
        "Z13",
        "Кнопка — звичайне посилання на data:-адресу, не <button>",
        !!link &&
          link.tagName === "A" &&
          href.startsWith("data:text/html;charset=utf-8;base64,"),
        link ? link.tagName : "немає посилання",
      );

      R(
        "Z14",
        "Адреса розпаковується у duel.html байт-в-байт",
        !!payload && Buffer.from(payload, "base64").toString("utf8") === own,
        payload ? `${Math.round(payload.length / 1024)} КБ base64` : "немає",
      );

      R(
        "Z15",
        "В адресі лише base64-символи (лапки й пробіли її б зламали)",
        !doc.querySelector("#manual")
          ? false
          : /^[A-Za-z0-9+/=]+$/.test(payload),
        "перевірено символи",
      );
    }
  }

  // Z16—Z18: готовність до GitHub Pages (підсторінка /set-up-fantasy/...)
  {
    const own = fs.readFileSync(ROOT + "duel.html", "utf8");
    // Safari на iOS не має :has() у старих версіях, але головне — жодних
    // абсолютних шляхів: на підсторінці /repo/legionmusic/albumbattle/
    // вони ведуть у корінь домену й ламають усе
    const absolute = [...own.matchAll(/(?:src|href)="(\/[^/][^"]*)"/g)].map(
      (m) => m[1],
    );
    R(
      "Z16",
      "У збірці немає абсолютних шляхів (працює на підсторінці)",
      absolute.length === 0,
      absolute.length ? absolute.join(", ") : "усі посилання відносні",
    );

    R(
      "Z17",
      "Сторінка не залежить від серверних заголовків",
      !/import\.meta|process\.env|require\(/.test(own),
      "жодних збіркових змінних",
    );

    // 404 у підсторінці не має ламати саму сторінку: duel.html самодостатній
    R(
      "Z18",
      "Один файл: жодних зовнішніх <script src> чи <link rel=stylesheet>",
      !/<script[^>]+src=/.test(own) && !/<link[^>]+rel="stylesheet"/.test(own),
      "усе вбудовано",
    );
  }

  console.log(
    "\n" +
      (log.some((l) => !l.pass)
        ? log.filter((l) => !l.pass).length + " FAIL"
        : "ALL " + log.length + " PASS"),
  );
  dom.window.close();
})();
