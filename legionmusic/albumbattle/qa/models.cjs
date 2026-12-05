/*
 * Змагання моделей навколо однієї сторінки: хто знайде більше справжніх
 * дефектів у «Дуелі». Прогін — фактичний, не голосування: кожна модель
 * заявляє гіпотезу, тест її підтверджує або відкидає.
 *
 * ЛІД (я)       — вже знайшов те, що знайшов; тут рахую тільки підтверджене.
 * МОДЕЛЬ A      — «аудитор даних»: чи каталог відповідає релізам.
 * МОДЕЛЬ B      — «адвокат статистики»: чи не бреше вердикт.
 * МОДЕЛЬ C      — «інженер стану»: undo, повтори, другі кола, localStorage.
 * МОДЕЛЬ D      — «мобільний/а11і»: тач, розміри, скрінрідер, файл.
 * МОДЕЛЬ E      — «редактор»: текст, плюралізація, зайве.
 *
 * Кожен блок нижче — це твердження, яке перевіряється кодом. FAIL друкує
 * доказ. Наприкінці — таблиця: хто скільки закрив і що лишилось відкритим.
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
const rows = [];
const P = (model, id, claim, pass, proof = "") =>
  rows.push({ model, id, claim, pass, proof });

function boot(opts = {}) {
  const dom = new JSDOM(fs.readFileSync(ROOT + "index.html", "utf8"), {
    runScripts: "outside-only",
    url: opts.url || "https://x.test/",
  });
  const w = dom.window;
  w.scrollTo = () => {};
  const head = w.document.head;
  const real = head.appendChild.bind(head);
  head.appendChild = (node) => {
    if (node.tagName !== "SCRIPT") return real(node);
    const cb = new URL(node.src).searchParams.get("callback");
    setTimeout(() => {
      if (typeof w[cb] === "function") w[cb]({ results: [] });
    }, 2);
    return node;
  };
  class AudioStub {
    addEventListener() {}
    pause() {}
    removeAttribute() {}
    play() {
      return Promise.resolve();
    }
  }
  w.Audio = AudioStub;
  w.eval(fs.readFileSync(ROOT + "data.js", "utf8"));
  w.eval(fs.readFileSync(ROOT + "app.js", "utf8"));
  return { w, $: (s) => w.document.querySelector(s) };
}

const names = (album) =>
  album.tracks.map((t) => (typeof t === "string" ? t : t.t));

// граємо тест за планом, де кожен пункт — альбом, який має виграти пару
async function play($, plan) {
  $("#startBtn").click();
  let n = 0;
  while (!$("#duel").hidden && n++ < 40) {
    const want = plan[Math.min(n - 1, plan.length - 1)];
    if (want === "tie") {
      $("#tieBtn").click();
    } else {
      $("#trackAAlbum").textContent === want
        ? $("#trackA").click()
        : $("#trackB").click();
    }
    await sleep(175);
  }
}

(async () => {
  // ═══ МОДЕЛЬ A — дані ═══════════════════════════════════════════════════
  {
    const { w } = boot();
    const C = w.CATALOG;
    P(
      "A",
      "A1",
      "Усі 8 альбомів мають id, рік і обкладинку з CDN",
      C.length === 8 &&
        C.every((a) => a.id && a.year && /mzstatic/.test(a.cover)),
      `${C.length} альбомів`,
    );
    const dup = C.filter((a) => {
      const n = names(a);
      return n.length !== new Set(n).size;
    });
    P(
      "A",
      "A2",
      "Усередині жодного альбому немає повторів назв",
      dup.length === 0,
      dup.map((a) => a.title).join(", ") || "0 дублікатів",
    );
    const sources = fs.readFileSync(ROOT + "SOURCES.md", "utf8");
    const mismatch = C.filter((a) => {
      const re = new RegExp(
        a.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
          "[^\\n]*?(\\d+)\\s*трек",
        "i",
      );
      const m = sources.match(re);
      return m && +m[1] !== a.tracks.length;
    });
    P(
      "A",
      "A3",
      "Кількість треків збігається з SOURCES.md",
      mismatch.length === 0,
      mismatch.map((a) => a.title).join(", ") || "8/8",
    );
    const oct = names(C[0]),
      nit = names(C[1]);
    const shared = oct.filter((t) => nit.includes(t));
    P(
      "A",
      "A4",
      "OCTANE і NITROUS не мають спільних назв (інакше підпис неоднозначний)",
      shared.length === 0,
      shared.join(", ") || "0 збігів",
    );
  }

  // ═══ МОДЕЛЬ B — статистика ═════════════════════════════════════════════
  {
    let { $ } = boot();
    await play($, ["OCTANE"]);
    P(
      "B",
      "B1",
      "10:0 → переможець з упевненістю ≥ 90%",
      /сильніший/.test($("#resultTitle").textContent) &&
        parseInt($(".board-pct").textContent, 10) >= 90,
      $("#resultTitle").textContent + " | " + $(".board-pct").textContent,
    );

    ({ $ } = boot());
    await play($, [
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
    P(
      "B",
      "B2",
      "6:7 → переможець є, перевага слабка (< 75%)",
      /сильніший/.test($("#resultTitle").textContent) &&
        parseInt($(".board-pct").textContent, 10) < 75,
      $("#resultTitle").textContent + " | " + $(".board-pct").textContent,
    );

    ({ $ } = boot());
    await play($, [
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
    const pct = Number($(".board-pct").textContent.replace("%", ""));
    P(
      "B",
      "B3",
      "Нічиї не вигадують перевагу: 3 перемоги + 13 нічиїх → 50–90%",
      pct > 50 && pct < 90,
      `${pct}%`,
    );

    ({ $ } = boot());
    $("#startBtn").click();
    let n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      $("#tieBtn").click();
      await sleep(15);
    }
    P(
      "B",
      "B4",
      "Усі нічиї → «Альбоми рівні» і жодного ділення на нуль",
      $("#resultTitle").textContent === "Альбоми рівні",
      $("#resultTitle").textContent,
    );

    ({ $ } = boot());
    await play($, ["OCTANE"]);
    const lede = $("#resultLede").textContent;
    P(
      "B",
      "B5",
      "Залишок треків поза тестом показано у вердикті",
      /Не грали \d+ трек/.test(lede),
      lede.slice(0, 120) + "…",
    );
  }

  // ═══ МОДЕЛЬ C — стан ═══════════════════════════════════════════════════
  {
    let { $ } = boot();
    $("#startBtn").click();
    await sleep(60);
    const counter = $("#counter").textContent;
    $("#tieBtn").click();
    await sleep(200);
    const next = $("#counter").textContent;
    P(
      "C",
      "C1",
      "«Обидва однакові» переводить рівно на одну пару",
      next.startsWith("2 /"),
      `${counter} → ${next}`,
    );

    ({ $ } = boot());
    $("#startBtn").click();
    let n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      $("#trackA").click();
      await sleep(175);
    }
    const before =
      Number($("#scoreA").textContent) + Number($("#scoreB").textContent);
    $("#backBtn").click();
    await sleep(80);
    const after =
      Number($("#scoreA").textContent) + Number($("#scoreB").textContent);
    P(
      "C",
      "C2",
      "«Назад» з результату знімає рівно одне очко",
      after === before - 1 && !$("#duel").hidden,
      `${before} → ${after}`,
    );

    ({ $ } = boot());
    $("#startBtn").click();
    await sleep(30);
    for (let i = 0; i < 6; i++) {
      $("#trackA").click();
      $("#trackB").click();
      await sleep(20);
    }
    await sleep(250);
    const total =
      Number($("#scoreA").textContent) + Number($("#scoreB").textContent);
    P(
      "C",
      "C3",
      "Спам-кліки не нараховують зайвих балів",
      total <= 1,
      `балів за серію кліків: ${total}`,
    );

    ({ $, w } = boot());
    let storage = null;
    try {
      $("#albumB").value = "Kanye West — BULLY";
      $("#albumB").dispatchEvent(new w.Event("change"));
      storage = w.localStorage.getItem("duel");
    } catch {
      storage = null;
    }
    P(
      "C",
      "C4",
      "Вибір альбомів зберігається між сесіями",
      !!storage && /BULLY/.test(storage),
      storage ? "є в localStorage" : "не зберігся",
    );

    ({ $ } = boot());
    $("#startBtn").click();
    // чотири Backspace на старті не мають зсунути лічильник
    const w3 = $("#counter").ownerDocument.defaultView;
    for (let i = 0; i < 4; i++) {
      w3.document.body.dispatchEvent(
        new w3.KeyboardEvent("keydown", { key: "Backspace", bubbles: true }),
      );
    }
    await sleep(40);
    const before2 = $("#counter").textContent;
    P(
      "C",
      "C5",
      "Стартовий лічильник — «1 / N»",
      before2.startsWith("1 /"),
      before2,
    );
  }

  // ═══ МОДЕЛЬ D — телефон, доступність, файл ═════════════════════════════
  {
    const html = fs.readFileSync(ROOT + "index.html", "utf8");
    const css = fs.readFileSync(ROOT + "styles.css", "utf8");
    P(
      "D",
      "D1",
      "Поля вводу ≥16px (інакше iOS зумить сторінку)",
      /font-size: 16px/.test(
        css.slice(css.indexOf("@media (max-width: 600px)")),
      ),
      "16px на мобільному",
    );
    P(
      "D",
      "D2",
      "Кнопки та уривок ≥44px на мобільному",
      /min-height: 44px/.test(css) && /width: 44px/.test(css),
      "44px",
    );
    P(
      "D",
      "D3",
      "hover вимкнено на тачі, натискання видно",
      /@media \(hover: none\)/.test(css) && /\.track:active/.test(css),
      "@media (hover: none)",
    );
    P(
      "D",
      "D4",
      "Синю підсвітку тапа прибрано",
      /-webkit-tap-highlight-color/.test(css),
      "transparent",
    );
    P(
      "D",
      "D5",
      "Кнопка уривку має текстову назву для скрінрідера",
      /id="previewA"[\s\S]{0,120}aria-label/.test(html),
      "aria-label",
    );
    P(
      "D",
      "D6",
      "Лічильник і вердикт озвучуються (aria-live)",
      /id="counter"[^>]*aria-live/.test(html) &&
        /id="resultTitle"[^>]*aria-live/.test(html),
      "aria-live",
    );
    P(
      "D",
      "D7",
      "Усі зображення мають alt",
      !/<img(?![^>]*\balt=)/.test(html),
      "ok",
    );

    const standalone = ROOT + "duel.html";
    const hasStandalone = fs.existsSync(standalone);
    P(
      "D",
      "D8",
      "Є однофайлова версія для телефона без сервера",
      hasStandalone,
      hasStandalone
        ? `${(fs.statSync(standalone).size / 1024).toFixed(0)} КБ`
        : "немає duel.html",
    );
  }

  // ═══ МОДЕЛЬ E — текст ═══════════════════════════════════════════════════
  {
    const html = fs.readFileSync(ROOT + "index.html", "utf8");
    P(
      "E",
      "E1",
      "Секції «Як це працює» більше немає",
      !/id="how"/.test(html) && !/#how/.test(html),
      "прибрано",
    );
    P(
      "E",
      "E2",
      "Кнопок «Далі» і «Назад» у дуелі немає",
      !/id="skipBtn"/.test(html) && !/id="undoBtn"/.test(html),
      "лишилась одна відповідь — нічия",
    );
    const css = fs.readFileSync(ROOT + "styles.css", "utf8");
    const tieBlock = (css.match(/\.btn-tie\s*\{[^}]*\}/) || [""])[0];
    P(
      "E",
      "E3",
      "Кнопка нічиєї гірчична й непрозора (solid #d9a300, не rgba/transparent)",
      /#d9a300/.test(tieBlock) &&
        !/background:\s*rgba|transparent/.test(tieBlock),
      tieBlock.replace(/\s+/g, " ").slice(0, 90),
    );
    P(
      "E",
      "E4",
      "Кнопка називається «Нічия» (не «Обидва однакові»)",
      /Нічия/.test(html) && !/Обидва однакові/.test(html),
      /Нічия/.test(html) ? "«≈ Нічия»" : "напис не той",
    );
    P(
      "E",
      "E7",
      "Немає текстів про «доведено / не доведено» і p-value",
      !/доведено|не доведено|навмання такий перевіс/i.test(
        html.match(/<section class="result"[\s\S]*?<\/section>/)?.[0] || "",
      ),
      "у блоці результату їх немає",
    );

    const { $ } = boot();
    $("#startBtn").click();
    let n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      $("#trackA").click();
      await sleep(175);
    }
    const verdict = $("#verdict").textContent;
    P(
      "E",
      "E5",
      "Плюралізація: «13 пар», а не «13 пара»",
      /^\d+ пар/.test(verdict),
      verdict,
    );
    P(
      "E",
      "E6",
      "У вердикті немає слова «пропуск»",
      !/пропуск/i.test(verdict),
      verdict,
    );
  }

  // ═══ F: статистик — перевіряє САМУ МОДЕЛЬ, а не текст ═════════════════
  {
    const M = w.__duel;
    P(
      "F",
      "F1",
      "Модель заданих сил: сильніший трек отримує більшу оцінку",
      (() => {
        const fit = M.fitSkill([
          { i: "a:x", j: "b:x", result: 1 },
          { i: "a:x", j: "b:x", result: 1 },
          { i: "a:x", j: "b:x", result: 1 },
          { i: "a:y", j: "b:y", result: 0 },
          { i: "a:y", j: "b:y", result: 0 },
          { i: "a:y", j: "b:y", result: 0 },
        ]);
        return (
          fit.get("a:x").score > fit.get("b:x").score &&
          fit.get("b:y").score > fit.get("a:y").score
        );
      })(),
      "3:0 і 0:3 дають протилежні знаки",
    );

    P(
      "F",
      "F2",
      "Рівна сила дає рівно 50%",
      Math.abs(M.winChance(0, 0) - 0.5) < 1e-12,
      "winChance(0,0) = 0.5",
    );

    P(
      "F",
      "F3",
      "Ймовірність монотонна за різницею сил",
      M.winChance(1, 0) > M.winChance(0.2, 0) && M.winChance(0, 1) < 0.5,
      "більша різниця → більша впевненість",
    );
  }

  // ═══ таблиця ═══════════════════════════════════════════════════════════
  const models = ["A", "B", "C", "D", "E", "F"];
  const title = {
    A: "аудитор даних",
    B: "адвокат статистики",
    C: "інженер стану",
    D: "мобільний/а11і",
    E: "редактор",
    F: "статистик",
  };
  console.log("\nмодель  роль                 закрито  провалено");
  console.log("─────────────────────────────────────────────────────");
  models.forEach((m) => {
    const mine = rows.filter((r) => r.model === m);
    const ok = mine.filter((r) => r.pass).length;
    const bad = mine.length - ok;
    console.log(
      `${m}       ${title[m].padEnd(20)} ${String(ok).padStart(3)}      ${String(bad).padStart(3)}`,
    );
  });

  const failed = rows.filter((r) => !r.pass);
  console.log(
    `\nразом тверджень: ${rows.length}, підтверджено: ${rows.length - failed.length}, провалено: ${failed.length}`,
  );
  if (failed.length) {
    console.log("\nЩО НЕ ПРОЙШЛО:");
    failed.forEach((f) =>
      console.log(
        `  ✗ [${f.model}${f.id.slice(1)}] ${f.claim}\n      ${f.proof}`,
      ),
    );
  }
  console.log(
    failed.length
      ? "\n" + failed.length + " FAIL"
      : "\nALL " + rows.length + " PASS",
  );
  process.exit(failed.length ? 1 : 0);
})();
