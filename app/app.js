/* ============================================================================
   Смакуй — app logic
   State machine: language → questionnaire → swipe → building → plan → cooks
   Plan generation is done client-side (Mifflin-St Jeor + dish dataset) so the
   app runs as a static page next to the landing.
   ========================================================================== */
(function () {
  "use strict";

  const D = window.SMAKUY_DATA;
  const { T, UNITS, ING, DISHES, COOKS, CONFIG } = D;

  /* ---- state ------------------------------------------------------------- */
  const state = {
    lang: "uk",
    screen: "lang",
    step: 0,
    q: {
      gender: "male", age: 30, height: 175, weight: 75,
      goal: "lose", activity: "medium",
      restr: [], dislikes: "",
    },
    deck: [], idx: 0, liked: [], disliked: [],
    plan: null,
  };

  const DIET_KEYS = ["vegetarian", "vegan", "keto"];
  const ALLERGENS = ["gluten", "lactose", "nuts", "seafood", "eggs", "soy"];
  const SLOTS = ["breakfast", "lunch", "dinner", "snack"];

  /* ---- tiny helpers ------------------------------------------------------ */
  const app = document.getElementById("app");
  const t = (k) => (T[state.lang] && T[state.lang][k]) || T.uk[k] || k;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const L = (obj) => (obj && (obj[state.lang] || obj.uk)) || "";

  function money(n) {
    return Math.round(n).toLocaleString("uk-UA").replace(/,/g, " ") + " ₴";
  }
  function dishPrice(dish) {
    return dish.ing.reduce((s, it) => s + it.qty * ING[it.id].price, 0);
  }
  function unitLabel(u) { return (UNITS[u] && UNITS[u][state.lang]) || u; }
  function qtyDisplay(unit, qty) {
    if (unit === "g" && qty >= 1000) return (qty / 1000).toFixed(qty % 1000 ? 1 : 0) + " " + unitLabel("kg");
    if (unit === "ml" && qty >= 1000) return (qty / 1000).toFixed(qty % 1000 ? 1 : 0) + " " + unitLabel("l");
    return Math.round(qty) + " " + unitLabel(unit);
  }
  function dietBadge(tag) {
    const map = { vegan: "🌱 " + t("vegan"), vegetarian: "🥦 " + t("vegetarian"), keto: "🥑 " + t("keto") };
    return map[tag];
  }

  /* ---- mount + screen transition ----------------------------------------- */
  function mount(html) {
    app.innerHTML = '<div class="screen-enter">' + html + "</div>";
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }
  function go(screen) {
    state.screen = screen;
    render();
  }

  /* ---- shared chrome ----------------------------------------------------- */
  function header(opts) {
    opts = opts || {};
    const right = opts.startOver
      ? '<button data-action="startOver" class="text-sm font-semibold text-muted hover:text-ink transition-colors">↺ ' + t("startOver") + "</button>"
      : '<span class="text-sm font-semibold text-muted">' + esc(t("flag")) + " " + esc(t("langName")) + "</span>";
    return (
      '<header class="sticky top-0 z-50 border-b border-ink/5 bg-cream/80 backdrop-blur-md">' +
        '<div class="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">' +
          '<a href="../" class="flex items-center gap-2.5">' +
            '<span class="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf text-lg">🥗</span>' +
            '<span class="font-display text-xl font-bold text-ink">' + esc(t("brand")) + "</span>" +
          "</a>" + right +
        "</div>" +
      "</header>"
    );
  }
  function progress(pct) {
    return (
      '<div class="mx-auto max-w-3xl px-5 pt-5">' +
        '<div class="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">' +
          '<div class="h-full rounded-full bg-leaf transition-all duration-300" style="width:' + pct + '%"></div>' +
        "</div>" +
      "</div>"
    );
  }

  /* ===================== SCREEN: language ================================= */
  function renderLang() {
    const langs = ["uk", "en", "ru"];
    const cards = langs.map((code) => {
      const d = T[code];
      return (
        '<button data-action="setLang" data-arg="' + code + '" ' +
          'class="group flex w-full items-center gap-4 rounded-2xl border-2 border-ink/10 bg-white p-5 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-leaf">' +
          '<span class="text-3xl">' + d.flag + "</span>" +
          '<span class="font-display text-lg font-semibold text-ink">' + d.langName + "</span>" +
          '<span class="ml-auto text-xl text-muted transition-colors group-hover:text-leaf">→</span>' +
        "</button>"
      );
    }).join("");
    mount(
      header() +
      '<section class="mx-auto flex max-w-md flex-col px-5 py-16 sm:py-24">' +
        '<div class="mb-8 text-center">' +
          '<span class="mb-4 inline-flex items-center gap-2 rounded-full border border-leaf/20 bg-leaf/10 px-4 py-1.5 text-sm font-semibold text-forest">🤖 AI-дієтолог</span>' +
          '<h1 class="font-display text-3xl font-extrabold tracking-tight text-ink">' + esc(T[state.lang].langTitle) + "</h1>" +
          '<p class="mt-2 text-muted">' + esc(T[state.lang].langSub) + "</p>" +
        "</div>" +
        '<div class="flex flex-col gap-3">' + cards + "</div>" +
      "</section>"
    );
  }

  /* ===================== SCREEN: questionnaire ============================ */
  function pillCard(action, arg, active, title, sub) {
    return (
      '<button data-action="' + action + '" data-arg="' + arg + '" ' +
        'class="rounded-2xl border-2 p-4 text-left transition-all hover:-translate-y-0.5 ' +
        (active ? "border-leaf bg-leaf/10 shadow-soft" : "border-ink/10 bg-white") + '">' +
        '<div class="font-display font-semibold text-ink">' + title + "</div>" +
        (sub ? '<div class="mt-0.5 text-sm text-muted">' + sub + "</div>" : "") +
      "</button>"
    );
  }
  function slider(field, label, min, max, val, suffix) {
    return (
      '<div>' +
        '<div class="mb-1.5 flex items-baseline justify-between">' +
          '<label class="text-sm font-semibold text-ink">' + label + "</label>" +
          '<span class="font-display text-lg font-bold text-leaf"><span data-out="' + field + '">' + val + "</span>" + (suffix ? " " + suffix : "") + "</span>" +
        "</div>" +
        '<input type="range" data-field="' + field + '" min="' + min + '" max="' + max + '" value="' + val + '" ' +
          'class="h-2 w-full cursor-pointer appearance-none rounded-full bg-ink/10 accent-leaf">' +
      "</div>"
    );
  }

  function renderQuiz() {
    const q = state.q;
    let body = "", pct = ((state.step + 1) / 3) * 100;

    if (state.step === 0) {
      body =
        '<div class="grid grid-cols-2 gap-3">' +
          pillCard("setGender", "male", q.gender === "male", "👨 " + t("male"), "") +
          pillCard("setGender", "female", q.gender === "female", "👩 " + t("female"), "") +
        "</div>" +
        '<div class="mt-7 flex flex-col gap-6">' +
          slider("age", t("age"), 14, 90, q.age, t("years")) +
          slider("height", t("height"), 140, 210, q.height, "") +
          slider("weight", t("weight"), 40, 160, q.weight, "") +
        "</div>";
    } else if (state.step === 1) {
      const goals = [["lose", t("goalLose"), "−"], ["maintain", t("goalMaintain"), "="], ["muscle", t("goalMuscle"), "＋"], ["healthy", t("goalHealthy"), "🥗"]];
      const acts = [["low", t("actLow"), t("actLowD")], ["medium", t("actMed"), t("actMedD")], ["high", t("actHigh"), t("actHighD")]];
      body =
        '<h3 class="mb-3 font-display text-lg font-bold text-ink">' + t("goal") + "</h3>" +
        '<div class="grid grid-cols-2 gap-3">' +
          goals.map((g) => pillCard("setGoal", g[0], q.goal === g[0], g[2] + " " + g[1], "")).join("") +
        "</div>" +
        '<h3 class="mb-3 mt-7 font-display text-lg font-bold text-ink">' + t("activity") + "</h3>" +
        '<div class="grid gap-3">' +
          acts.map((a) => pillCard("setAct", a[0], q.activity === a[0], a[1], a[2])).join("") +
        "</div>";
    } else {
      const chips = ["none"].concat(ALLERGENS, DIET_KEYS).map((key) => {
        const active = key === "none" ? q.restr.length === 0 : q.restr.indexOf(key) > -1;
        return (
          '<button data-action="toggleRestr" data-arg="' + key + '" ' +
            'class="rounded-full border-2 px-4 py-2 text-sm font-semibold transition-all ' +
            (active ? "border-leaf bg-leaf text-cream" : "border-ink/15 bg-white text-ink hover:border-leaf") + '">' +
            t(key) +
          "</button>"
        );
      }).join("");
      body =
        '<h3 class="mb-1 font-display text-lg font-bold text-ink">' + t("restrTitle") + "</h3>" +
        '<p class="mb-4 text-sm text-muted">' + t("restrQ") + "</p>" +
        '<div class="flex flex-wrap gap-2">' + chips + "</div>" +
        '<h3 class="mb-2 mt-7 font-display text-lg font-bold text-ink">' + t("dislikesQ") + "</h3>" +
        '<input type="text" data-field="dislikes" value="' + esc(q.dislikes) + '" placeholder="' + esc(t("dislikesPh")) + '" ' +
          'class="w-full rounded-2xl border-2 border-ink/10 bg-white px-4 py-3 text-ink outline-none transition-colors focus:border-leaf">';
    }

    const last = state.step === 2;
    const nav =
      '<div class="mt-9 flex items-center gap-3">' +
        (state.step > 0
          ? '<button data-action="quizBack" class="rounded-full border-2 border-ink/15 bg-white px-6 py-3.5 font-semibold text-ink transition-all hover:border-ink/40">' + t("back") + "</button>"
          : "") +
        '<button data-action="' + (last ? "build" : "quizNext") + '" ' +
          'class="ml-auto rounded-full bg-leaf px-8 py-3.5 font-semibold text-cream shadow-soft transition-all hover:-translate-y-0.5 hover:bg-forest active:scale-95">' +
          (last ? t("pickMeals") + " →" : t("next") + " →") +
        "</button>" +
      "</div>";

    mount(
      header({ startOver: true }) +
      progress(pct) +
      '<section class="mx-auto max-w-md px-5 py-8">' +
        (state.step === 0
          ? '<div class="mb-6"><h1 class="font-display text-2xl font-extrabold tracking-tight text-ink">' + t("quizTitle") + '</h1><p class="mt-1.5 text-muted">' + t("quizSub") + "</p></div>"
          : "") +
        body + nav +
      "</section>"
    );
  }

  /* ===================== SCREEN: swipe ==================================== */
  function dishAllowed(dish) {
    const r = state.q.restr;
    if (r.indexOf("vegan") > -1 && dish.diet.indexOf("vegan") === -1) return false;
    if (r.indexOf("vegetarian") > -1 && dish.diet.indexOf("vegetarian") === -1 && dish.diet.indexOf("vegan") === -1) return false;
    if (r.indexOf("keto") > -1 && dish.diet.indexOf("keto") === -1) return false;
    for (const a of ALLERGENS) if (r.indexOf(a) > -1 && dish.contains.indexOf(a) > -1) return false;
    const dis = state.q.dislikes.toLowerCase().split(/[,;\s]+/).filter((w) => w.length >= 3);
    if (dis.length) {
      const hay = (L(dish.name) + " " + dish.ing.map((it) => L(ING[it.id])).join(" ")).toLowerCase();
      if (dis.some((w) => hay.indexOf(w) > -1)) return false;
    }
    return true;
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function buildDeck() {
    let pool = DISHES.filter(dishAllowed);
    if (pool.length < 4) pool = DISHES.slice(); // safety net if filters are too strict
    state.deck = shuffle(pool).slice(0, Math.min(CONFIG.deckSize, pool.length));
    state.idx = 0; state.liked = []; state.disliked = [];
  }

  function cardHTML(dish, depth) {
    const badges = dish.diet.filter((d) => DIET_KEYS.indexOf(d) > -1).slice(0, 2)
      .map((d) => '<span class="rounded-full bg-cream/90 px-2.5 py-1 text-xs font-semibold text-forest">' + dietBadge(d) + "</span>").join("");
    const depthStyle =
      depth === 0 ? "z-index:30;transform:translateY(0) scale(1)" :
      depth === 1 ? "z-index:20;transform:translateY(14px) scale(0.95);opacity:.85" :
                    "z-index:10;transform:translateY(28px) scale(0.9);opacity:.6";
    return (
      '<div class="swipe-card absolute inset-0 select-none" ' + (depth === 0 ? 'data-card="1"' : "") + ' style="' + depthStyle + '">' +
        '<div class="flex h-full flex-col overflow-hidden rounded-[34px] bg-white shadow-card">' +
          '<div class="relative flex h-[58%] items-center justify-center overflow-hidden" style="background:linear-gradient(150deg,#eaf5ee,#fbf8f1 60%,#ffe9e2)">' +
            '<div class="grain absolute inset-0"></div>' +
            '<span class="relative text-[7rem] leading-none drop-shadow-sm">' + dish.emoji + "</span>" +
            (badges ? '<div class="absolute left-4 top-4 flex gap-1.5">' + badges + "</div>" : "") +
            '<div data-stamp="like" class="pointer-events-none absolute right-5 top-5 rotate-12 rounded-xl border-4 border-leaf px-3 py-1 font-display text-xl font-extrabold uppercase text-leaf opacity-0">' + t("like") + "</div>" +
            '<div data-stamp="nope" class="pointer-events-none absolute left-5 top-5 -rotate-12 rounded-xl border-4 border-coral px-3 py-1 font-display text-xl font-extrabold uppercase text-coral opacity-0">' + t("dislike") + "</div>" +
          "</div>" +
          '<div class="flex flex-1 flex-col justify-center px-6">' +
            '<h3 class="font-display text-2xl font-bold leading-tight text-ink">' + esc(L(dish.name)) + "</h3>" +
            '<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-muted">' +
              "<span>🔥 " + dish.kcal + " " + t("kcal") + "</span>" +
              "<span>⏱ " + dish.min + " " + t("min") + "</span>" +
              "<span>💪 " + dish.protein + " г " + t("proteinShort") + "</span>" +
              '<span class="text-leaf">💳 ' + money(dishPrice(dish)) + "</span>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function paintDeck() {
    const deck = state.deck, idx = state.idx;
    const upcoming = [];
    for (let i = Math.min(idx + 2, deck.length - 1); i >= idx; i--) upcoming.push({ dish: deck[i], depth: i - idx });
    document.getElementById("deck").innerHTML = upcoming.map((u) => cardHTML(u.dish, u.depth)).join("");
    const counter = document.getElementById("counter");
    if (counter) counter.textContent = Math.min(idx + 1, deck.length) + " / " + deck.length;
    bindDrag();
  }

  function renderSwipe() {
    mount(
      header({ startOver: true }) +
      '<section class="mx-auto flex max-w-md flex-col px-5 py-6">' +
        '<div class="mb-4 text-center">' +
          '<h1 class="font-display text-xl font-extrabold tracking-tight text-ink">' + t("swipeHint") + "</h1>" +
          '<p class="mt-1 text-sm text-muted">' + t("swipeSub") + "</p>" +
        "</div>" +
        '<div id="deck" class="relative mx-auto h-[440px] w-full max-w-[330px]"></div>' +
        '<div class="mt-7 flex items-center justify-center gap-6">' +
          '<button data-action="dislike" aria-label="' + t("dislike") + '" class="flex h-16 w-16 items-center justify-center rounded-full border-2 border-coral/30 bg-white text-2xl text-coral shadow-soft transition-all hover:scale-110 active:scale-95">✕</button>' +
          '<span id="counter" class="font-display text-sm font-bold text-muted"></span>' +
          '<button data-action="like" aria-label="' + t("like") + '" class="flex h-16 w-16 items-center justify-center rounded-full bg-leaf text-2xl text-cream shadow-card transition-all hover:scale-110 hover:bg-forest active:scale-95">♥</button>' +
        "</div>" +
      "</section>"
    );
    paintDeck();
  }

  /* drag handling on the top card */
  let drag = null;
  function bindDrag() {
    const card = document.querySelector('[data-card="1"]');
    if (!card) return;
    card.style.touchAction = "pan-y";
    card.addEventListener("pointerdown", (e) => {
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0 };
      card.setPointerCapture(e.pointerId);
      card.style.transition = "none";
    });
    card.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      card.style.transform = "translate(" + drag.dx + "px," + dy + "px) rotate(" + drag.dx * 0.06 + "deg)";
      const like = card.querySelector('[data-stamp="like"]'), nope = card.querySelector('[data-stamp="nope"]');
      if (like) like.style.opacity = Math.max(0, Math.min(1, drag.dx / 100));
      if (nope) nope.style.opacity = Math.max(0, Math.min(1, -drag.dx / 100));
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = drag.dx; drag = null;
      card.style.transition = "transform .3s cubic-bezier(.2,.7,.3,1), opacity .3s";
      if (Math.abs(dx) > 110) doSwipe(dx > 0 ? "right" : "left");
      else card.style.transform = "translate(0,0) rotate(0)";
    };
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
  }

  function doSwipe(dir) {
    const card = document.querySelector('[data-card="1"]');
    const dish = state.deck[state.idx];
    if (!dish) return;
    if (dir === "right") state.liked.push(dish); else state.disliked.push(dish);
    if (card) {
      card.style.transition = "transform .35s ease-in, opacity .35s";
      card.style.transform = "translate(" + (dir === "right" ? 600 : -600) + "px,-40px) rotate(" + (dir === "right" ? 35 : -35) + "deg)";
      card.style.opacity = "0";
    }
    setTimeout(() => {
      state.idx++;
      if (state.idx >= state.deck.length) go("building");
      else paintDeck();
    }, dir && card ? 260 : 0);
  }

  /* ===================== SCREEN: building (loading) ======================= */
  function renderBuilding() {
    mount(
      header() +
      '<section class="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">' +
        '<div class="relative mb-8 flex h-24 w-24 items-center justify-center">' +
          '<div class="absolute inset-0 animate-spin rounded-full border-4 border-leaf/20 border-t-leaf" style="animation-duration:1s"></div>' +
          '<span class="text-4xl">🥗</span>' +
        "</div>" +
        '<h2 id="loadmsg" class="font-display text-2xl font-extrabold tracking-tight text-ink">' + t("loading1") + "</h2>" +
        '<p class="mt-3 max-w-xs text-muted">' + t("loadingSub") + "</p>" +
      "</section>"
    );
    setTimeout(() => { const m = document.getElementById("loadmsg"); if (m) m.textContent = t("loading2"); }, 950);
    setTimeout(() => { try { state.plan = generatePlan(); go("plan"); } catch (e) { go("error"); } }, 2000);
  }

  /* ---- plan generation --------------------------------------------------- */
  function dailyTarget() {
    const q = state.q;
    let bmr = 10 * q.weight + 6.25 * q.height - 5 * q.age + (q.gender === "male" ? 5 : -161);
    let tdee = bmr * CONFIG.activityMult[q.activity] + CONFIG.goalAdj[q.goal];
    return Math.max(CONFIG.minKcal, Math.round(tdee / 10) * 10);
  }
  function generatePlan() {
    const target = dailyTarget();
    const likedIds = new Set(state.liked.map((d) => d.id));
    const slotTarget = {};
    SLOTS.forEach((s) => (slotTarget[s] = target * CONFIG.mealSplit[s]));

    // ranked candidate list per slot: liked first, then closeness to slot kcal
    const ranked = {};
    SLOTS.forEach((slot) => {
      let cands = DISHES.filter((d) => d.cat === slot && dishAllowed(d));
      if (!cands.length) cands = DISHES.filter((d) => d.cat === slot);
      cands.sort((a, b) => {
        const la = likedIds.has(a.id) ? 0 : 1, lb = likedIds.has(b.id) ? 0 : 1;
        if (la !== lb) return la - lb;
        return Math.abs(a.kcal - slotTarget[slot]) - Math.abs(b.kcal - slotTarget[slot]);
      });
      ranked[slot] = cands;
    });

    const days = [];
    for (let d = 0; d < 7; d++) {
      // pick a dish per slot (liked-first, close to slot kcal, no consecutive repeats)
      const picks = {};
      SLOTS.forEach((slot) => {
        const list = ranked[slot];
        const topN = Math.max(1, Math.min(5, list.length));
        let dish = list[d % topN];
        if (d > 0 && days[d - 1][slot].dish.id === dish.id && topN > 1) dish = list[(d + 1) % topN];
        picks[slot] = dish;
      });
      // scale portions so the day roughly hits the daily target
      const raw = SLOTS.reduce((s, slot) => s + picks[slot].kcal, 0);
      const factor = Math.max(0.75, Math.min(1.75, target / raw));
      const day = { factor: factor, total: 0 };
      SLOTS.forEach((slot) => {
        const kcal = Math.round((picks[slot].kcal * factor) / 10) * 10;
        day[slot] = { dish: picks[slot], kcal: kcal };
        day.total += kcal;
      });
      days.push(day);
    }

    // shopping list: aggregate ingredients across the week, scaled by each day's portion factor
    const agg = {};
    days.forEach((day) => SLOTS.forEach((slot) => {
      day[slot].dish.ing.forEach((it) => {
        agg[it.id] = (agg[it.id] || 0) + it.qty * day.factor;
      });
    }));
    const shopping = Object.keys(agg).map((id) => {
      const ing = ING[id];
      return { name: L(ing), unit: ing.unit, qty: agg[id], price: agg[id] * ing.price };
    }).sort((a, b) => b.price - a.price);
    const basket = shopping.reduce((s, l) => s + l.price, 0);

    return { target, days, shopping, basket };
  }

  /* ===================== SCREEN: plan ===================================== */
  function chip(emoji, text, tone) {
    const cls = tone === "bad" ? "border-coral/30 bg-coral/5 text-ink" : "border-leaf/20 bg-leaf/10 text-forest";
    return '<span class="inline-flex items-center gap-1.5 rounded-full border ' + cls + ' px-3 py-1 text-sm font-semibold">' + emoji + " " + esc(text) + "</span>";
  }
  function mealRow(slot, meal) {
    const dish = meal.dish;
    return (
      '<div class="flex items-center gap-3 py-2">' +
        '<span class="text-2xl">' + dish.emoji + "</span>" +
        '<div class="min-w-0 flex-1">' +
          '<div class="text-xs font-bold uppercase tracking-widest text-leaf">' + t(slot) + "</div>" +
          '<div class="truncate font-semibold text-ink">' + esc(L(dish.name)) + "</div>" +
        "</div>" +
        '<span class="shrink-0 text-sm font-semibold text-muted">' + meal.kcal + " " + t("kcal") + "</span>" +
      "</div>"
    );
  }
  function renderPlan() {
    const p = state.plan;
    const likeChips = state.liked.map((d) => chip("👍", L(d.name), "good")).join("") || '<span class="text-sm text-muted">—</span>';
    const dislikeChips = state.disliked.map((d) => chip("👎", L(d.name), "bad")).join("") || '<span class="text-sm text-muted">—</span>';

    const dayCards = p.days.map((day, i) =>
      '<div class="rounded-3xl border border-ink/5 bg-white p-5 shadow-soft">' +
        '<div class="mb-2 flex items-baseline justify-between">' +
          '<h3 class="font-display text-lg font-bold text-ink">' + t("day") + " " + (i + 1) + "</h3>" +
          '<span class="text-sm font-semibold text-muted">' + day.total + " " + t("kcal") + "</span>" +
        "</div>" +
        '<div class="divide-y divide-ink/5">' + SLOTS.map((s) => mealRow(s, day[s])).join("") + "</div>" +
      "</div>"
    ).join("");

    const shopRows = p.shopping.map((l) =>
      '<div class="flex items-center gap-3 py-2.5">' +
        '<span class="flex-1 font-medium text-ink">' + esc(l.name) + "</span>" +
        '<span class="text-sm text-muted">' + qtyDisplay(l.unit, l.qty) + "</span>" +
        '<span class="w-20 text-right font-semibold text-ink">' + money(l.price) + "</span>" +
      "</div>"
    ).join("");

    mount(
      header({ startOver: true }) +
      '<section class="mx-auto max-w-3xl px-5 py-8">' +
        '<div class="mb-6 text-center">' +
          '<span class="mb-3 inline-flex items-center gap-2 rounded-full border border-leaf/20 bg-leaf/10 px-4 py-1.5 text-sm font-semibold text-forest">🎉 ' + t("ready") + "</span>" +
          '<h1 class="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">' + t("planTitle") + "</h1>" +
        "</div>" +

        // target + taste profile
        '<div class="grid gap-4 sm:grid-cols-2">' +
          '<div class="rounded-3xl bg-ink p-6 text-cream shadow-card">' +
            '<div class="text-sm font-semibold uppercase tracking-widest text-cream/60">' + t("dailyTarget") + "</div>" +
            '<div class="mt-1 font-display text-4xl font-extrabold">' + p.target + ' <span class="text-xl text-cream/70">' + t("kcal") + "/" + t("perDay") + "</span></div>" +
          "</div>" +
          '<div class="rounded-3xl border border-ink/5 bg-white p-6 shadow-soft">' +
            '<div class="text-sm font-bold text-ink">' + t("tasteProfile") + "</div>" +
            '<div class="mt-2 text-xs font-semibold uppercase tracking-widest text-leaf">' + t("youLike") + "</div>" +
            '<div class="mt-1 flex flex-wrap gap-1.5">' + likeChips + "</div>" +
            '<div class="mt-3 text-xs font-semibold uppercase tracking-widest text-muted">' + t("youDislike") + "</div>" +
            '<div class="mt-1 flex flex-wrap gap-1.5">' + dislikeChips + "</div>" +
          "</div>" +
        "</div>" +

        // 7-day plan
        '<h2 class="mb-4 mt-10 font-display text-2xl font-extrabold tracking-tight text-ink">📅 ' + t("weekMenu") + "</h2>" +
        '<div class="grid gap-4 sm:grid-cols-2">' + dayCards + "</div>" +

        // shopping list
        '<h2 class="mb-4 mt-10 font-display text-2xl font-extrabold tracking-tight text-ink">🛒 ' + t("shoppingList") + "</h2>" +
        '<div class="rounded-3xl border border-ink/5 bg-white p-6 shadow-soft">' +
          '<div class="divide-y divide-ink/5">' + shopRows + "</div>" +
          '<div class="mt-4 flex items-center justify-between border-t-2 border-ink/10 pt-4">' +
            '<span class="font-display text-lg font-bold text-ink">' + t("weeklyBasket") + ' <span class="text-sm font-semibold text-muted">· ' + p.shopping.length + " " + t("positions") + "</span></span>" +
            '<span class="font-display text-2xl font-extrabold text-leaf">≈ ' + money(p.basket) + "</span>" +
          "</div>" +
        "</div>" +

        // CTAs
        '<div class="mt-10 flex flex-col gap-3 sm:flex-row sm:justify-center">' +
          '<button data-action="gotoCooks" class="rounded-full bg-coral px-8 py-4 font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 active:scale-95">' + t("cooksBtn") + "</button>" +
          '<button data-action="newPlan" class="rounded-full border-2 border-ink/15 bg-white px-8 py-4 font-semibold text-ink transition-all hover:border-ink/40">↻ ' + t("newPlan") + "</button>" +
        "</div>" +
      "</section>"
    );
  }

  /* ===================== SCREEN: cooks ==================================== */
  function renderCooks() {
    const fromPlan = !!state.plan;
    const cards = COOKS.map((c) => {
      const wa = "https://wa.me/" + c.phone.replace(/[^0-9]/g, "");
      return (
        '<div class="rounded-3xl border border-ink/5 bg-white p-5 shadow-soft">' +
          '<div class="flex items-center gap-4">' +
            (c.photo
              ? '<img src="' + c.photo + '" alt="' + esc(c.name) + '" loading="lazy" class="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-ink/5">'
              : '<span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-leaf/10 text-3xl">' + c.emoji + "</span>") +
            '<div class="min-w-0 flex-1">' +
              '<div class="flex items-center gap-2">' +
                '<h3 class="font-display text-lg font-bold text-ink">' + esc(c.name) + "</h3>" +
                '<span class="text-sm font-semibold text-coral">★ ' + c.rating.toFixed(2) + "</span>" +
                '<span class="text-xs text-muted">· ' + c.reviews + " " + t("reviews") + "</span>" +
              "</div>" +
              '<p class="truncate text-sm text-muted">' + esc(L(c.spec)) + "</p>" +
            "</div>" +
            '<div class="shrink-0 text-right">' +
              '<div class="font-display font-bold text-ink">' + money(c.price) + "</div>" +
              '<div class="text-xs text-muted">' + t("perPortion") + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="mt-4 flex gap-2">' +
            '<a href="tel:' + c.phone + '" class="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-leaf px-4 py-2.5 text-sm font-semibold text-cream transition-all hover:bg-forest">📞 ' + t("call") + "</a>" +
            '<a href="' + wa + '" target="_blank" rel="noopener" class="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5">💬 WhatsApp</a>' +
          "</div>" +
        "</div>"
      );
    }).join("");

    mount(
      header({ startOver: true }) +
      '<section class="mx-auto max-w-3xl px-5 py-8">' +
        '<div class="mb-6 text-center">' +
          '<h1 class="font-display text-3xl font-extrabold tracking-tight text-ink">' + t("cooksTitle") + "</h1>" +
          '<p class="mt-2 text-muted">' + t("cooksSub") + "</p>" +
        "</div>" +
        '<div class="grid gap-4 sm:grid-cols-2">' + cards + "</div>" +
        '<div class="mt-8 text-center">' +
          '<button data-action="' + (fromPlan ? "backToPlan" : "startOver") + '" class="rounded-full border-2 border-ink/15 bg-white px-8 py-3.5 font-semibold text-ink transition-all hover:border-ink/40">← ' + (fromPlan ? t("backToPlan") : t("startOver")) + "</button>" +
        "</div>" +
      "</section>"
    );
  }

  /* ===================== SCREEN: error ==================================== */
  function renderError() {
    mount(
      header({ startOver: true }) +
      '<section class="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">' +
        '<span class="text-5xl">😔</span>' +
        '<h2 class="mt-4 font-display text-2xl font-extrabold text-ink">' + t("error") + "</h2>" +
        '<button data-action="tryAgain" class="mt-6 rounded-full bg-leaf px-8 py-3.5 font-semibold text-cream shadow-soft transition-all hover:bg-forest">' + t("tryAgain") + "</button>" +
      "</section>"
    );
  }

  /* ---- router ------------------------------------------------------------ */
  function render() {
    switch (state.screen) {
      case "lang": return renderLang();
      case "quiz": return renderQuiz();
      case "swipe": return renderSwipe();
      case "building": return renderBuilding();
      case "plan": return renderPlan();
      case "cooks": return renderCooks();
      case "error": return renderError();
      default: return renderLang();
    }
  }

  /* ---- actions (event delegation) ---------------------------------------- */
  app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action, arg = el.dataset.arg;
    switch (a) {
      case "setLang": state.lang = arg; state.screen = "quiz"; state.step = 0; render(); break;
      case "quizNext": if (state.step < 2) { state.step++; render(); } break;
      case "quizBack": if (state.step > 0) { state.step--; render(); } break;
      case "setGender": state.q.gender = arg; render(); break;
      case "setGoal": state.q.goal = arg; render(); break;
      case "setAct": state.q.activity = arg; render(); break;
      case "toggleRestr": {
        if (arg === "none") state.q.restr = [];
        else { const i = state.q.restr.indexOf(arg); if (i > -1) state.q.restr.splice(i, 1); else state.q.restr.push(arg); }
        render(); break;
      }
      case "build": buildDeck(); go("swipe"); break;
      case "like": doSwipe("right"); break;
      case "dislike": doSwipe("left"); break;
      case "gotoCooks": go("cooks"); break;
      case "backToPlan": go("plan"); break;
      case "newPlan": state.plan = generatePlan(); go("plan"); break;
      case "tryAgain": go("building"); break;
      case "startOver":
        state.screen = "lang"; state.step = 0; state.plan = null;
        state.q.restr = []; state.q.dislikes = "";
        render(); break;
    }
  });
  app.addEventListener("input", (e) => {
    const el = e.target.closest("[data-field]");
    if (!el) return;
    const f = el.dataset.field;
    if (f === "dislikes") { state.q.dislikes = el.value; return; }
    state.q[f] = Number(el.value);
    const out = app.querySelector('[data-out="' + f + '"]');
    if (out) out.textContent = el.value;
  });

  /* ---- boot -------------------------------------------------------------- */
  function boot() {
    if (location.hash.replace("#", "") === "cooks") { state.screen = "cooks"; }
    render();
  }
  boot();
})();
