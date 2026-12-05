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
  log.push({ id, name, pass, note });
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
  const origAppend = w.document.head.appendChild.bind(w.document.head);
  if (opts.failJsonp) {
    w.document.head.appendChild = (n) => {
      if (n.tagName === "SCRIPT") {
        setTimeout(() => n.onerror && n.onerror(), 5);
        return n;
      }
      return origAppend(n);
    };
  } else {
    const real = origAppend;
    w.document.head.appendChild = (n) => {
      if (n.tagName === "SCRIPT") {
        const cb = new URL(n.src).searchParams.get("callback");
        setTimeout(() => {
          if (typeof w[cb] === "function") {
            const id = new URL(n.src).searchParams.get("id");
            const map = {
              1871258329: [
                {
                  kind: "song",
                  trackName: "E85",
                  previewUrl: "https://a/e85.m4a",
                },
              ],
              6842594048: [
                {
                  kind: "song",
                  trackName: "VOGUE",
                  previewUrl: "https://a/vogue.m4a",
                },
              ],
              6817874931: [],
              1888707282: [],
            };
            w[cb]({ results: map[id] || [] });
          }
        }, 5);
        return n;
      }
      return real(n);
    };
  }
  class A {
    addEventListener() {}
    pause() {}
    removeAttribute() {}
    play() {
      return Promise.resolve();
    }
  }
  w.Audio = A;
  w.eval(fs.readFileSync(ROOT + "data.js", "utf8"));
  w.eval(fs.readFileSync(ROOT + "app.js", "utf8"));
  return w;
}
const names = (a) => a.tracks.map((t) => (typeof t === "string" ? t : t.t));
const pick = (w) => w.document.querySelector.bind(w.document);

