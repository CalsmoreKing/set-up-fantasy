/* Стан, посилання і дрібні сценарії: undo на екрані результату, «Ще раз»,
   ?a= з невідомим альбомом, порожній треклист, localStorage. */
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

function boot(url) {
  const dom = new JSDOM(fs.readFileSync(ROOT + "index.html", "utf8"), {
    runScripts: "outside-only",
    url: url || "https://x.test/",
  });
  const w = dom.window;
  w.scrollTo = () => {};
  const orig = w.document.head.appendChild.bind(w.document.head);
  w.document.head.appendChild = (node) => {
    if (node.tagName === "SCRIPT") {
      const cb = new URL(node.src).searchParams.get("callback");
      setTimeout(() => {
        if (typeof w[cb] === "function") w[cb]({ results: [] });
      }, 3);
      return node;
    }
    return orig(node);
  };
  class FakeAudio {
    addEventListener() {}
    pause() {}
    removeAttribute() {}
    play() {
      return Promise.resolve();
    }
  }
  w.Audio = FakeAudio;
  w.eval(fs.readFileSync(ROOT + "data.js", "utf8"));
  w.eval(fs.readFileSync(ROOT + "app.js", "utf8"));
  return w;
}

async function playOut(w, side = "#trackA") {
  const $ = (s) => w.document.querySelector(s);
  $("#startBtn").click();
  let n = 0;
  while (!$("#duel").hidden && n++ < 60) {
    $(side).click();
    await sleep(175);
  }
  return $;
}

(async () => {
  // 1. undo після фінішу повертає в дуель і знімає очко
  {
    const w = boot();
    const $ = await playOut(w);
    const before = $("#verdict").textContent;
    $("#backBtn").click();
    await sleep(80);
    const scores =
      Number($("#scoreA").textContent) + Number($("#scoreB").textContent);
    R(
      "N01",
      "Назад з екрана результату повертає в дуель",
      !$("#duel").hidden && $("#result").hidden,
      `${before} → очок ${scores}`,
    );
  }

  // 2. після «Ще раз» новий тест стартує з чистого аркуша
  {
    const w = boot();
    const $ = await playOut(w);
    $("#againBtn").click();
    await sleep(60);
    const reset =
      $("#duel").hidden &&
      !$("#start").hidden &&
      $("#scoreA").textContent === "0" &&
      $("#scoreB").textContent === "0";
    $("#startBtn").click();
    await sleep(60);
    R(
      "N02",
      "«Ще раз» скидає рахунок і починає з 1 / 10",
      reset && $("#counter").textContent === "1 / 10",
      $("#counter").textContent,
    );
  }

  // 3. ?a= з невідомим альбомом
  {
    const w = boot("https://x.test/?a=Nope&b=Don+Toliver+%E2%80%94+OCTANE");
    const $ = (s) => w.document.querySelector(s);
    R(
      "N03",
      "Невідомий ?a= не ламає сторінку, а просить вставити треки",
      $("#startBtn").disabled === true &&
        /вручну/.test($("#metaA").textContent),
      `«${$("#metaA").textContent}»`,
    );
  }

  // 4. ?a= і ?b= — той самий альбом
  {
    const w = boot(
      "https://x.test/?a=Don+Toliver+%E2%80%94+OCTANE&b=Don+Toliver+%E2%80%94+OCTANE",
    );
    const $ = (s) => w.document.querySelector(s);
    R(
      "N04",
      "Однакові ?a= і ?b= блокують старт",
      $("#startBtn").disabled === true &&
        /самий альбом/.test($("#startHint").textContent),
      $("#startHint").textContent.trim(),
    );
  }

  // 5. порожній ручний список + порожній каталог
  {
    const w = boot();
    const $ = (s) => w.document.querySelector(s);
    $("#albumA").value = "";
    $("#listA").value = "";
    $("#albumB").value = "";
    $("#listB").value = "";
    $("#albumA").dispatchEvent(new w.Event("input"));
    R(
      "N05",
      "Порожні поля — кнопка старту вимкнена, підказка є",
      $("#startBtn").disabled === true &&
        $("#startHint").textContent.trim() !== "",
      $("#startHint").textContent.trim(),
    );
  }

  // 6. вибір альбомів переживає перезавантаження
  {
    const w = boot();
    const $ = (s) => w.document.querySelector(s);
    $("#albumB").value = "Kanye West — BULLY";
    $("#albumB").dispatchEvent(new w.Event("change"));
    const saved = w.localStorage.getItem("duel");
    R(
      "N06",
      "Вибір альбомів зберігається в localStorage",
      !!saved && /BULLY/.test(saved),
      saved ? "ok" : "нічого",
    );
  }

  // 7. назад на першій парі — кнопка неактивна
  {
    const w = boot();
    const $ = (s) => w.document.querySelector(s);
    $("#startBtn").click();
    R(
      "N07",
      "Кнопки «Нічия» й «Далі» прибрані, лишилась жовта «Обидва однакові»",
      !$("#skipBtn") &&
        !$("#undoBtn") &&
        !!$("#tieBtn") &&
        $("#tieBtn").classList.contains("btn-tie"),
      $("#tieBtn").textContent.trim(),
    );
  }

  // 8. швидкий Backspace не ламає лічильник
  {
    const w = boot();
    const $ = (s) => w.document.querySelector(s);
    $("#startBtn").click();
    for (let i = 0; i < 5; i++) {
      w.document.body.dispatchEvent(
        new w.KeyboardEvent("keydown", { key: "Backspace", bubbles: true }),
      );
    }
    await sleep(60);
    R(
      "N08",
      "Backspace на початку не робить крок -1",
      $("#counter").textContent.startsWith("1 /"),
      $("#counter").textContent,
    );
  }

  console.log(
    "\n" +
      (log.filter((l) => !l.pass).length
        ? log.filter((l) => !l.pass).length + " FAIL"
        : "ALL " + log.length + " PASS"),
  );
})();
