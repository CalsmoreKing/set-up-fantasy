/* Дуель — логіка тесту.
   Парні порівняння: обидва альбоми дають однакову кількість різних
   треків, порядок перемішаний, боки випадкові. Далі раунд переможців
   і перевірка, чи перевіс не випадковий. */

(() => {
  "use strict";

  // Скільки пар питати: перше коло, далі добивка по 10, поки не вистачить
  // упевненості або не скінчиться стеля.
  const ROUND1 = 10;
  const EXTRA = 10;
  const MAXPAIRS = ROUND1 + EXTRA; // 20
  const PICK_MS = 140; // тривалість підсвітки вибору
  const TIE_WEIGHT = 0.5; // нічия у «рахунку очок» на екрані дуелі
  // Наскільки впевнено треба знати переможця, щоб спинитись: 0.9 — «з
  // ймовірністю 90% цей альбом справді сильніший». Це оцінка сили, а не
  // перевірка гіпотези, тому й спиняємось на впевненості, а не на p-value.
  const CONFIDENT = 0.9;

  const $ = (s) => document.querySelector(s);
  const el = {
    albumA: $("#albumA"),
    albumB: $("#albumB"),
    metaA: $("#metaA"),
    metaB: $("#metaB"),
    coverA: $("#coverA"),
    coverB: $("#coverB"),
    startBtn: $("#startBtn"),
    swapBtn: $("#swapBtn"),
    startHint: $("#startHint"),
    listA: $("#listA"),
    listB: $("#listB"),
    duel: $("#duel"),
    result: $("#result"),
    duelNameA: $("#duelNameA"),
    duelNameB: $("#duelNameB"),
    scoreA: $("#scoreA"),
    scoreB: $("#scoreB"),
    progress: $("#progress"),
    progressFill: $("#progressFill"),
    counter: $("#counter"),
    trackA: $("#trackA"),
    trackB: $("#trackB"),
    trackANo: $("#trackANo"),
    trackBNo: $("#trackBNo"),
    trackATitle: $("#trackATitle"),
    trackBTitle: $("#trackBTitle"),
    trackAFeat: $("#trackAFeat"),
    trackBFeat: $("#trackBFeat"),
    trackAAlbum: $("#trackAAlbum"),
    trackBAlbum: $("#trackBAlbum"),
    coverTrackA: $("#coverTrackA"),
    coverTrackB: $("#coverTrackB"),
    previewA: $("#previewA"),
    previewB: $("#previewB"),
    tieBtn: $("#tieBtn"),
    resultTitle: $("#resultTitle"),
    resultLede: $("#resultLede"),
    bars: $("#bars"),
    verdict: $("#verdict"),
    pairLog: $("#pairLog"),
    shareBtn: $("#shareBtn"),
    againBtn: $("#againBtn"),
    backBtn: $("#backBtn"),
  };

  const state = {
    a: null,
    b: null,
    pairs: [],
    step: 0,
    picks: [],
    startedAt: 0,
    previews: { a: {}, b: {} },
    loaded: { a: false, b: false },
  };

  /* ── дрібні хелпери ──────────────────────── */

  const shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  // «Don Toliver — OCTANE» і «don toliver octane» мають збігатися
  const norm = (s) =>
    (s || "")
      .toLowerCase()
      .replace(/[’'`]/g, "")
      .replace(/[^\p{L}\p{N}$]+/gu, " ")
      .trim();

  const nameOf = (t) => (typeof t === "string" ? t : t.t);
  const featOf = (t) => (typeof t === "string" ? "" : t.f || "");

  const findAlbum = (query) => {
    const q = norm(query);
    if (!q) return null;
    const list = window.CATALOG || [];
    return (
      list.find((x) => norm(`${x.artist} ${x.title}`) === q) ||
      list.find((x) => norm(x.title) === q) ||
      list.find(
        (x) => q.length > 3 && norm(`${x.artist} ${x.title}`).includes(q),
      ) ||
      list.find((x) => q.length > 3 && norm(x.title).includes(q)) ||
      null
    );
  };

  const parseList = (text) => {
    let lines = text
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
    const numbered = lines.every((t) => /^\d+[.)]?\s+/.test(t));
    if (numbered) lines = lines.map((t) => t.replace(/^\d+[.)]?\s+/, ""));
    return lines.map((t) => {
      const clean = t.replace(/^[-–—•]\s*/, "");
      const m = clean.match(
        /^(.*?)\s*[(\[](?:feat\.?|ft\.?|with)\s+(.+?)[)\]]$/i,
      );
      return m ? { t: m[1].trim(), f: m[2].trim() } : clean;
    });
  };

  const albumFromInput = (input, textarea) => {
    const found = findAlbum(input.value);
    const manual = parseList(textarea.value);
    const edited = textarea.value.trim() && !textarea.dataset.auto;

    // власний список важливіший за каталог: делюкс, інше видання, свій порядок
    if (manual.length >= 2 && edited) {
      return {
        artist: found ? found.artist : "",
        title: found ? found.title : input.value.trim() || "Альбом",
        tracks: manual,
        source: "manual",
        cover: found ? found.cover : "",
        itunesId: found ? found.itunesId : 0,
        id: found ? found.id : norm(input.value),
      };
    }
    if (found) {
      return {
        artist: found.artist,
        title: found.title,
        tracks: found.tracks.slice(),
        source: "catalog",
        cover: found.cover,
        itunesId: found.itunesId,
        id: found.id,
      };
    }
    if (manual.length >= 2) {
      return {
        artist: "",
        title: input.value.trim() || "Альбом",
        tracks: manual,
        source: "manual",
        cover: "",
        itunesId: 0,
        id: norm(input.value) || "manual",
      };
    }
    return null;
  };

  const fullName = (album) =>
    album.artist ? `${album.artist} — ${album.title}` : album.title;
  const label = (album, other) =>
    !album.artist || (other && other.artist === album.artist)
      ? album.title
      : fullName(album);

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  /* ── модель сили: Бредлі–Террі (Newton) ────────────────────────────────
   *
   * Було: тест перевіряв гіпотезу «чи не випадковий перевіс» і спинявся —
   * звідси «Різниці не доведено». Це відповідь на питання, якого ніхто не
   * ставив.
   *
   * Стало: кожен трек має приховану силу s; ймовірність перемоги в парі
   *
   *      P(i краще j) = 1 / (1 + e^(s_j − s_i))
   *
   * Сили підбираються методом максимальної правдоподібності, а не «на око»
   * й не градієнтним спуском: для цієї моделі є точний метод Ньютона, і він
   * сходиться за кілька кроків. Це важливо: спуск з малим кроком не встигав
   * дійти до розв'язку, і модель «не бачила» навіть очевидної переваги.
   *
   * Нічия — окремий параметр ν (модель Девідсона): нічия не тягне ні в один
   * бік, але й не викидається.
   */
  function fitSkill(observations) {
    const ids = [...new Set(observations.flatMap((o) => [o.i, o.j]))];
    const at = new Map(ids.map((id, k) => [id, k]));
    const n = ids.length;
    if (!n) return new Map();
    const s = new Array(n).fill(0);

    const ties = observations.filter((o) => o.result === 0.5).length;
    const nu = Math.min(0.9, Math.max(0.05, (ties / observations.length) * 2));

    const logLik = (th) => {
      let L = 0;
      for (const o of observations) {
        const pa = Math.exp(th[at.get(o.i)]);
        const pb = Math.exp(th[at.get(o.j)]);
        const tie = nu * Math.sqrt(pa * pb);
        const Z = pa + pb + tie;
        const p = o.result === 1 ? pa / Z : o.result === 0 ? pb / Z : tie / Z;
        L += Math.log(Math.max(p, 1e-12));
      }
      return L;
    };
    // легке згладжування прибирає нескінченності, коли трек виграв усі ігри
    const ridge = 0.02;
    const objective = (th) =>
      logLik(th) - ridge * th.reduce((a, b) => a + b * b, 0);

    // метод Ньютона з числовими похідними (n тут ≤ 40, це дешево)
    const h = 1e-4;
    for (let it = 0; it < 24; it++) {
      const base = objective(s);
      const grad = new Array(n).fill(0);
      const hess = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let k = 0; k < n; k++) {
        const plus = s.slice();
        plus[k] += h;
        const minus = s.slice();
        minus[k] -= h;
        grad[k] = (objective(plus) - objective(minus)) / (2 * h);
        for (let l = k; l < n; l++) {
          const pp = plus.slice();
          pp[l] += h;
          const pm = plus.slice();
          pm[l] -= h;
          const mp = minus.slice();
          mp[l] += h;
          const mm = minus.slice();
          mm[l] -= h;
          const v =
            (objective(pp) - objective(pm) - objective(mp) + objective(mm)) /
            (4 * h * h);
          hess[k][l] = v;
          hess[l][k] = v;
        }
      }
      const step = solveLinear(
        hess,
        grad.map((v) => -v),
      );
      if (!step) break;
      let t = 1;
      let moved = false;
      while (t > 1e-4) {
        const next = s.map((v, k) => v + step[k] * t);
        if (objective(next) > base - 1e-12) {
          for (let k = 0; k < n; k++) s[k] = next[k];
          moved = true;
          break;
        }
        t /= 2;
      }
      if (!moved) break;
      const mean = s.reduce((a, b) => a + b, 0) / n;
      for (let k = 0; k < n; k++) s[k] -= mean;
    }

    const out = new Map();
    const seen = new Map();
    observations.forEach((o) => {
      seen.set(o.i, (seen.get(o.i) || 0) + 1);
      seen.set(o.j, (seen.get(o.j) || 0) + 1);
    });
    ids.forEach((id, k) => out.set(id, { score: s[k], seen: seen.get(id) }));
    return out;
  }

  // Розв'язати A·x = b (метод Гауса з вибором головного елемента).
  function solveLinear(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) {
        if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      }
      if (Math.abs(M[p][c]) < 1e-12) return null;
      const tmp = M[c];
      M[c] = M[p];
      M[p] = tmp;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = M[i][n] / M[i][i];
    return x;
  }

  // Ймовірність, що перший трек сильніший за другий.
  function winChance(scoreA, scoreB) {
    return 1 / (1 + Math.exp(scoreB - scoreA));
  }

  const plural = (n, one, few, many) => {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  };

  let toastTimer = 0;
  function toast(message) {
    let node = document.getElementById("toast");
    if (!node) {
      node = document.createElement("div");
      node.id = "toast";
      node.className = "toast";
      node.setAttribute("role", "status");
      document.body.appendChild(node);
    }
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 1800);
  }

  /* ── стартовий екран ─────────────────────── */

  function readInputs() {
    const a = albumFromInput(el.albumA, el.listA);
    const b = albumFromInput(el.albumB, el.listB);
    const ok = !!(a && b);

    const meta = (album, value) => {
      if (!album)
        return value.trim() ? "Немає в каталозі, встав треки вручну" : "";
      const n = album.tracks.length;
      return `${n} ${plural(n, "трек", "треки", "треків")}${album.source === "manual" ? " · вручну" : ""}`;
    };
    el.metaA.textContent = meta(a, el.albumA.value);
    el.metaB.textContent = meta(b, el.albumB.value);

    setCover(el.coverA, a ? a.cover : "");
    setCover(el.coverB, b ? b.cover : "");

    try {
      localStorage.setItem(
        "duel",
        JSON.stringify({
          a: el.albumA.value,
          b: el.albumB.value,
          listA: el.listA.value,
          listB: el.listB.value,
        }),
      );
    } catch {
      /* приватний режим */
    }

    const same = ok && a.id && a.id === b.id;
    el.startBtn.disabled = !ok || same;
    el.startHint.textContent = same
      ? "Це той самий альбом. Вибери інший."
      : ok
        ? ""
        : "Два альбоми з каталогу або свої списки треків.";
    return ok ? { a, b } : null;
  }

  // Обкладинка — з CDN Apple. Якщо картинка не прийшла (мережа, блокування
  // зовнішніх запитів), показуємо заглушку, щоб пара не «стрибала» без неї.
  function placeholderSvg(side) {
    const dark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const bg = dark ? "%23121214" : "%23fafaf9";
    const fg = dark ? "%23f5f5f7" : "%23111113";
    return (
      `data:image/svg+xml;charset=utf-8,` +
      `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'>` +
      `<rect width='120' height='120' fill='${bg}'/>` +
      `<g fill='none' stroke='${fg}' stroke-opacity='.35' stroke-width='3'>` +
      `<circle cx='60' cy='60' r='17'/>` +
      `<path d='M60 22v10M60 88v10M22 60h10M88 60h10M33 33l7 7M80 80l7 7M87 33l-7 7M40 80l-7 7'/>` +
      `</g></svg>`
    );
  }

  function setCover(img, src) {
    if (!img) return;
    if (src && img.getAttribute("src") !== src) {
      img.alt = "";
      img.hidden = false;
      img.onerror = () => {
        // не зациклюємось: підміняємо лише один раз
        img.onerror = null;
        img.src = placeholderSvg(img.dataset.ph);
      };
      img.src = src;
    } else if (!src) {
      img.onerror = null;
      img.hidden = true;
      img.removeAttribute("src");
    }
  }

  function fillList(input, textarea) {
    const found = findAlbum(input.value);
    if (!found) return false;
    textarea.value = found.tracks.map(nameOf).join("\n");
    textarea.dataset.auto = "1";
    return true;
  }

  /* ── уривки з iTunes ─────────────────────── */

  // iTunes віддає дані лише через JSONP: у відповіді немає CORS-заголовків,
  // тому звичайний fetch() зі статичної сторінки падає. Тягнемо <script>.
  function jsonp(url, { timeout = 8000 } = {}) {
    return new Promise((resolve, reject) => {
      const name = `itunes_${Math.random().toString(36).slice(2)}`;
      const script = document.createElement("script");
      const timer = setTimeout(
        () => cleanup(reject, new Error("timeout")),
        timeout,
      );

      function cleanup(done, value) {
        clearTimeout(timer);
        script.remove();
        try {
          delete window[name];
        } catch {
          window[name] = undefined;
        }
        done(value);
      }

      window[name] = (data) => cleanup(resolve, data);
      script.onerror = () => cleanup(reject, new Error("network"));
      script.src = `${url}&callback=${name}`;
      document.head.appendChild(script);
    });
  }

  // одну колекцію тягнемо один раз; далі уривки беруться з памʼяті
  async function loadPreviews(album) {
    if (!album.itunesId) return {};
    const key = `previews:${album.itunesId}`;
    try {
      const cached = localStorage.getItem(key);
      if (cached) return JSON.parse(cached);
    } catch {
      /* приватний режим */
    }
    const json = await jsonp(
      `https://itunes.apple.com/lookup?id=${album.itunesId}&entity=song&limit=40`,
    );
    const map = {};
    (json.results || []).forEach((item) => {
      if (item.kind !== "song" || !item.previewUrl) return;
      map[norm(item.trackName)] = item.previewUrl;
      const base = baseName(item.trackName);
      if (!map[norm(base)]) map[norm(base)] = item.previewUrl;
    });
    try {
      localStorage.setItem(key, JSON.stringify(map));
    } catch {
      /* переповнення сховища не критичне */
    }
    return map;
  }

  // Apple часто віддає «Rendezvous (feat. Yeat)», а в нас назва без дужок
  const baseName = (s) => (s || "").replace(/\s*[(\[].*$/, "");

  const previewFor = (side, track) => {
    const map = state.previews[side];
    const name = nameOf(track);
    return map[norm(name)] || map[norm(baseName(name))] || "";
  };

  async function ensurePreviews() {
    [
      ["a", state.a],
      ["b", state.b],
    ].forEach(([side, album]) => {
      if (state.loaded[side] || !album || !album.itunesId) return;
      state.loaded[side] = true;
      loadPreviews(album)
        .then((map) => {
          state.previews[side] = map;
          updatePreviewButtons();
        })
        .catch(() => {
          // одну невдачу на альбом достатньо: інакше кожна пара робить новий запит
          state.loaded[side] = true;
          state.failed = true;
          updatePreviewButtons();
          explainNoAudio();
        });
    });
  }

  /* ── аудіо ───────────────────────────────── */

  const audio = new Audio();
  audio.preload = "none";
  let playing = null; // { side, url }

  function stopAudio() {
    audio.pause();
    audio.removeAttribute("src");
    playing = null;
    document
      .querySelectorAll(".preview.on")
      .forEach((b) => b.classList.remove("on"));
  }

  function togglePreview(side, btn) {
    const pair = currentPair();
    if (!pair) return;
    const slot = slotOf(pair, side);
    const url = previewFor(slot.key, slot.track);

    if (!url) {
      toast(
        state.loaded[side]
          ? "Для цього треку уривку немає"
          : "Уривки ще завантажуються",
      );
      return;
    }
    if (playing && playing.side === side && playing.url === url) {
      stopAudio();
      return;
    }
    stopAudio();
    audio.src = url;
    audio.play().then(
      () => {
        playing = { side, url };
        btn.classList.add("on");
      },
      () => toast("Браузер не дав відтворити уривок"),
    );
  }

  audio.addEventListener("ended", () => stopAudio());
  audio.addEventListener("error", () => {
    stopAudio();
    toast("Уривок не завантажився");
  });

  function updatePreviewButtons() {
    [
      ["a", el.previewA],
      ["b", el.previewB],
    ].forEach(([side, btn]) => {
      if (!btn) return;
      const pair = currentPair();
      if (!pair) return;
      const slot = slotOf(pair, side);
      // кнопка з'являється лише тоді, коли для цього треку справді є уривок
      const has = !!previewFor(slot.key, slot.track);
      btn.hidden = !has;
      btn.disabled = !has;
    });
  }

  // якщо жоден уривок не прийшов — це не «немає треку», а мережа/блокування
  let explained = false;
  function explainNoAudio() {
    if (explained || !state.failed) return;
    const missing =
      !Object.keys(state.previews.a).length &&
      !Object.keys(state.previews.b).length;
    if (!missing) return;
    explained = true;
    toast(
      "Уривки з Apple не завантажились — можливо, мережа блокує сторонні запити",
    );
    const note = document.getElementById("audioNote");
    if (note) note.hidden = false;
  }

  /* ── старт ───────────────────────────────── */

  function start() {
    const picked = readInputs();
    if (!picked) return;

    stopAudio();
    state.a = picked.a;
    state.b = picked.b;
    state.pairs = makePairs(picked.a.tracks, picked.b.tracks);
    state.step = 0;
    state.picks = [];
    state.startedAt = Date.now();
    state.previews = { a: {}, b: {} };
    state.loaded = { a: false, b: false };

    // таблиця рахунку показує постійні боки: A = перший альбом, B = другий.
    // Боки карток перевертаються навмання, і саме це плутає підписи в голові,
    // хоча під карткою альбом написано правильно.
    el.duelNameA.textContent = label(state.a, state.b);
    el.duelNameB.textContent = label(state.b, state.a);

    $("#start").hidden = true;
    $("#manual").hidden = true;
    el.result.hidden = true;
    el.duel.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    render();
    ensurePreviews();
  }

  // pair: { ia — індекс у першому альбомі, ib — у другому, flip — чи міняємо боки }
  // Пари будуються навколо коротшого альбому: кожен його трек задіяний рівно
  // один раз. Довший добирається без повторів, а якщо він довший за
  // ROUND1 — зайві треки в перше коло не потрапляють узагалі.
  function makePairs(listA, listB) {
    const n = Math.min(ROUND1, listA.length, listB.length);
    const picksA = shuffle([...listA]).slice(0, n);
    const picksB = shuffle([...listB]).slice(0, n);
    return picksA.map((a, i) => ({
      a,
      b: picksB[i],
      flip: Math.random() < 0.5,
    }));
  }

  // Добивка: тільки треки, які ще не грали (повтор — те саме питання вдруге).
  function extraPairs(n) {
    const usedA = new Set(state.pairs.map((p) => p.a));
    const usedB = new Set(state.pairs.map((p) => p.b));
    const freshA = shuffle(state.a.tracks.filter((t) => !usedA.has(t))).slice(
      0,
      n,
    );
    const freshB = shuffle(state.b.tracks.filter((t) => !usedB.has(t))).slice(
      0,
      n,
    );
    const out = [];
    for (let i = 0; i < Math.min(freshA.length, freshB.length); i++) {
      out.push({
        a: freshA[i],
        b: freshB[i],
        flip: Math.random() < 0.5,
        extra: true,
      });
    }
    return out;
  }

  // скільки треків альбому взагалі не потрапило в тест
  function unusedTracks(album, seen) {
    return album.tracks.filter((t) => !seen.has(t)).length;
  }

  /* ── екран дуелі ─────────────────────────── */

  const currentPair = () => state.pairs[state.step] || null;

  // Єдине місце, де вирішується, який альбом і який трек показує слот.
  // Раніше картки рахували переворот, а уривки — ні, і саме через це грало
  // аудіо з протилежної картки. Тепер і підпис, і обкладинка, і звук беруть
  // дані звідси.
  function slotOf(pair, side) {
    const first = pair.flip ? state.b : state.a;
    const second = pair.flip ? state.a : state.b;
    const firstTrack = pair.flip ? pair.b : pair.a;
    const secondTrack = pair.flip ? pair.a : pair.b;
    const isLeft = side === "a";
    return {
      album: isLeft ? first : second,
      track: isLeft ? firstTrack : secondTrack,
      // ключ альбому в state.previews: «a» чи «b», а не сторона екрана
      key: isLeft === pair.flip ? "b" : "a",
    };
  }

  function render() {
    const pair = currentPair();
    if (!pair) return finish();

    stopAudio();
    setCard("a", slotOf(pair, "a"));
    setCard("b", slotOf(pair, "b"));
    updatePreviewButtons();

    [el.trackA, el.trackB].forEach((card) => {
      card.classList.remove("picked", "muted");
      const reduced =
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (card.animate && !reduced) {
        card.animate(
          [
            { opacity: 0.2, transform: "translateY(6px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 200, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
        );
      }
    });

    const total = state.pairs.length;
    el.counter.textContent =
      `${state.step + 1} / ${total}` + (pair.extra ? " · добивка" : "");

    // смуга показує перевагу в балах, а не пройдений шлях: «скільки пар
    // позаду» вже написано лічильником, дублювати це смугою — нудно
    const liveA = scoreFor("a");
    const liveB = scoreFor("b");
    const liveSum = liveA + liveB;
    const livePct = liveSum ? Math.round((liveA / liveSum) * 100) : 50;
    el.progressFill.style.width = livePct + "%";
    el.progress.setAttribute("aria-valuenow", String(livePct));
    el.progress.setAttribute(
      "aria-label",
      `Перевага ${label(state.a, state.b)}: ${livePct}%`,
    );
    // скрінрідер має чути пару, а не лише номер
    el.counter.setAttribute(
      "aria-label",
      `Пара ${state.step + 1} з ${total}${pair.extra ? ", добивка" : ""}: ` +
        `${nameOf(pair.flip ? pair.b : pair.a)} ` +
        `проти ${nameOf(pair.flip ? pair.a : pair.b)}`,
    );
    el.scoreA.textContent = fmt(scoreFor("a"));
    el.scoreB.textContent = fmt(scoreFor("b"));
  }

  function setCard(side, slot) {
    const album = slot.album;
    const track = slot.track;
    const S = side.toUpperCase();
    const no = $(`#track${S}No`);
    const title = $(`#track${S}Title`);
    const feat = $(`#track${S}Feat`);
    const albumLabel = $(`#track${S}Album`);
    const cover = $(`#coverTrack${S}`);

    no.textContent = String(album.tracks.indexOf(track) + 1).padStart(2, "0");
    albumLabel.textContent = album.title;
    title.textContent = nameOf(track);

    const f = featOf(track);
    feat.textContent = f ? `за участі ${f}` : "";
    feat.hidden = !f;

    setCover(cover, album.cover);
  }

  function scoreFor(side) {
    let s = 0;
    for (const p of state.picks) {
      if (p.pick === side) s += 1;
      else if (p.pick === "tie") s += TIE_WEIGHT;
    }
    return s;
  }

  let busy = false;

  function choose(pick) {
    const pair = currentPair();
    if (!pair || busy) return;

    const stored =
      pair.flip && (pick === "a" || pick === "b")
        ? pick === "a"
          ? "b"
          : "a"
        : pick;
    const chosen = pick === "a" ? el.trackA : pick === "b" ? el.trackB : null;
    const other = pick === "a" ? el.trackB : pick === "b" ? el.trackA : null;

    const commit = () => {
      if (chosen) {
        chosen.classList.remove("picked");
        other.classList.remove("muted");
      }
      busy = false;
      state.picks.push({ pair, pick: stored });
      state.step += 1;
      advance();
    };

    if (!chosen) return commit();

    stopAudio();
    busy = true;
    chosen.classList.add("picked");
    other.classList.add("muted");
    setTimeout(commit, PICK_MS);
  }

  // Ймовірність, що сильніший альбом справді сильніший — за моделлю.
  // Це міра впевненості: 0.5 — «не знаю», 0.95 — «майже напевно».
  function confidence() {
    const obs = state.picks.map((p) => ({
      i: "a:" + nameOf(p.pair.a),
      j: "b:" + nameOf(p.pair.b),
      result: p.pick === "a" ? 1 : p.pick === "b" ? 0 : 0.5,
    }));
    const skills = fitSkill(obs);
    const avg = (prefix) => {
      const v = [...skills.entries()]
        .filter(([k, s]) => k.startsWith(prefix) && s.seen > 0)
        .map(([, s]) => s.score);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
    };
    const p = winChance(avg("a:"), avg("b:"));
    return Math.max(p, 1 - p);
  }

  function advance() {
    if (state.step < state.pairs.length) return render();

    // досить упевнено — спиняємось
    if (confidence() >= CONFIDENT) return finish();

    // суцільні нічиї не додають інформації
    const lastWave = state.picks.slice(-EXTRA);
    if (
      state.pairs.length >= ROUND1 &&
      !lastWave.some((p) => p.pick === "a" || p.pick === "b")
    ) {
      return finish();
    }

    if (state.pairs.length < MAXPAIRS) {
      const more = extraPairs(Math.min(EXTRA, MAXPAIRS - state.pairs.length));
      if (more.length) {
        state.pairs.push(...more);
        return render();
      }
    }

    finish();
  }

  const uniq = (arr) => [...new Set(arr)];

  /* ── результат ───────────────────────────── */

  const boardSide = (album, other, pct, wins, leading) => `
    <div class="board-side${leading ? " lead" : ""}">
      <span class="board-name">${esc(label(album, other))}</span>
      <span class="board-pct">${pct}<span>%</span></span>
      <span class="board-sub">${wins} ${plural(wins, "перемога", "перемоги", "перемог")}</span>
    </div>`;

  // запасний вихід для file://: текст у полі, яке можна виділити й скопіювати
  function showShareText(text) {
    let box = document.getElementById("shareText");
    if (!box) {
      box = document.createElement("textarea");
      box.id = "shareText";
      box.className = "share-text";
      box.readOnly = true;
      box.rows = 3;
      el.shareBtn.parentElement.insertAdjacentElement("afterend", box);
    }
    box.value = text;
    box.hidden = false;
    box.focus();
    box.select();
    toast("Скопіювати не дали — текст нижче, виділи й скопіюй");
  }

  function finish() {
    stopAudio();
    el.duel.hidden = true;
    el.scoreA.textContent = fmt(scoreFor("a"));
    el.scoreB.textContent = fmt(scoreFor("b"));

    const aWins = state.picks.filter((p) => p.pick === "a").length;
    const bWins = state.picks.filter((p) => p.pick === "b").length;
    const ties = state.picks.filter((p) => p.pick === "tie").length;
    const scored = state.picks.length;

    // ── сила кожного треку за моделлю ───────────────────────────────
    const observations = state.picks.map((p) => ({
      i: "a:" + nameOf(p.pair.a),
      j: "b:" + nameOf(p.pair.b),
      result: p.pick === "a" ? 1 : p.pick === "b" ? 0 : 0.5,
    }));
    const skills = fitSkill(observations);
    // Тільки треки, які реально грали: у невикористаних сила = 0 (це не
    // «середній трек», а «немає даних»), і якщо їх усереднити, справжня
    // перевага розчиняється в нулях.
    const albumScore = (prefix) => {
      const vals = [...skills.entries()]
        .filter(([k, v]) => k.startsWith(prefix) && v.seen > 0)
        .map(([, v]) => v.score);
      return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
    };
    const sA = albumScore("a:");
    const sB = albumScore("b:");
    const pA = winChance(sA, sB);
    const pctA = Math.round(pA * 100);
    const pctB = 100 - pctA;
    const lead = pA >= 0.5 ? state.a : state.b;
    const leadPct = Math.max(pctA, pctB);
    const trailPct = Math.min(pctA, pctB);
    const gap = leadPct - 50;

    // треки, що не грали
    const seenA = new Set(state.pairs.map((p) => p.a));
    const seenB = new Set(state.pairs.map((p) => p.b));
    const leftA = unusedTracks(state.a, seenA);
    const leftB = unusedTracks(state.b, seenB);
    const coverage =
      leftA || leftB
        ? ` Не грали ${leftA} ${plural(leftA, "трек", "треки", "треків")} ${label(state.a, state.b)} і ${leftB} ${plural(leftB, "трек", "треки", "треків")} ${label(state.b, state.a)}.`
        : "";

    let title, lede, summary;
    if (!scored) {
      title = "Жодної відповіді";
      lede =
        "Усі пари пропущені. Пройди ще раз і вибери переможця хоча б у кількох парах.";
      summary = "без відповідей";
    } else if (Math.abs(pctA - 50) <= 1) {
      title = "Альбоми рівні";
      lede = `За ${scored} ${plural(scored, "парою", "парами", "парами")} модель не бачить переваги — сили зрівнялись.${coverage}`;
      summary = "альбоми рівні";
    } else {
      // конкретний переможець завжди; «наскільки» — окреме слово
      title = `${lead.title} сильніший`;
      const strength =
        gap >= 30
          ? "з великим відривом"
          : gap >= 18
            ? "впевнено"
            : gap >= 8
              ? "з помітною перевагою"
              : "трохи";
      lede = `${leadPct}% проти ${trailPct}% — ${strength}. Це оцінка сили по ${scored} ${plural(scored, "порівнянню", "порівняннях", "порівняннях")}, а не підрахунок голосів.${coverage}`;
      summary = `сильніший ${lead.title}`;
    }

    el.resultTitle.textContent = title;
    el.resultLede.textContent = lede;
    el.bars.hidden = !scored;
    el.bars.innerHTML = `
      <div class="board">
        ${boardSide(state.a, state.b, pctA, aWins, pctA >= pctB)}
        ${boardSide(state.b, state.a, pctB, bWins, pctB > pctA)}
      </div>
      <div class="split" role="presentation">
        <span style="width:${pctA}%"></span><span style="width:${pctB}%"></span>
      </div>`;

    el.verdict.textContent =
      `${scored} ${plural(scored, "пара", "пари", "пар")}` +
      (ties ? ` · ${ties} ${plural(ties, "нічия", "нічиї", "нічиїх")}` : "") +
      ` · перемоги ${aWins}:${bWins}`;

    // ── рейтинг треків ──────────────────────────────────────────────
    const ranked = [...skills.entries()]
      .filter(([, v]) => v.seen > 0)
      .map(([key, v]) => {
        const isA = key.startsWith("a:");
        return {
          name: nameOf(
            state.a.tracks.find((t) => "a:" + t === key) ||
              state.b.tracks.find((t) => "b:" + t === key) ||
              key.slice(2),
          ),
          album: isA ? state.a : state.b,
          side: isA ? "a" : "b",
          score: v.score,
          seen: v.seen,
        };
      })
      .sort((x, y) => y.score - x.score);

    const list = document.getElementById("trackList");
    if (list) {
      // Шкала — не «розтягнути мінімум-максимум» (на малій вибірці це дає
      // 99 у всіх), а ймовірність, що цей трек сильніший за середній трек
      // тесту. 50 — середній, 81 — «помітно вище середнього».
      const meanSkill =
        ranked.reduce((s, t) => s + t.score, 0) / Math.max(1, ranked.length);
      list.innerHTML = ranked
        .map((t, i) => {
          const val = Math.round(winChance(t.score, meanSkill) * 100);
          return `<li class="${i === 0 ? "top" : ""}" data-side="${t.side}">
            <span class="tr-no">${i + 1}</span>
            <span class="tr-name">${esc(t.name)}</span>
            <span class="tr-album">${esc(label(t.album, t.album === state.a ? state.b : state.a))}</span>
            <span class="tr-bar" aria-hidden="true"><i style="width:${val}%"></i></span>
            <span class="tr-val">${val}</span>
          </li>`;
        })
        .join("");
      const label_ = document.getElementById("trackTop");
      if (label_) {
        label_.textContent = ranked[0]
          ? `Найсильніший трек тесту — ${nameOf(ranked[0].name)}. Рейтинг: сила кожного треку за наслідками всіх пар, 50 — середній у цьому тесті.`
          : "";
      }
    }

    // посилання з тими самими альбомами, щоб друг відкрив одразу свою дуель
    const shareUrl = (() => {
      try {
        const url = new URL(location.href);
        url.search = "";
        url.searchParams.set("a", fullName(state.a));
        url.searchParams.set("b", fullName(state.b));
        return url.toString();
      } catch {
        return location.href;
      }
    })();

    el.shareBtn.onclick = async () => {
      const text =
        `Дуель: ${label(state.a, state.b)} проти ${label(state.b, state.a)}\n` +
        `${state.a.title} ${pctA}% · ${state.b.title} ${pctB}% — ${summary}\n` +
        `Пройти так само: ${shareUrl}`;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.top = "-1000px";
          document.body.appendChild(ta);
          ta.select();
          const copied = document.execCommand("copy");
          ta.remove();
          // execCommand повертає false, коли копіювання заблокував браузер
          if (!copied) throw new Error("copy blocked");
        }
        toast("Результат скопійовано");
      } catch {
        // file:// у частині браузерів не дає ні clipboard, ні execCommand.
        // Тоді не вдаємо, що скопіювали: показуємо текст, який можна виділити.
        showShareText(text);
      }
    };

    el.result.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ── події ───────────────────────────────── */

  [el.albumA, el.albumB].forEach((input) => {
    const list = input === el.albumA ? el.listA : el.listB;
    input.addEventListener("input", () => {
      if (!findAlbum(input.value) && list.dataset.auto) {
        list.value = "";
        delete list.dataset.auto;
      }
      readInputs();
    });
    input.addEventListener("change", () => {
      const found = findAlbum(input.value);
      if (!found) return;
      input.value = `${found.artist} — ${found.title}`;
      fillList(input, list);
      readInputs();
    });
    list.addEventListener("input", () => {
      delete list.dataset.auto;
      readInputs();
    });
  });

  el.swapBtn.addEventListener("click", () => {
    [el.albumA.value, el.albumB.value] = [el.albumB.value, el.albumA.value];
    [el.listA.value, el.listB.value] = [el.listB.value, el.listA.value];
    [el.listA.dataset.auto, el.listB.dataset.auto] = [
      el.listB.dataset.auto,
      el.listA.dataset.auto,
    ];
    readInputs();
  });

  el.startBtn.addEventListener("click", start);
  el.trackA.addEventListener("click", () => choose("a"));
  el.trackB.addEventListener("click", () => choose("b"));
  el.previewA.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePreview("a", el.previewA);
  });
  el.previewB.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePreview("b", el.previewB);
  });
  el.tieBtn.addEventListener("click", () => choose("tie"));

  function undoLast() {
    if (!state.picks.length) return;
    stopAudio();
    state.picks.pop();
    // Пару, яку скасували, лишаємо в черзі — її ж і перепитуємо (раніше тут
    // стояв фільтр `<`, і сторінка одразу перескакувала на результат).
    // Хвилі добивки після неї відкидаємо: вони будуть перераховані заново.
    state.pairs = state.pairs.slice(0, state.picks.length + 1);
    state.step = state.picks.length;
    el.duel.hidden = false;
    el.result.hidden = true;
    $("#start").hidden = true;
    $("#manual").hidden = true;
    render();
  }

  el.backBtn.addEventListener("click", undoLast);

  el.againBtn.addEventListener("click", () => {
    stopAudio();
    state.pairs = [];
    state.picks = [];
    state.step = 0;
    state.previews = { a: {}, b: {} };
    state.loaded = { a: false, b: false };
    el.duel.hidden = true;
    el.result.hidden = true;
    el.scoreA.textContent = "0";
    el.scoreB.textContent = "0";
    el.progressFill.style.width = "0%";
    $("#start").hidden = false;
    $("#manual").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.addEventListener("keydown", (e) => {
    if (!el.result.hidden) {
      // на екрані результату працює лише «крок назад»
      if (e.key === "Backspace") {
        e.preventDefault();
        undoLast();
      }
      return;
    }
    if (el.duel.hidden) return;
    if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    if (e.key === "ArrowLeft") choose("a");
    else if (e.key === "ArrowRight") choose("b");
    else if (e.key === "," || e.key === "r" || e.key === "R") choose("tie");
    else if (e.key === "Backspace") {
      e.preventDefault();
      undoLast();
    } else if (e.key === " " || e.key === "p") {
      // на кнопці пробіл має натискати кнопку, а не запускати уривок
      if (e.key === " " && e.target.closest("button, a, summary")) return;
      e.preventDefault();
      const btn = el.previewA.hidden ? el.previewB : el.previewA;
      btn.click();
    }
  });

  /* ── старт ───────────────────────────────── */

  const params = new URLSearchParams(location.search);
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem("duel") || "null");
  } catch {
    saved = null;
  }

  // підказки в полі вводу: 8 альбомів каталогу, без окремого блоку на сторінці
  const options = document.getElementById("albumOptions");
  if (options) {
    (window.CATALOG || []).forEach((album) => {
      const option = document.createElement("option");
      option.value = fullName(album);
      options.appendChild(option);
    });
  }

  // на file:// частина браузерів не дає localStorage — попереджаємо один раз
  let canStore = true;
  try {
    localStorage.setItem("probe", "1");
    localStorage.removeItem("probe");
  } catch {
    canStore = false;
    const hint = document.getElementById("openHint");
    if (hint) hint.hidden = false;
  }

  // на телефоні показуємо одну коротку підказку про уривки
  if (window.matchMedia && window.matchMedia("(hover: none)").matches) {
    const tip = document.getElementById("mobileHint");
    if (tip) tip.hidden = false;
  }

  if (params.get("a")) el.albumA.value = params.get("a");
  if (params.get("b")) el.albumB.value = params.get("b");
  if (!params.get("a") && saved && saved.a && saved.b) {
    el.albumA.value = saved.a;
    el.albumB.value = saved.b;
  }
  if (!el.albumA.value && !el.albumB.value) {
    el.albumA.value = "Don Toliver — OCTANE";
    el.albumB.value = "Don Toliver — NITROUS";
  }
  fillList(el.albumA, el.listA);
  fillList(el.albumB, el.listB);
  if (!params.get("a") && saved) {
    if (saved.listA && !findAlbum(el.albumA.value)) {
      el.listA.value = saved.listA;
      delete el.listA.dataset.auto;
    }
    if (saved.listB && !findAlbum(el.albumB.value)) {
      el.listB.value = saved.listB;
      delete el.listB.dataset.auto;
    }
  }
  readInputs();

  // Математика назовні — щоб тести могли перевірити її незалежно від DOM
  window.__duel = {
    fitSkill,
    winChance,
    CONFIDENT,
    MAXPAIRS,
    ROUND1,
    EXTRA,
    PICK_MS,
  };

  // скрипт дійшов до кінця — банер «не запустилось» більше не потрібен
  window.__duelAlive = true;
  const bootWarn = document.getElementById("bootWarn");
  if (bootWarn) bootWarn.remove();
})();
