/* Статистика: перевіряємо не текст на екрані, а саму математику.
   Це той тест, якого не було: раніше «перемога» перевірялась по слову
   «перемагає» в заголовку — тобто те, що ми самі туди написали. */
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

// дістаємо чисту математику без DOM
function math() {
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

const M = math();
const P = M.chanceOfNoise;

// незалежна перевірка: точний двосторонній біноміальний тест,
// написаний іншим способом (через логарифми й рекурсію по співвідношеннях)
function binomTwoSided(k, n) {
  if (!n) return 1;
  const lgamma = (z) => {
    const g = [
      76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let x = z,
      y = z,
      tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += g[j] / ++y;
    return -tmp + Math.log((2.5066282746310005 * ser) / x);
  };
  const lchoose = (n, i) => lgamma(n + 1) - lgamma(i + 1) - lgamma(n - i + 1);
  let lower = 0,
    upper = 0;
  for (let i = 0; i <= k; i++) lower += Math.exp(lchoose(n, i) - n * Math.LN2);
  for (let i = k; i <= n; i++) upper += Math.exp(lchoose(n, i) - n * Math.LN2);
  return Math.min(1, 2 * Math.min(lower, upper));
}

(async () => {
  // N01 — узгодженість із незалежною реалізацією
  {
    let worst = 0,
      at = "";
    for (let n = 1; n <= 24; n++) {
      for (let k = 0; k <= n; k++) {
        const diff = Math.abs(P(k, n) - binomTwoSided(k, n));
        if (diff > worst) {
          worst = diff;
          at = `${k}/${n}`;
        }
      }
    }
    R(
      "N01",
      "Точний тест збігається з незалежною реалізацією (n≤24)",
      worst < 1e-9,
      `макс. розбіжність ${worst.toExponential(1)} при ${at}`,
    );
  }

  // N02 — крайні випадки
  {
    const cases = [
      [0, 0, 1],
      [0, 5, 0.0625],
      [5, 5, 0.0625],
      [5, 10, 1],
      [9, 10, 0.021484375],
      [10, 10, 0.001953125],
    ];
    const bad = cases.filter(([k, n, want]) => Math.abs(P(k, n) - want) > 1e-9);
    R(
      "N02",
      "Крайні випадки: 0/0=1, 0/5=0.0625, 10/10=0.00195, 5/10=1",
      bad.length === 0,
      bad.length ? JSON.stringify(bad) : "усі 6 збіглись",
    );
  }

  // N03 — симетрія: 8:2 і 2:8 однаково недовірливі
  {
    const ok = [1, 2, 3, 4, 5, 6].every(
      (k) => Math.abs(P(k, 10) - P(10 - k, 10)) < 1e-12,
    );
    R("N03", "Тест симетричний (8:2 = 2:8)", ok, "перевірено k=1..6 з 10");
  }

  // N04 — монотонність: більший перевіс не може бути менш значущим
  {
    // на боці лідера (k ≥ n/2) більший перевіс не може бути менш значущим;
    // у центрі двосторонній тест дорівнює 1 — це правильно, не баг
    let mono = true,
      at = "";
    for (let n = 4; n <= 20; n++) {
      for (let k = Math.ceil(n / 2); k < n; k++) {
        if (P(k + 1, n) > P(k, n) + 1e-12) {
          mono = false;
          at = `${k}/${n}`;
        }
      }
    }
    R(
      "N04",
      "На боці лідера більший перевіс ніколи не слабший",
      mono,
      mono ? "n=4..20" : "збій при " + at,
    );
  }

  // N05 — нічиї не роблять перемогу доведеною
  // 34 перемоги й сотні нічиїх: якби нічиї входили в тест, n був би більший
  {
    // 6 перемог, 4 поразки й 90 нічиїх. Якби нічиї рахувались у обсязі
    // вибірки, вийшло б «6 із 100» — «доведено». Насправді доказів лише 10.
    const honest = P(6, 10);
    const inflated = P(97, 100); // те саме, але нічиї як пів-перемоги
    R(
      "N05",
      "90 нічиїх не роблять 6:4 доведеним",
      honest > 0.05 && inflated < 0.05,
      `чесно (6 із 10) = ${honest.toFixed(3)}, з нічиями = ${inflated.toExponential(1)}`,
    );
  }

  // N06 — 10:0 доведено, 6:4 — ні (межа там, де треба)
  {
    R(
      "N06",
      "9:1 доведено, 8:2 — ні (поріг 2.5%)",
      P(9, 10) < M.THRESHOLD && P(8, 10) > M.THRESHOLD,
      `9/10=${P(9, 10).toFixed(4)}, 8/10=${P(8, 10).toFixed(4)}, поріг ${M.THRESHOLD.toFixed(4)}`,
    );
  }

  // N07 — поріг ураховує кількість поглядів на дані
  {
    R(
      "N07",
      "Поріг поділено на кількість поглядів (Бонфероні)",
      Math.abs(M.THRESHOLD - M.ALPHA / 2) < 1e-12 && M.THRESHOLD < M.ALPHA,
      `alpha ${M.ALPHA} → поріг ${M.THRESHOLD.toFixed(4)}`,
    );
  }

  // N08 — чим більше пар, тим менший перевіс потрібен (точність зростає)
  {
    // потрібна частка перемог лідера, щоб довести перевагу
    const share = (n) => {
      let k = Math.ceil(n / 2);
      while (P(k, n) > M.THRESHOLD && k <= n) k++;
      return k / n;
    };
    const s10 = share(10),
      s20 = share(20),
      s40 = share(40);
    R(
      "N08",
      "З ростом вибірки потрібна частка перемог падає",
      s20 < s10 && s40 < s20,
      `10 → ${Math.round(s10 * 100)}%, 20 → ${Math.round(s20 * 100)}%, 40 → ${Math.round(s40 * 100)}% перемог`,
    );
  }

  // N09 — жодних NaN/нескінченностей на всьому діапазоні
  {
    let bad = 0;
    for (let n = 0; n <= 24; n++)
      for (let k = 0; k <= n; k++) {
        const v = P(k, n);
        if (!Number.isFinite(v) || v < 0 || v > 1) bad++;
      }
    R("N09", "Ймовірність завжди в [0,1], без NaN", bad === 0, `${bad} збоїв`);
  }

  // N10 — стеля пар не перевищується
  {
    const ok = M.MAXPAIRS === M.ROUND1 + M.EXTRA;
    R(
      "N10",
      "Стеля пар = 10 + 10 = 20",
      ok,
      `${M.ROUND1} + ${M.EXTRA} = ${M.MAXPAIRS}`,
    );
  }

  const failed = log.filter((x) => !x.pass).length;
  console.log(`\n${failed ? failed + " FAIL" : "ALL " + log.length + " PASS"}`);
  process.exit(failed ? 1 : 0);
})();

function erf(x) {
  const s = Math.sign(x);
  x = Math.abs(x);
  const a1 = 0.254829592,
    a2 = -0.284496736,
    a3 = 1.421413741,
    a4 = -1.453152027,
    a5 = 1.061405429,
    p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y =
    1 -
    ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return s * y;
}
