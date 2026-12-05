/* Головний тест методу: чи справді модель визначає сильніший альбом.
   Перевіряємо не текст на екрані, а якість оцінки: чи відтворює модель
   ЗАДАНІ сили треків, чи хибно «перемагає» при рівних альбомах, і чи зростає
   точність із кількістю пар. */
const ROOT = require("path").join(__dirname, "..") + "/";
const fs = require("fs");
let JSDOM;
try {
  ({ JSDOM } = require("jsdom"));
} catch {
  ({ JSDOM } = require("/home/user/set-up-fantasy/node_modules/jsdom"));
}
const log = [];
const R = (id, name, pass, note = "") => {
  log.push({ id, pass });
  console.log(
    `${pass ? "PASS" : "FAIL"} ${id} ${name}${note ? " — " + note : ""}`,
  );
};

function model() {
  const d = new JSDOM(fs.readFileSync(ROOT + "index.html", "utf8"), {
    runScripts: "outside-only",
    url: "https://x.test/",
  });
  const w = d.window;
  w.scrollTo = () => {};
  w.eval(fs.readFileSync(ROOT + "data.js", "utf8"));
  w.eval(fs.readFileSync(ROOT + "app.js", "utf8"));
  return w.__duel;
}
const M = model();

// генеруємо пари за справжніми силами; повертаємо спостереження
function simulate(truth, perTrack, rng = Math.random) {
  const ids = Object.keys(truth);
  const obs = [];
  for (let k = 0; k < perTrack; k++) {
    const i = ids[Math.floor(rng() * ids.length)];
    let j = ids[Math.floor(rng() * ids.length)];
    if (i === j) j = ids[(ids.indexOf(i) + 1) % ids.length];
    const p = 1 / (1 + Math.exp(truth[j] - truth[i]));
    obs.push({ i, j, result: rng() < p ? 1 : 0 });
  }
  return obs;
}
const meanOf = (skills, prefix) => {
  const v = [...skills.entries()]
    .filter(([k, s]) => k.startsWith(prefix) && s.seen > 0)
    .map(([, s]) => s.score);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
};

// ── B01: модель відтворює задані сили на чистій вибірці
{
  const truth = { "a:1": 1.0, "a:2": 0.3, "b:1": -0.3, "b:2": -1.0 };
  const obs = [];
  const ids = Object.keys(truth);
  for (const i of ids) {
    for (const j of ids) {
      if (i === j) continue;
      const p = 1 / (1 + Math.exp(truth[j] - truth[i]));
      const n = Math.round(p * 400);
      for (let k = 0; k < n; k++) obs.push({ i, j, result: 1 });
      for (let k = 0; k < 400 - n; k++) obs.push({ i, j, result: 0 });
    }
  }
  const fit = M.fitSkill(obs);
  const err =
    ids.reduce((s, k) => s + Math.abs(fit.get(k).score - truth[k]), 0) / 4;
  const orderOk =
    [...ids].sort((x, y) => fit.get(y).score - fit.get(x).score).join() ===
    [...ids].sort((x, y) => truth[y] - truth[x]).join();
  R(
    "B01",
    "Модель відтворює задані сили (MAE < 0.05, порядок точний)",
    err < 0.05 && orderOk,
    `MAE ${err.toFixed(3)}, порядок ${orderOk ? "точний" : "хибний"}`,
  );
}

// ── B02: рівні альбоми не дають фальшивої переваги
{
  const truth = {
    "a:1": 0.5,
    "a:2": -0.5,
    "b:1": 0.5,
    "b:2": -0.5,
  };
  let wrong = 0;
  const N = 200;
  for (let r = 0; r < N; r++) {
    const fit = M.fitSkill(simulate(truth, 40));
    const p = M.winChance(meanOf(fit, "a:"), meanOf(fit, "b:"));
    if (Math.max(p, 1 - p) >= 0.95) wrong++;
  }
  R(
    "B02",
    "При рівних альбомах «впевнена перемога» трапляється рідко (< 15%)",
    wrong / N < 0.15,
    `${((wrong / N) * 100).toFixed(0)}% з ${N} прогонів`,
  );
}

// ── B03: явна перевага визначається правильно
{
  const truth = {
    "a:1": 1.2,
    "a:2": 0.8,
    "b:1": -0.8,
    "b:2": -1.2,
  };
  let right = 0;
  const N = 100;
  for (let r = 0; r < N; r++) {
    const fit = M.fitSkill(simulate(truth, 40));
    if (meanOf(fit, "a:") > meanOf(fit, "b:")) right++;
  }
  R(
    "B03",
    "Сильний альбом названо переможцем у ≥ 99% прогонів",
    right / N >= 0.99,
    `${right}/${N}`,
  );
}

