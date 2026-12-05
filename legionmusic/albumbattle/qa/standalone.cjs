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

  // Z11—Z14: iPhone-версія (data:-адреса — єдиний шлях, що запускає скрипти)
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
      const payload = (page.match(/var B64 = "([A-Za-z0-9+/=]+)"/) || [])[1];
      const own = fs.readFileSync(ROOT + "duel.html", "utf8");
      const decoded = payload
        ? Buffer.from(payload, "base64").toString("utf8")
        : "";

      R(
        "Z12",
        "Вантаж розпаковується у duel.html байт-в-байт",
        !!payload && decoded === own,
        payload ? `${Math.round(payload.length / 1024)} КБ base64` : "немає",
      );

      R(
        "Z13",
        "Увесь вантаж — чистий base64, без лапок і пробілів",
        !!payload && /^[A-Za-z0-9+/=]+$/.test(payload),
        "перевірено символи",
      );

      // те, що Safari отримає з data:-адреси, має бути робоча сторінка
      const inner = new JSDOM(decoded, {
        runScripts: "dangerously",
        url: "https://x.test/",
      });
      await sleep(400);
      const d = inner.window.document;
      R(
        "Z14",
        "Сторінка з data:-адреси жива: банер зник, старт активний",
        !d.getElementById("bootWarn") && !d.querySelector("#startBtn").disabled,
        `банера немає: ${!d.getElementById("bootWarn")}`,
      );
      inner.window.close();
    }
  }

  console.log(
    "\n" +
      (log.some((l) => !l.pass)
        ? log.filter((l) => !l.pass).length + " FAIL"
        : "ALL " + log.length + " PASS"),
  );
  dom.window.close();
})();
