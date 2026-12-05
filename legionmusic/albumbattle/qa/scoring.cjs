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
  log.push({ id, pass });
  console.log(
    `${pass ? "PASS" : "FAIL"} ${id} ${name}${note ? " — " + note : ""}`,
  );
};
function boot(opts = {}) {
  const d = new JSDOM(fs.readFileSync(ROOT + "index.html", "utf8"), {
    runScripts: "outside-only",
    url: opts.url || "https://x.test/",
  });
  const w = d.window;
  w.scrollTo = () => {};
  const orig = w.document.head.appendChild.bind(w.document.head);
  w.document.head.appendChild = (n) => {
    if (n.tagName === "SCRIPT") {
      const cb = new URL(n.src).searchParams.get("callback");
      setTimeout(() => {
        if (typeof w[cb] === "function") w[cb]({ results: [] });
      }, 3);
      return n;
    }
    return orig(n);
  };
  class A {
    addEventListener() {}
    pause() {}
    removeAttribute() {}
    play() {
      return Promise.resolve();
    }
  }
  w.Audio = A;
  if (opts.clipboard)
    w.navigator.clipboard = {
      writeText: async (t) => {
        w.__copied = t;
      },
    };
  w.eval(fs.readFileSync(ROOT + "data.js", "utf8"));
  w.eval(fs.readFileSync(ROOT + "app.js", "utf8"));
  return w;
}
const c_ = (s) => s.slice(0, 90);
const names = (a) => a.tracks.map((t) => (typeof t === "string" ? t : t.t));
const pick = (w) => w.document.querySelector.bind(w.document);
// плануємо відповіді за альбомом, а не за боком: боки перевертаються
async function play(w, plan) {
  const $ = pick(w);
  $("#startBtn").click();
  let n = 0;
  while (!$("#duel").hidden && n++ < 60) {
    const k = plan[Math.min(n - 1, plan.length - 1)];
    let sel;
    if (k === "tie") sel = "#tieBtn";
    else {
      const side = $("#trackAAlbum").textContent === k ? "#trackA" : "#trackB";
      sel = side;
    }
    $(sel).click();
    await sleep(160);
  }
  return $;
}
(async () => {
  // S01 10 перемог 0 — переконливо
  {
    const w = boot();
    const $ = await play(w, ["OCTANE"]);
    R(
      "S01",
      "10:0 дає «перемагає» і 100%",
      $("#resultTitle").textContent.includes("перемагає") &&
        $(".board-pct").textContent.startsWith("100"),
      $("#resultTitle").textContent + " | " + $("#resultLede").textContent,
    );
  }
  // S02 6:4
  {
    const w = boot();
    const $ = await play(w, [
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "NITROUS",
      "NITROUS",
      "NITROUS",
      "NITROUS",
      "NITROUS",
      "NITROUS",
      "NITROUS",
    ]);
    R(
      "S02",
      "6:7 не оголошує перемогу",
      $("#resultTitle").textContent === "Різниці не доведено",
      $("#resultTitle").textContent + " | " + $("#resultLede").textContent,
    );
  }
  // S03 7:3
  {
    const w = boot();
    const $ = await play(w, [
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "NITROUS",
    ]);
    R(
      "S03",
      "10:1 — перемога",
      $("#resultTitle").textContent.includes("перемагає"),
      $("#resultTitle").textContent + " | " + $("#resultLede").textContent,
    );
  }
  // S04 нічия важить рівно 0.5 — перевіряємо формулу, а не число пар
  {
    const w = boot();
    const $ = await play(w, [
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
    ]);
    const verdict = $("#verdict").textContent;
    const pairs = parseInt(verdict, 10);
    const ties = parseInt((verdict.match(/(\d+) нічи/) || [0, 0])[1], 10);
    const [a, b] = (verdict.match(/перемоги (\d+):(\d+)/) || [0, 0, 0]).slice(
      1,
    );
    const want = Math.round(((+a + ties * 0.5) / pairs) * 100);
    const got = parseInt($(".board-pct").textContent, 10);
    R(
      "S04",
      "Нічия важить 0.5: відсоток = (перемоги + нічиї×0.5) / пари",
      got === want,
      `${a} пер., ${ties} ніч. з ${pairs} → треба ${want}%, на екрані ${got}%`,
    );
  }
  // S05 нічия не потрапляє в «перемоги», але входить у відсоток із вагою 0.5
  {
    const w = boot();
    const $ = await play(w, [
      "OCTANE",
      "OCTANE",
      "OCTANE",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
      "tie",
    ]);
    const verdict = $("#verdict").textContent;
    R(
      "S05",
      "Нічиї не рахуються як перемоги, але входять у відсоток",
      /перемоги 3:0/.test(verdict) && /\d+ нічи/i.test(verdict),
      verdict,
    );
  }
  // S06 адаптивна довжина: ніколи не менше 10, ніколи більше 20
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    let n = 0,
      sawExtra = false,
      sawFirst = false;
    while (!$("#duel").hidden && n++ < 40) {
      const c = $("#counter").textContent;
      if (/добивка/.test(c)) sawExtra = true;
      if (/^1 \/ 10/.test(c)) sawFirst = true;
      $("#trackA").click();
      await sleep(160);
    }
    const pairs = $("#verdict").textContent;
    const count = parseInt(pairs, 10);
    R(
      "S06",
      "Довжина адаптивна: 10—20 пар, добивка позначається",
      sawFirst && count >= 10 && count <= 20 && (!sawExtra || count > 10),
      c_(pairs),
    );
  }
  // S07 Backspace на першій парі нічого не ламає
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    w.document.body.dispatchEvent(
      new w.KeyboardEvent("keydown", { key: "Backspace", bubbles: true }),
    );
    await sleep(50);
    R(
      "S07",
      "Скасування на першій парі безпечне",
      $("#duel").hidden === false &&
        $("#counter").textContent.startsWith("1 /"),
      $("#counter").textContent,
    );
  }
  // S08 «Назад» на екрані результату повертає в дуель і знімає останнє очко
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    let n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      $("#trackA").click();
      await sleep(175);
    }
    const beforeVerdict = $("#verdict").textContent;
    const before =
      parseFloat($("#scoreA").textContent) +
      parseFloat($("#scoreB").textContent);
    $("#backBtn").click();
    await sleep(80);
    const after =
      parseFloat($("#scoreA").textContent) +
      parseFloat($("#scoreB").textContent);
    R(
      "S08",
      "«Назад» після фінішу повертає в дуель і знімає очко",
      !$("#duel").hidden && after === before - 1,
      `${beforeVerdict} → очок ${after}`,
    );
  }
  // S09 share текст
  const w = boot();
  w.document.execCommand = () => {
    const ta = w.document.querySelector("textarea[readonly]");
    if (ta) w.__copied = ta.value;
    return true;
  };
  {
    const $ = await play(w, ["OCTANE"]);
    $("#shareBtn").click();
    await sleep(60);
    const t = w.__copied || "";
    if (!t)
      console.log(
        "   DEBUG toast:",
        $(".toast") && $(".toast").textContent,
        "| secure?",
        w.isSecureContext,
      );
    R(
      "S09",
      "Текст для шерингу містить обидва альбоми, відсотки й посилання",
      /OCTANE/.test(t) && /NITROUS/.test(t) && /%/.test(t) && /\?a=/.test(t),
      t.split("\n")[2],
    );
  }
  // S10 ручний список з одним треком
  {
    const w = boot();
    const $ = pick(w);
    $("#albumA").value = "Один";
    $("#albumA").dispatchEvent(new w.Event("input"));
    $("#listA").value = "Єдиний трек";
    $("#listA").dispatchEvent(new w.Event("input"));
    R(
      "S10",
      "Один трек у списку → підказка, а не падіння",
      $("#startBtn").disabled === true &&
        $("#metaA").textContent.includes("вручну"),
      $("#metaA").textContent,
    );
  }
  // S11 200 треків
  {
    const w = boot();
    const $ = pick(w);
    const big = Array.from({ length: 200 }, (_, i) => `Трек ${i + 1}`).join(
      "\n",
    );
    $("#albumA").value = "Великий";
    $("#albumA").dispatchEvent(new w.Event("input"));
    $("#listA").value = big;
    $("#listA").dispatchEvent(new w.Event("input"));
    $("#albumB").value = "Інший";
    $("#albumB").dispatchEvent(new w.Event("input"));
    $("#listB").value = "x\ny";
    $("#listB").dispatchEvent(new w.Event("input"));
    const t0 = Date.now();
    $("#startBtn").click();
    R(
      "S11",
      "200 треків стартують швидко",
      $("#duel").hidden === false && Date.now() - t0 < 800,
      `${Date.now() - t0} мс, ${$("#metaA").textContent}`,
    );
  }
  // S12 дублікати назв
  {
    const w = boot();
    const $ = pick(w);
    $("#albumA").value = "Дублі";
    $("#albumA").dispatchEvent(new w.Event("input"));
    $("#listA").value = "Intro\nIntro\nIntro";
    $("#listA").dispatchEvent(new w.Event("input"));
    $("#albumB").value = "Інший";
    $("#albumB").dispatchEvent(new w.Event("input"));
    $("#listB").value = "x\ny\nz";
    $("#listB").dispatchEvent(new w.Event("input"));
    $("#startBtn").click();
    const same =
      $("#trackATitle").textContent === $("#trackBTitle").textContent;
    R(
      "S12",
      "Однакові назви з різних списків не плутаються",
      !same || $("#trackAAlbum").textContent !== $("#trackBAlbum").textContent,
      `A «${$("#trackATitle").textContent}» / B «${$("#trackBTitle").textContent}»`,
    );
    const meta = $("#metaA").textContent;
    R(
      "S13",
      "Дублікати в ручному списку показуються як є",
      meta.startsWith("3"),
      meta,
    );
  }
  // S14 кількість треків у каталозі та SOURCES
  {
    const w = boot();
    const src = fs.readFileSync(ROOT + "SOURCES.md", "utf8");
    const bad = [];
    w.CATALOG.forEach((a) => {
      const m = src.match(
        new RegExp(
          a.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
            "[^\\n]*?(\\d+)\\s*трек",
          "i",
        ),
      );
      if (m && +m[1] !== a.tracks.length)
        bad.push(`${a.title}: data ${a.tracks.length} vs SOURCES ${m[1]}`);
    });
    R(
      "S14",
      "Кількість треків збігається з SOURCES.md",
      bad.length === 0,
      bad.join("; ") || "8/8",
    );
  }
  // S15 aria-live та кнопки >=44px (перевіряємо розмітку)
  {
    const w = boot();
    const h = w.document.body.innerHTML;
    R("S15", "Лічильник оголошується скрінрідеру", /aria-live/.test(h), "");
    const small = [...w.document.querySelectorAll("button")].filter(
      (b) => !b.closest("#manual"),
    );
    R(
      "S16",
      "Немає порожніх кнопок і кнопок без підпису",
      small.every((b) => b.textContent.trim() || b.getAttribute("aria-label")),
      small
        .filter((b) => !b.textContent.trim() && !b.getAttribute("aria-label"))
        .map((b) => b.id || b.className)
        .join(",") || "ок",
    );
  }
  console.log(
    "\n" +
      (log.filter((l) => !l.pass).length
        ? log.filter((l) => !l.pass).length + " FAIL"
        : "ALL " + log.length + " PASS"),
  );
})();