// ── B04: точність зростає з кількістю пар
{
  const truth = { "a:1": 0.6, "a:2": 0.2, "b:1": -0.2, "b:2": -0.6 };
  const errAt = (per) => {
    let err = 0;
    const N = 60;
    for (let r = 0; r < N; r++) {
      const fit = M.fitSkill(simulate(truth, per));
      for (const k of Object.keys(truth)) {
        err += Math.abs(fit.get(k).score - truth[k]);
      }
    }
    return err / (N * 4);
  };
  const e10 = errAt(10);
  const e40 = errAt(40);
  R(
    "B04",
    "Більше пар → точніша оцінка сили",
    e40 < e10,
    `MAE: 10 пар ${e10.toFixed(3)} → 40 пар ${e40.toFixed(3)}`,
  );
}

// ── B05: 13:3 дає того ж переможця, що й підрахунок перемог
{
  const obs = [];
  for (let k = 0; k < 13; k++) obs.push({ i: "a:x", j: "b:x", result: 1 });
  for (let k = 0; k < 3; k++) obs.push({ i: "a:x", j: "b:x", result: 0 });
  const fit = M.fitSkill(obs);
  const p = M.winChance(fit.get("a:x").score, fit.get("b:x").score);
  R(
    "B05",
    "13:3 дає переможця A з ймовірністю ≥ 75%",
    p >= 0.75,
    `${(p * 100).toFixed(1)}%`,
  );
}

// ── B06: нічиї не перетворюються на перемогу
{
  const obs = [];
  for (let k = 0; k < 10; k++) obs.push({ i: "a:x", j: "b:x", result: 0.5 });
  const fit = M.fitSkill(obs);
  const p = M.winChance(fit.get("a:x").score, fit.get("b:x").score);
  R(
    "B06",
    "10 нічиїх поспіль → 50%, без вигаданої переваги",
    Math.abs(p - 0.5) < 0.05,
    `${(p * 100).toFixed(1)}%`,
  );
}

// ── B07: модель стійка до «одного дивака» (трек виграв усі ігри)
{
  const obs = [];
  // 9 треків по 5 ігор, один виграв 5 з 5
  for (let t = 0; t < 9; t++) {
    for (let k = 0; k < 5; k++) {
      obs.push({
        i: "a:t" + t,
        j: "b:u" + t,
        result: (t + k) % 2,
      });
    }
  }
  for (let k = 0; k < 5; k++) obs.push({ i: "a:hero", j: "b:u0", result: 1 });
  const fit = M.fitSkill(obs);
  const hero = fit.get("a:hero");
  R(
    "B07",
    "Трек 5:0 не отримує нескінченної сили (є скінченне число)",
    !!hero && Number.isFinite(hero.score) && Math.abs(hero.score) < 20,
    hero ? `сила ${hero.score.toFixed(2)}` : "немає оцінки",
  );
}

// ── B08: порядок треків відтворюється (це те, для чого рейтинг існує)
{
  const truth = {
    "a:top": 1.5,
    "a:mid": 0.5,
    "b:mid": -0.5,
    "b:low": -1.5,
  };
  let ok = 0;
  const N = 60;
  for (let r = 0; r < N; r++) {
    const fit = M.fitSkill(simulate(truth, 60));
    const got = Object.keys(truth).sort(
      (x, y) => fit.get(y).score - fit.get(x).score,
    );
    if (
      got.join() ===
      Object.keys(truth)
        .sort((x, y) => truth[y] - truth[x])
        .join()
    )
      ok++;
  }
  R(
    "B08",
    "Рейтинг треків відтворює справжній порядок (≥ 90%)",
    ok / N >= 0.9,
    `${ok}/${N}`,
  );
}

// ── B09: немає NaN на вироджених даних
{
  const cases = [
    [],
    [{ i: "a", j: "b", result: 1 }],
    [{ i: "a", j: "b", result: 0.5 }],
    [
      { i: "a", j: "b", result: 1 },
      { i: "a", j: "b", result: 1 },
    ],
  ];
  let bad = 0;
  for (const obs of cases) {
    const fit = M.fitSkill(obs);
    for (const [, v] of fit) {
      if (!Number.isFinite(v.score)) bad++;
    }
  }
  R("B09", "Вироджені дані не дають NaN", bad === 0, `${bad} збоїв`);
}

// ── B10: два альбоми однакової сили, але різні треки — не «перемога»
{
  const truth = { "a:1": 0.0, "b:1": 0.0 };
  let wrong = 0;
  for (let r = 0; r < 100; r++) {
    const fit = M.fitSkill(simulate(truth, 30));
    const p = M.winChance(fit.get("a:1").score, fit.get("b:1").score);
    if (Math.max(p, 1 - p) > 0.9) wrong++;
  }
  R(
    "B10",
    "Один трек проти одного, рівні сили → перевага не вигадується",
    wrong / 100 < 0.1,
    `${wrong}/100`,
  );
}

const failed = log.filter((x) => !x.pass).length;
console.log(`\n${failed ? failed + " FAIL" : "ALL " + log.length + " PASS"}`);
process.exit(failed ? 1 : 0);
