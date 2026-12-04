/*
 * Точний тест «картка ↔ звук».
 *
 * Це той, якого бракувало: попередні тести перевіряли назви й підписи, але
 * НЕ перевіряли, який уривок реально грає. Через це баг «натиснув Е85 —
 * заграло Company Pt. 4» прожив три раунди.
 *
 * Метод: кожному треку каталогу підставляємо УНІКАЛЬНИЙ URL уривку
 * (https://audio/<назва>). Далі натискаємо кнопку уривку на кожній картці й
 * дивимось, що саме пішло в <audio>. Якщо назва на картці ≠ назва в URL —
 * це переплутаний звук, і тест валиться з точним текстом пари.
 *
 * Запуск:  node qa/audio.cjs
 * Вихід:   0 — усе збігається, 1 — є переплутаний звук.
 */
const ROOT = require("path").join(__dirname, "..") + "/";
const fs = require("fs");
let JSDOM;
try {
  ({ JSDOM } = require("jsdom"));
} catch {
  ({ JSDOM } = require("/home/user/set-up-fantasy/node_modules/jsdom"));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RUNS = 6; // скільки тестів прогнати: боки перевертаються випадково
const fails = [];
let checked = 0;
let flips = 0;

// ── підроблений iTunes: віддає по одному унікальному URL на трек ──────────
function fakeItunes(w) {
  const head = w.document.head;
  const real = head.appendChild.bind(head);
  head.appendChild = (node) => {
    if (node.tagName !== "SCRIPT") return real(node);
    const url = new URL(node.src);
    const cb = url.searchParams.get("callback");
    const collection = url.searchParams.get("id");
    setTimeout(() => {
      if (typeof w[cb] !== "function") return;
      const album = w.CATALOG.find((a) => String(a.itunesId) === collection);
      if (!album) return w[cb]({ results: [] });
      w[cb]({
        results: album.tracks.map((t) => {
          const name = typeof t === "string" ? t : t.t;
          // навмисно додаємо «(feat. …)» до частини назв, як робить Apple:
          // код має знайти уривок і за повною, і за базовою назвою
          const tail = /feat|Rendezvous|Rosary/.test(name) ? " (feat. X)" : "";
          return {
            kind: "song",
            trackName: name + tail,
            previewUrl: "https://audio/" + encodeURIComponent(name),
          };
        }),
      });
    }, 2);
    return node;
  };
}

function fakeAudio(w) {
  const state = { src: "", played: null };
  class AudioStub {
    addEventListener() {}
    pause() {}
    removeAttribute() {
      state.src = "";
    }
    play() {
      state.played = state.src;
      return Promise.resolve();
    }
    get src() {
      return state.src;
    }
    set src(v) {
      state.src = v;
    }
  }
  w.Audio = AudioStub;
  return state;
}

function boot() {
  const dom = new JSDOM(fs.readFileSync(ROOT + "index.html", "utf8"), {
    runScripts: "outside-only",
    url: "https://x.test/",
  });
  const w = dom.window;
  w.scrollTo = () => {};
  const audio = fakeAudio(w);
  w.eval(fs.readFileSync(ROOT + "data.js", "utf8"));
  fakeItunes(w);
  w.eval(fs.readFileSync(ROOT + "app.js", "utf8"));
  return { w, $: (s) => w.document.querySelector(s), audio };
}

const nameFromUrl = (src) =>
  src ? decodeURIComponent(src.replace("https://audio/", "")) : null;

(async () => {
  for (let run = 1; run <= RUNS; run++) {
    const { w, $, audio } = boot();
    $("#startBtn").click();
    await sleep(150);

    let n = 0;
    while (!$("#duel").hidden && n++ < 30) {
      // фіксуємо, чи ця пара перевернута — саме тут ховався баг
      const leftAlbum = $("#trackAAlbum").textContent;

      for (const side of ["A", "B"]) {
        const btn = $(`#preview${side}`);
        if (btn.hidden) continue;
        const onCard = $(`#track${side}Title`).textContent;
        audio.played = null;
        btn.click();
        await sleep(15);
        const played = nameFromUrl(audio.played);
        checked++;
        if (played !== onCard) {
          fails.push(
            `run ${run}, ${side === "A" ? "ліва" : "права"} картка: ` +
              `написано «${onCard}», заграло «${played}» ` +
              `(ліворуч ${leftAlbum})`,
          );
        }
        // натискаємо ще раз — це має зупинити, а не перемкнути на чужий трек
        btn.click();
        await sleep(10);
      }

      if ($("#trackAAlbum").textContent === w.CATALOG[1].title) flips++;
      $("#trackA").click();
      await sleep(175);
    }
  }

  console.log(`перевірено уривків: ${checked}`);
  console.log(`пар із перевернутими боками: ${flips}`);
  if (fails.length) {
    console.log(`\nПЕРЕПЛУТАНИЙ ЗВУК: ${fails.length}`);
    fails.slice(0, 12).forEach((f) => console.log("  ✗ " + f));
    console.log("\n1 FAIL");
    process.exit(1);
  }
  console.log("\nALL PASS — кожен уривок відповідає назві на своїй картці");
})();
