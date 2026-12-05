/* Дуель — логіка тесту.
   Парні порівняння: обидва альбоми дають однакову кількість різних
   треків, порядок перемішаний, боки випадкові. Далі раунд переможців
   і перевірка, чи перевіс не випадковий. */

(() => {
  "use strict";

  // Скільки пар питати. Перше коло — те, з чого почали: 10 пар, по одній на
  // кожен «мінімальний» трек із коротшого альбому.
  const ROUND1 = 10;
  const TIE_WEIGHT = 0.5;

  // Правило зупинки. Раніше тест завжди гортав рівно 13 пар, навіть коли
  // рахунок 10:0 — тобто доводив очевидне ще три рази. І навпаки: при
  // рахунку 7:6 обривався на 13-й, хоча різниця не доведена — це найгірший
  // випадок, людина витратила час і не отримала відповіді.
  // Тепер доводимо послідовно: після кожного кола дивимось, чи перевіс уже
  // не випадковий. Доведено — кінець. Не доведено — ще коло (до MAXPAIRS).
  const EXTRA = 10; // пар у хвилі добивки
  const MAXPAIRS = ROUND1 + EXTRA; // стеля: 20
  const ALPHA = 0.05; // звичайний поріг значущості
  // На дані дивимось двічі: після 10 пар і після 20. Кожен погляд — це шанс
  // випадково побачити «перемогу», тому поріг ділимо на кількість поглядів
  // (поправка Бонфероні). Без неї тест брехав би в бік «переможця» — саме
  // туди, де помилка найдорожча. Поріг 2.5% означає: 9:1 уже доводить,
  // 8:2 — ще ні.
  const LOOKS = 2;
  const THRESHOLD = ALPHA / LOOKS;
  const PICK_MS = 140; // тривалість підсвітки вибору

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

  // Точний двосторонній тест на парах, де людина зробила вибір.
  // k — перемоги лідера, n — пари з вибором. Нічиї сюди не входять: «обидва
  // однакові» не каже, який альбом сильніший, тому це не доказ у жоден бік.
  // Раніше я рахував кожну пару за два підкидання монети — це завищувало
  // доказовість (6:7 раптом ставало «перемогою»). Одна пара = одне рішення.
  function chanceOfNoise(k, n) {
    if (!n) return 1;
    const pmf = (i) => {
      let c = 1;
      for (let m = 0; m < i; m++) c = (c * (n - m)) / (m + 1);
      return c / Math.pow(2, n);
    };
    let lower = 0;
    for (let i = 0; i <= Math.min(k, n); i++) lower += pmf(i);
    let upper = 0;
    for (let i = k; i <= n; i++) upper += pmf(i);
    return Math.min(1, 2 * Math.min(lower, upper));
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
    const url = previewFor(slot.key, slot.album.tracks[slot.index]);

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
      const has = !!previewFor(slot.key, slot.album.tracks[slot.index]);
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
    state.pairs = makePairs(picked.a.tracks.length, picked.b.tracks.length);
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
  function makePairs(nA, nB) {
    const n = Math.min(ROUND1, nA, nB);
    const picksA = shuffle([...Array(nA).keys()]).slice(0, n);
    const picksB = shuffle([...Array(nB).keys()]).slice(0, n);
    return picksA.map((ia, i) => ({
      ia,
      ib: picksB[i],
      flip: Math.random() < 0.5,
    }));
  }

  // Добивка: тільки треки, які ще не грали. Повторна пара — це не нове
  // свідчення, а те саме питання вдруге; воно роздуває рахунок і робить
  // вигляд, що доказів більше, ніж є. Скінчились свіжі треки — тест
  // закінчується, і це чесно видно у вердикті.
  function extraPairs(n) {
    const used = (key) => new Set(state.pairs.map((p) => p[key]));
    const fresh = (album, usedSet) =>
      album.tracks.map((_, i) => i).filter((i) => !usedSet.has(i));

    const listA = shuffle(fresh(state.a, used("ia"))).slice(0, n);
    const listB = shuffle(fresh(state.b, used("ib"))).slice(0, n);
    const out = [];
    for (let i = 0; i < Math.min(listA.length, listB.length); i++) {
      out.push({
        ia: listA[i],
        ib: listB[i],
        flip: Math.random() < 0.5,
        extra: true,
      });
    }
    return out;
  }

  // скільки треків альбому взагалі не потрапило в тест
  function unusedTracks(album, usedIndexes) {
    const used = new Set(usedIndexes);
    return album.tracks.filter((_, i) => !used.has(i)).length;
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
    const firstIndex = pair.flip ? pair.ib : pair.ia;
    const secondIndex = pair.flip ? pair.ia : pair.ib;
    const isLeft = side === "a";
    return {
      album: isLeft ? first : second,
      index: isLeft ? firstIndex : secondIndex,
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

    // Живий показник доказовості: видно, наскільки перевіс ще схожий на
    // випадковість. Це і є «точність без нудьги» — цифра змінюється після
    // кожної пари, і людина бачить, як тест підбирається до відповіді.
    const liveProof = proof();
    const proofLine = document.getElementById("proofLine");
    if (proofLine) {
      // Менше чотирьох рішень — ще ні про що, а «100%» на екрані виглядає
      // як збій, а не як «поки нічого не доведено»
      if (liveProof.decisive < 4) {
        proofLine.textContent = "";
        proofLine.hidden = true;
      } else {
        const p = liveProof.noise;
        const pText =
          p < 0.001
            ? "< 0.1%"
            : p < 0.01
              ? "< 1%"
              : p > 0.99
                ? "≈ 100%"
                : `${Math.round(p * 100)}%`;
        proofLine.hidden = false;
        proofLine.innerHTML =
          `навмання такий перевіс буває у <b>${pText}</b> випадків` +
          ` · доведено, коли менше ${(THRESHOLD * 100).toFixed(1)}%`;
      }
    }

    // Чому раптом додались пари: без пояснення це виглядає як збій
    const whyMore = document.getElementById("whyMore");
    if (whyMore) {
      if (pair.extra) {
        const live = proof();
        whyMore.hidden = false;
        const done = state.pairs.length - (state.pairs.length % EXTRA || EXTRA);
        whyMore.innerHTML =
          `<b>Добивка.</b> Після ${done || ROUND1} ` +
          `${plural(done || ROUND1, "пари", "пар", "пар")} перевіс ще можна ` +
          `сплутати з випадковістю (${fmt(live.aWins)}:${fmt(live.bWins)}). ` +
          `Питаю ще треки, які не грали, — до ${MAXPAIRS} пар.`;
      } else {
        whyMore.hidden = true;
        whyMore.textContent = "";
      }
    }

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
        `${nameOf(pair.flip ? state.b.tracks[pair.ib] : state.a.tracks[pair.ia])} ` +
        `проти ${nameOf(pair.flip ? state.a.tracks[pair.ia] : state.b.tracks[pair.ib])}`,
    );
    el.scoreA.textContent = fmt(scoreFor("a"));
    el.scoreB.textContent = fmt(scoreFor("b"));
  }

  function setCard(side, slot) {
    const album = slot.album;
    const track = album.tracks[slot.index];
    const S = side.toUpperCase();
    const no = $(`#track${S}No`);
    const title = $(`#track${S}Title`);
    const feat = $(`#track${S}Feat`);
    const albumLabel = $(`#track${S}Album`);
    const cover = $(`#coverTrack${S}`);

    no.textContent = String(slot.index + 1).padStart(2, "0");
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

  // Чи вже доведено, хто сильніший. Межа рахується від загальної кількості
  // пар, тому чим далі — тим дрібніші перевіси стають доказом.
  function proof() {
    const aWins = state.picks.filter((p) => p.pick === "a").length;
    const bWins = state.picks.filter((p) => p.pick === "b").length;
    const ties = state.picks.filter((p) => p.pick === "tie").length;
    const decisive = aWins + bWins;
    const noise = chanceOfNoise(Math.max(aWins, bWins), decisive);
    return {
      aWins,
      bWins,
      ties,
      decisive,
      noise,
      proven: decisive > 0 && noise <= THRESHOLD,
    };
  }

  function advance() {
    if (state.step < state.pairs.length) return render();

    const verdict = proof();
    // доведено — не мучимо людину зайвими парами
    if (verdict.proven) return finish();

    // хвиля з самих нічиїх не додає доказів — далі питати означає мучити
    // людину тим самим питанням без шансу на відповідь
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
    const skips = state.picks.filter((p) => p.pick === "skip").length;

    const scored = aWins + bWins + ties;
    const pctA = scored
      ? Math.round(((aWins + ties * TIE_WEIGHT) / scored) * 100)
      : 50;
    const pctB = scored ? 100 - pctA : 50;
    const lead = pctA >= pctB ? state.a : state.b;

    const decisive = aWins + bWins;
    const leadWins = Math.max(aWins, bWins);
    const noise = chanceOfNoise(leadWins + ties * TIE_WEIGHT, scored);
    // точна ймовірність може бути 0.02% — не округлюємо її до нуля
    const chance =
      noise < 0.01
        ? "менш ніж у 1% випадків"
        : `у ${Math.round(noise * 100)}% випадків`;

    // Наскільки вердикт може «плисти»: інтервал для частки перемог лідера.
    // Без нього «65%» звучить як точне число, хоча це 13 відповідей.
    const share = scored ? (leadWins + ties * TIE_WEIGHT) / scored : 0.5;
    const z = 1.96;
    const se = Math.sqrt((share * (1 - share)) / Math.max(scored, 1));
    const lo = Math.max(0, Math.round((share - z * se) * 100));
    const hi = Math.min(100, Math.round((share + z * se) * 100));
    const interval = scored >= 5 ? ` (від ${lo}% до ${hi}%)` : "";

    // «Кредит перемог»: скільки перемог насправді відокремлює лідера, якщо
    // нічию вважати пів-перемогою. Це чесніше за «12 : 3», де нічиї не видно.
    const leadCredit = leadWins + ties * TIE_WEIGHT;
    const trailCredit = Math.min(aWins, bWins) + ties * TIE_WEIGHT;
    // скільки перемог ще треба поспіль, щоб перевіс став доведеним.
    // Рахуємо від пар із вибором: нічиї нічого не доводять, тому «+1 перемога»
    // додає одну пару з вибором, а не одну пару взагалі.
    const needed = (() => {
      if (noise <= THRESHOLD) return 0;
      for (let extra = 1; extra <= 12; extra++) {
        if (chanceOfNoise(leadWins + extra, decisive + extra) <= THRESHOLD) {
          return extra;
        }
      }
      return null;
    })();

    // Скільки треків кожного альбому взагалі не вийшло на сцену — інакше
    // «перемога» звучить упевненіше, ніж є насправді.
    const seenA = new Set(state.pairs.map((p) => p.ia));
    const seenB = new Set(state.pairs.map((p) => p.ib));
    const leftA = unusedTracks(state.a, [...seenA]);
    const leftB = unusedTracks(state.b, [...seenB]);
    const coverage =
      leftA || leftB
        ? ` Поза тестом лишились ${leftA} ${plural(leftA, "трек", "треки", "треків")} ${label(state.a, state.b)} і ${leftB} ${plural(leftB, "трек", "треки", "треків")} ${label(state.b, state.a)}.`
        : "";

    const proven = decisive > 0 && noise <= THRESHOLD;
    const hitCeiling = scored >= MAXPAIRS;
    const leaderPct = Math.max(pctA, pctB);

    let title, lede, summary, how;
    if (!decisive) {
      title = "Нічия";
      lede = scored
        ? "Усі пари закінчилися нічиєю. Це теж відповідь: альбоми для тебе рівні."
        : "Усі пари пропущені. Пройди ще раз і вибери переможця хоча б у кількох парах.";
      summary = scored ? "усі пари — нічиї" : "усі пари пропущені";
      how = "";
    } else if (proven) {
      title = `${lead.title} перемагає`;
      lede =
        `${leaderPct}% проти ${Math.min(pctA, pctB)}%${interval}. ` +
        `Навмання такий перевіс трапляється ${chance}.${coverage}`;
      summary = `перемагає ${lead.title}`;
      // чому тест спинився саме тут — інакше «13 пар» виглядає як обрив
      how = `Зупинились на ${scored} ${plural(scored, "парі", "парах", "парах")}: цього вже досить, щоб перевіс не сплутати з випадковістю. Далі питати — те саме, тільки повільніше.`;
    } else if (hitCeiling) {
      title = "Різниці не доведено";
      lede =
        `${leaderPct}% проти ${Math.min(pctA, pctB)}%${interval} після ${scored} пар. ` +
        `Навмання подібний перевіс буває ${chance} — цього мало, щоб назвати переможця. ` +
        "Альбоми близькі: далі вирішує смак, а не цифри.";
      summary = "без доведеного переможця";
      how = `Питали ${scored} ${plural(scored, "пару", "пари", "пар")} — це стеля. Ще більше пар не допоможе: різниця надто мала.`;
    } else {
      // добивка обірвалась, бо скінчились треки, які ще не грали
      title = "Різниці не доведено";
      lede = `${leaderPct}% проти ${Math.min(pctA, pctB)}%${interval}, але навмання подібний перевіс буває ${chance} — цього мало, щоб назвати переможця.${coverage}`;
      summary = "без доведеного переможця";
      how =
        needed === null
          ? "Скільки не питай — при такій різниці переможця не назвати."
          : `Щоб довести перевагу, треба ще ${needed} ${plural(needed, "перемога", "перемоги", "перемог")} поспіль. Треків для цього вже не лишилось.`;
    }

    el.resultTitle.textContent = title;
    el.resultLede.textContent = lede;

    el.bars.hidden = scored === 0;
    el.bars.innerHTML = `
      <div class="board">
        ${boardSide(state.a, state.b, pctA, aWins, pctA > pctB)}
        ${boardSide(state.b, state.a, pctB, bWins, pctB > pctA)}
      </div>
      <div class="split" role="presentation">
        <span style="width:${pctA}%"></span><span style="width:${pctB}%"></span>
      </div>`;

    el.verdict.textContent =
      `${scored} ${plural(scored, "пара", "пари", "пар")}` +
      (ties ? ` · ${ties} ${plural(ties, "нічия", "нічиї", "нічиїх")}` : "") +
      ` · перемоги ${aWins}:${bWins}` +
      (ties ? ` · за кредитом ${fmt(leadCredit)} : ${fmt(trailCredit)}` : "") +
      (how ? ` · ${how}` : "");

    // ── найближчі пари ─────────────────────
    // Рахунок каже «хто», але не каже «наскільки близько було». Тому окремо
    // показуємо пари, де рахунок у момент відповіді стояв найрівніше, і
    // окремо — де людина вагалась (нічия) найдорожче.
    const closest = document.getElementById("closest");
    if (closest) {
      const after = [];
      let acc = 0;
      state.picks.forEach((p) => {
        acc += p.pick === "a" ? 1 : p.pick === "b" ? -1 : 0;
        after.push({ p, acc });
      });
      // найрівніші моменти: |рахунок| мінімальний; нічиї — завжди цікаві
      const near = after
        .filter((x, i) => Math.abs(x.acc) <= 1 || x.p.pick === "tie")
        .slice(-4)
        .reverse();
      const rows = near
        .map(({ p, acc }) => {
          const aTrack = state.a.tracks[p.pair.ia];
          const bTrack = state.b.tracks[p.pair.ib];
          const mark =
            p.pick === "tie"
              ? "обидва однакові"
              : p.pick === "a"
                ? `вибір ${esc(label(state.a, state.b))}`
                : `вибір ${esc(label(state.b, state.a))}`;
          return `<li><span class="near-a">${esc(nameOf(aTrack))}</span>
            <span class="near-vs">проти</span>
            <span class="near-b">${esc(nameOf(bTrack))}</span>
            <span class="near-mark">${mark}</span>
            <span class="near-run">${acc > 0 ? "+" + acc : acc}</span></li>`;
        })
        .join("");
      closest.hidden = !rows;
      closest.innerHTML = rows
        ? `<h3>Найтонші місця</h3>
           <p class="near-sub">Пари, де рахунок стояв найрівніше — тут і вирішувався результат.</p>
           <ul class="near-list">${rows}</ul>`
        : "";
    }

    // журнал: видно і вибір, і як рахунок ріс — це найцікавіша частина результату
    el.pairLog.innerHTML = "";
    let running = 0;
    state.picks.forEach((p, i) => {
      const aTrack = state.a.tracks[p.pair.ia];
      const bTrack = state.b.tracks[p.pair.ib];
      if (p.pick === "a") running += 1;
      if (p.pick === "b") running -= 1;
      const wonA = p.pick === "a";
      const wonB = p.pick === "b";
      const mid =
        p.pick === "tie" ? "нічия" : p.pick === "skip" ? "нічия" : "проти";
      const line = document.createElement("div");
      line.className = "pair-line";
      // напрям стрілки — підказка для тих, хто не читає дрібний текст
      const arrow = wonA ? "←" : wonB ? "→" : "=";
      line.dataset.side = wonA ? "a" : wonB ? "b" : "tie";
      line.innerHTML = `
        <span class="pair-no">${i + 1}</span>
        <span class="pair-arrow" aria-hidden="true">${arrow}</span>
        <span class="${wonA ? "win" : wonB ? "lose" : "flat"}">${esc(nameOf(aTrack))}</span>
        <span class="vs">${mid}</span>
        <span class="${wonB ? "win" : wonA ? "lose" : "flat"}">${esc(nameOf(bTrack))}</span>
        <span class="pair-run">${running > 0 ? "+" + running : running}</span>`;
      el.pairLog.appendChild(line);
    });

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
    chanceOfNoise,
    THRESHOLD,
    ALPHA,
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