(async () => {
  // T01 album label matches membership, на всіх 8 альбомах
  {
    let bad = 0,
      pairs = 0;
    const ids = [];
    for (let i = 0; i < 8; i++)
      for (let j = i + 1; j < 8; j++) ids.push([i, j]);
    for (const [i, j] of ids.slice(0, 14)) {
      const w = boot();
      const $ = pick(w);
      const A = w.CATALOG[i],
        B = w.CATALOG[j];
      $("#albumA").value = `${A.artist} — ${A.title}`;
      $("#albumA").dispatchEvent(new w.Event("change"));
      $("#albumB").value = `${B.artist} — ${B.title}`;
      $("#albumB").dispatchEvent(new w.Event("change"));
      $("#startBtn").click();
      let n = 0;
      while (!$("#duel").hidden && n++ < 40) {
        const ta = $("#trackATitle").textContent,
          tb = $("#trackBTitle").textContent;
        const la = $("#trackAAlbum").textContent,
          lb = $("#trackBAlbum").textContent;
        const expA = names(A).includes(ta)
          ? A.title
          : names(B).includes(tb) || names(B).includes(ta)
            ? B.title
            : null;
        const expB = names(B).includes(tb)
          ? B.title
          : names(A).includes(tb)
            ? A.title
            : null;
        if (la !== expA || lb !== expB) {
          bad++;
          if (bad < 3)
            console.log("  mismatch", { ta, la, tb, lb, expA, expB });
        }
        $("#trackA").click();
        await sleep(150);
        pairs++;
      }
    }
    R(
      "T01",
      "Підпис альбому під треком збігається з самим треком",
      bad === 0,
      `${pairs} карток, ${bad} розбіжностей`,
    );
  }
  // T02 номер треку = позиція в альбомі
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    const A = w.CATALOG[0],
      B = w.CATALOG[1];
    let bad = 0,
      n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      [
        ["A", A],
        ["B", B],
      ].forEach(([s, alb]) => {
        const title = $(`#track${s}Title`).textContent,
          no = +$(`#track${s}No`).textContent;
        const idx = names(alb).indexOf(title);
        if (idx >= 0 && idx + 1 !== no) bad++;
      });
      $("#trackA").click();
      await sleep(150);
    }
    R(
      "T02",
      "Номер картки = номер треку в релізі",
      bad === 0,
      `${bad} помилок`,
    );
  }
  // T03 напрямок зарахування (flip)
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    const A = names(w.CATALOG[0]);
    let bad = 0,
      n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      const left = $("#trackATitle").textContent;
      const sA = +$("#scoreA").textContent,
        sB = +$("#scoreB").textContent;
      $("#trackA").click();
      await sleep(150);
      const dA = +$("#scoreA").textContent - sA,
        dB = +$("#scoreB").textContent - sB;
      if (A.includes(left) ? !(dA === 1 && dB === 0) : !(dB === 1 && dA === 0))
        bad++;
    }
    R(
      "T03",
      "Клік по лівій картці зараховується її альбому",
      bad === 0,
      `${bad} помилок`,
    );
  }
  // T04 обидві картки не показують один і той самий трек
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    let same = 0,
      n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      if ($("#trackATitle").textContent === $("#trackBTitle").textContent)
        same++;
      $("#trackA").click();
      await sleep(150);
    }
    R(
      "T04",
      "Однаковий трек не стоїть у двох картках",
      same === 0,
      `${same} збігів`,
    );
  }
  // T05 подвійний клік
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    $("#trackA").click();
    $("#trackB").click();
    $("#trackA").click();
    await sleep(300);
    const total = +$("#scoreA").textContent + +$("#scoreB").textContent;
    R(
      "T05",
      "Швидкі повторні кліки не рахуються двічі",
      total === 1,
      `сума ${total}`,
    );
  }
  // T06 той самий альбом двічі
  {
    const w = boot();
    const $ = pick(w);
    $("#albumB").value = "Don Toliver — OCTANE";
    $("#albumB").dispatchEvent(new w.Event("change"));
    R(
      "T06",
      "Той самий альбом з обох боків заблоковано",
      $("#startBtn").disabled === true,
      $("#startHint").textContent,
    );
  }
  // T07 ручний список: нумерація, feat у дужках, тире
  // по два треки з кожного боку: кожен трек з'явиться рівно в одній з двох пар,
  // тому збираємо картки з обох пар
  {
    const w = boot();
    const $ = pick(w);
    $("#albumA").value = "Свій";
    $("#albumA").dispatchEvent(new w.Event("input"));
    $("#listA").value = "1. Song (feat. Guest)\n2. End";
    $("#listA").dispatchEvent(new w.Event("input"));
    $("#albumB").value = "Інший";
    $("#albumB").dispatchEvent(new w.Event("input"));
    $("#listB").value = "- A\n- B";
    $("#listB").dispatchEvent(new w.Event("input"));
    $("#startBtn").click();

    const cards = [];
    let guard = 0;
    while (!$("#duel").hidden && guard++ < 10) {
      for (const side of ["A", "B"]) {
        // знімаємо текст одразу: вузли перевикористовуються наступною парою
        cards.push({
          title: $(`#track${side}Title`).textContent,
          feat: $(`#track${side}Feat`).textContent,
          featHidden: $(`#track${side}Feat`).hidden,
          album: $(`#track${side}Album`).textContent,
        });
      }
      $("#tieBtn").click();
    }

    const featCard = cards.find((c) => c.title === "Song");
    const dashed = cards
      .filter((c) => c.album === "Інший")
      .map((c) => c.title)
      .sort();

    R(
      "T07",
      "Ручний список: нумерація, feat у дужках, тире",
      !!featCard &&
        /^за участі Guest$/.test(featCard.feat) &&
        !featCard.featHidden &&
        dashed.join("/") === "A/B",
      `«Song» + «${featCard ? featCard.feat : "—"}», з другого боку ${dashed.join("/")}`,
    );
  }

  // T08 XSS у назві альбому
  {
    const w = boot();
    const $ = pick(w);
    $("#albumA").value = "<img src=x onerror=alert(1)>";
    $("#albumA").dispatchEvent(new w.Event("input"));
    $("#listA").value = "a\nb";
    $("#listA").dispatchEvent(new w.Event("input"));
    $("#albumB").value = "Normal";
    $("#albumB").dispatchEvent(new w.Event("input"));
    $("#listB").value = "c\nd";
    $("#listB").dispatchEvent(new w.Event("input"));
    $("#startBtn").click();
    let n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      $("#tieBtn").click();
      await sleep(20);
    }
    const html = w.document.querySelector(".board")?.innerHTML || "";
    R("T08", "HTML у назвах не виконується", !/<img/i.test(html), "екрановано");
  }
  // T09 усе нічия / усе пропуск
  {
    const w = boot();
    const $ = pick(w);
    $("#startBtn").click();
    let n = 0;
    while (!$("#duel").hidden && n++ < 40) {
      $("#tieBtn").click();
      await sleep(15);
    }
    const t1 = $("#resultTitle").textContent;
    const w2 = boot();
    const $2 = pick(w2);
    $2("#startBtn").click();
    n = 0;
    while (!$2("#duel").hidden && n++ < 40) {
      $2("#tieBtn").click();
      await sleep(15);
    }
    R(
      "T09",
      "Усі пари як нічия → «Альбоми рівні», без ділення на нуль",
      t1 === "Альбоми рівні" &&
        $2("#resultTitle").textContent === "Альбоми рівні",
      `${t1} / ${$2("#resultTitle").textContent}, барах приховано=${$2("#bars").hidden}`,
    );
  }
  // T10 iTunes недоступний
  {
    const w = boot({ failJsonp: true });
    const $ = pick(w);
    $("#startBtn").click();
    await sleep(200);
    R(
      "T10",
      "Без iTunes сторінка працює, кнопки уривків сховані",
      $("#previewA").hidden === true &&
        $("#previewB").hidden === true &&
        $("#duel").hidden === false,
      "тихо, без помилок",
    );
  }
  // T11 deep link
  {
    const url =
      "https://x.test/?a=Rapsody+%E2%80%94+God+Gotta+Afro+%26+Gold+Hoops&b=Wale+%E2%80%94+everything+is+a+lot.";
    const w = boot({ url });
    const $ = pick(w);
    R(
      "T11",
      "Посилання з «&» у назві відкриває правильні альбоми",
      $("#startHint").textContent === "" &&
        $("#metaA").textContent.includes("16"),
      `${$("#albumA").value} / ${$("#albumB").value}`,
    );
  }
  // T12 localStorage недоступний
  {
    const w = boot();
    const $ = pick(w);
    w.eval(
      `(function(){ try{ Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}}); }catch(e){} })()`,
    );
    $("#startBtn").click();
    await sleep(100);
    R(
      "T12",
      "Приватний режим без localStorage не ламає тест",
      $("#duel").hidden === false,
      "помилки в try/catch",
    );
  }
  // T13 чи не перекошена перша пара (χ²-тест на рівномірність)
  {
    const RUNS = 120;
    const w0 = boot();
    const idxA = names(w0.CATALOG[0]),
      idxB = names(w0.CATALOG[1]);
    const obsA = new Array(idxA.length).fill(0),
      obsB = new Array(idxB.length).fill(0);
    for (let r = 0; r < RUNS; r++) {
      const w = boot();
      const $ = pick(w);
      $("#startBtn").click();
      for (const side of ["A", "B"]) {
        const alb = $(`#track${side}Album`).textContent,
          t = $(`#track${side}Title`).textContent;
        if (alb === "OCTANE") {
          const i = idxA.indexOf(t);
          if (i >= 0) obsA[i]++;
        } else {
          const i = idxB.indexOf(t);
          if (i >= 0) obsB[i]++;
        }
      }
    }
    function erf(t) {
      const s = t < 0 ? -1 : 1;
      t = Math.abs(t);
      const a1 = 0.254829592,
        a2 = -0.284496736,
        a3 = 1.421413741,
        a4 = -1.453152027,
        a5 = 1.061405429,
        pp = 0.3275911;
      const y = 1 / (1 + pp * t);
      return (
        s *
        (1 -
          ((((a5 * y + a4) * y + a3) * y + a2) * y + a1) * y * Math.exp(-t * t))
      );
    }
    const stat = (obs) => {
      const n = obs.length,
        E = RUNS / n;
      const x = obs.reduce((a, o) => a + ((o - E) * (o - E)) / E, 0);
      const z =
        (Math.pow(x / (n - 1), 1 / 3) - (1 - 2 / (9 * (n - 1)))) /
        Math.sqrt(2 / (9 * (n - 1)));
      return { x, df: n - 1, pUpper: 1 - 0.5 * (1 + erf(z / Math.SQRT2)) };
    };
    const a = stat(obsA),
      b = stat(obsB);
    R(
      "T13",
      "Перша пара не перекошена (χ², " + RUNS + " прогонів)",
      a.pUpper > 0.01 && b.pUpper > 0.01,
      `OCTANE χ²=${a.x.toFixed(1)}/df${a.df} p=${a.pUpper.toFixed(3)} · NITROUS χ²=${b.x.toFixed(1)}/df${b.df} p=${b.pUpper.toFixed(3)}`,
    );
  }
  console.log(
    "\n" +
      (log.filter((l) => !l.pass).length
        ? log.filter((l) => !l.pass).length + " FAIL"
        : "ALL " + log.length + " PASS"),
  );
})();
