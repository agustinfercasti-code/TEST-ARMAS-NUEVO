/* Test Armas · Temas I al VII (v2)
 * Modos: Test por tema · Combinar temas · Todo el banco junto (423)
 * Extras: Banco de fallos (pendientes + históricos) · Gráficos por tema en cada test · Autoguardado
 */
(() => {
  "use strict";

  const STORAGE_KEY = "test_armas_progreso_v2";
  const LEGACY_KEY = "test_armas_progreso_v1";
  const SESSION_KEY = "test_armas_sesion_v2";
  const THEME_KEY = "test_armas_tema_ui";

  const KIND_LABELS = {
    "by-topic": "Por tema",
    "combine": "Combinado",
    "full-bank": "Todo el banco",
    "wrong": "Repaso de fallos"
  };

  function makeDefaultProgress() {
    return {
      wrongIds: [],       // Falladas pendientes de dominar
      wrongHistory: {},   // { [qId]: { count, lastWrongAt, lastCorrectAt, status: "pending"|"mastered" } }
      starredIds: [],
      topicStats: {},     // { "1": { ok, ko }, ... }
      history: []         // [{ id, date, kind, kindDetail, mode, topics, topicNums, total, ok, ko, blank, pct, seconds, passPct, pass, byTopic, review }]
    };
  }

  let allQuestions = [];
  let qById = new Map();
  let topicsMeta = [];
  let progress = loadProgress();

  // Estado de sesión activa y resultados mostrados
  let session = null;
  let timerInterval = null;
  let lastConfig = null;
  let activeResultRecord = null;
  let activeResultFromHistory = false;
  let activeResultItems = [];
  let wrongFilterStatus = "pending";

  // Utilidades seguras
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getEl(id) { return document.getElementById(id); }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function formatTime(totalSec) {
    const s = Math.max(0, Math.floor(totalSec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function formatDateShort(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return String(iso || "");
    return d.toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
  }

  function getGlobalSettings() {
    const passRaw = Number(getEl("opt-pass").value);
    const passPct = Math.max(1, Math.min(100, isNaN(passRaw) || passRaw <= 0 ? 80 : passRaw));
    return {
      mode: getEl("opt-mode").value,
      timerMinutes: Number(getEl("opt-timer").value) || 0,
      passPct,
      shuffleQuestions: getEl("opt-shuffle-q").checked,
      shuffleOptions: getEl("opt-shuffle-o").checked
    };
  }

  // Persistencia con migración automática desde v1
  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return normalizeProgress(JSON.parse(raw));
      }
      const oldRaw = localStorage.getItem(LEGACY_KEY);
      if (oldRaw) {
        const migrated = normalizeProgress(JSON.parse(oldRaw));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    } catch {
      // Modo privado o corrupto
    }
    return makeDefaultProgress();
  }

  function normalizeProgress(parsed) {
    const def = makeDefaultProgress();
    if (!parsed || typeof parsed !== "object") return def;
    const wrongIds = Array.isArray(parsed.wrongIds) ? [...new Set(parsed.wrongIds)] : [];
    const wrongHistory = parsed.wrongHistory && typeof parsed.wrongHistory === "object"
      ? { ...parsed.wrongHistory }
      : {};
    // Asegurar que todo wrongId esté reflejado en wrongHistory
    for (const id of wrongIds) {
      if (!wrongHistory[id]) {
        wrongHistory[id] = { count: 1, lastWrongAt: new Date().toISOString(), lastCorrectAt: null, status: "pending" };
      }
    }
    return {
      wrongIds,
      wrongHistory,
      starredIds: Array.isArray(parsed.starredIds) ? [...new Set(parsed.starredIds)] : [],
      topicStats: parsed.topicStats && typeof parsed.topicStats === "object" ? parsed.topicStats : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 150) : []
    };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Si se llena el espacio, recortar listas de revisión en tests antiguos manteniendo sus gráficos byTopic
      try {
        for (let i = 15; i < progress.history.length; i++) {
          if (progress.history[i].review) delete progress.history[i].review;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
      } catch {
        // Sin espacio disponible
      }
    }
  }

  function saveActiveSession() {
    if (!session) return;
    try {
      const compact = {
        meta: session.meta,
        index: session.index,
        mode: session.mode,
        passPct: session.passPct,
        timerSecondsLeft: session.timerSecondsLeft,
        elapsedSoFar: Math.round((Date.now() - session.startedAt) / 1000) + (session.prevElapsed || 0),
        items: session.items.map(it => ({
          id: it.question.id,
          optOrder: it.options.map(o => o.origLetter),
          userAnswer: it.userAnswer,
          locked: it.locked
        }))
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(compact));
    } catch {
      // Ignorar fallo de cuota
    }
  }

  function loadActiveSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.items) || data.items.length === 0) return null;
      return data;
    } catch {
      return null;
    }
  }

  function clearActiveSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }

  function updateWrongBadge() {
    const n = progress.wrongIds.length;
    const badge = getEl("nav-wrong-badge");
    badge.textContent = n;
    badge.hidden = n === 0;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    getEl("theme-icon").textContent = theme === "dark" ? "☀" : "☾";
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }

  function showView(name) {
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    const target = getEl(`view-${name}`);
    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-btn").forEach(btn => {
      const activeNav = name === "results" && activeResultFromHistory ? "stats" : name;
      btn.classList.toggle("active", btn.dataset.view === activeNav);
    });

    updateWrongBadge();
    if (name === "setup") renderSetupView();
    if (name === "wrong") renderWrongBank();
    if (name === "bank") renderBank();
    if (name === "stats") renderStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setSetupMode(mode) {
    document.querySelectorAll(".mode-card").forEach(btn => {
      const isAct = btn.dataset.setupMode === mode;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    });
    document.querySelectorAll(".setup-panel").forEach(p => {
      p.classList.toggle("active", p.id === `panel-${mode}`);
    });
    if (mode === "combine") updateCombinePreview();
  }

  // Carga de datos
  async function initData() {
    if (Array.isArray(window.PREGUNTAS_DATA) && window.PREGUNTAS_DATA.length > 0) {
      allQuestions = window.PREGUNTAS_DATA;
    } else {
      const res = await fetch("data/preguntas.json");
      allQuestions = await res.json();
    }

    qById = new Map();
    const map = new Map();
    for (const q of allQuestions) {
      qById.set(q.id, q);
      if (!map.has(q.tema_num)) {
        map.set(q.tema_num, { num: q.tema_num, label: q.tema, title: q.tema_titulo, count: 0 });
      }
      map.get(q.tema_num).count++;
    }
    topicsMeta = [...map.values()].sort((a, b) => a.num - b.num);

    // Poblar selects de filtro por tema
    const topicOptionsHtml = `<option value="all">Todos los temas (${allQuestions.length})</option>` +
      topicsMeta.map(t => `<option value="${t.num}">${esc(t.label)} — ${esc(t.title)} (${t.count})</option>`).join("");
    getEl("bank-topic").innerHTML = topicOptionsHtml;
    getEl("wrong-topic").innerHTML = `<option value="all">Todos los temas</option>` +
      topicsMeta.map(t => `<option value="${t.num}">${esc(t.label)} — ${esc(t.title)}</option>`).join("");
    getEl("evo-topic-filter").innerHTML = `<option value="all">Nota global del test</option>` +
      topicsMeta.map(t => `<option value="${t.num}">${esc(t.label)} — ${esc(t.title)}</option>`).join("");
  }

  // --- VISTA SETUP ---
  function renderSetupView() {
    getEl("kpi-total").textContent = allQuestions.length;
    getEl("kpi-wrong").textContent = progress.wrongIds.length;
    getEl("kpi-tests").textContent = progress.history.length;

    let okSum = 0, koSum = 0;
    for (const k of Object.keys(progress.topicStats)) {
      okSum += progress.topicStats[k].ok || 0;
      koSum += progress.topicStats[k].ko || 0;
    }
    const tot = okSum + koSum;
    getEl("kpi-acc").textContent = tot > 0 ? `${Math.round((okSum / tot) * 100)}%` : "—";

    // Banner de sesión guardada
    const saved = loadActiveSession();
    const banner = getEl("resume-banner");
    if (saved) {
      const answered = saved.items.filter(it => it.userAnswer !== null).length;
      banner.hidden = false;
      getEl("resume-banner-info").textContent =
        `${saved.meta?.kindDetail || "Test en curso"} · Pregunta ${saved.index + 1} de ${saved.items.length} (${answered} respondidas) · Modo ${saved.mode === "study" ? "Estudio" : "Examen"}.`;
    } else {
      banner.hidden = true;
    }

    renderTopicCards();
    updateCombinePreview();
    renderFullBankPanel();
  }

  function renderTopicCards() {
    const grid = getEl("topic-cards-grid");
    const wrongSet = new Set(progress.wrongIds);
    const passPct = getGlobalSettings().passPct;

    grid.innerHTML = topicsMeta.map(t => {
      const st = progress.topicStats[String(t.num)] || { ok: 0, ko: 0 };
      const attempts = st.ok + st.ko;
      const pct = attempts > 0 ? Math.round((st.ok / attempts) * 100) : null;
      const wrongInTopic = allQuestions.filter(q => q.tema_num === t.num && wrongSet.has(q.id)).length;
      const barCls = pct === null ? "" : (pct >= passPct ? "pass" : (pct >= passPct - 15 ? "warn" : "low"));

      return `
        <div class="tcard">
          <div>
            <div class="tcard-top">
              <div class="tcard-title">${esc(t.label)}</div>
              <span class="tcard-count">${t.count} preg.</span>
            </div>
            <div class="tcard-sub">${esc(t.title)}</div>
          </div>

          <div class="tcard-progress">
            <div class="tcard-bar">
              <div class="tcard-bar-fill ${barCls}" style="width:${pct ?? 0}%"></div>
            </div>
            <div class="tcard-stats">
              <span>${pct !== null ? `Precisión: ${pct}% (${st.ok}/${attempts})` : "Sin intentos aún"}</span>
              <span>${wrongInTopic > 0 ? `${wrongInTopic} fallos` : "Sin fallos"}</span>
            </div>
          </div>

          <div class="tcard-actions">
            <button class="btn btn-primary btn-sm" data-start-topic="${t.num}" type="button">Hacer test</button>
            ${wrongInTopic > 0 ? `<button class="btn btn-danger-soft btn-sm" data-start-topic-wrong="${t.num}" type="button">Fallos (${wrongInTopic})</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll("[data-start-topic]").forEach(btn => {
      btn.addEventListener("click", () => {
        const tnum = Number(btn.dataset.startTopic);
        const tmeta = topicsMeta.find(x => x.num === tnum);
        const g = getGlobalSettings();
        const cntVal = getEl("topic-count").value;
        const pool = allQuestions.filter(q => q.tema_num === tnum);
        launchSession({
          kind: "by-topic",
          kindDetail: `${tmeta.label}`,
          topicNums: [tnum],
          count: cntVal,
          ...g
        }, pool);
      });
    });

    grid.querySelectorAll("[data-start-topic-wrong]").forEach(btn => {
      btn.addEventListener("click", () => {
        const tnum = Number(btn.dataset.startTopicWrong);
        const tmeta = topicsMeta.find(x => x.num === tnum);
        const g = getGlobalSettings();
        const wrongSetLocal = new Set(progress.wrongIds);
        const pool = allQuestions.filter(q => q.tema_num === tnum && wrongSetLocal.has(q.id));
        launchSession({
          kind: "wrong",
          kindDetail: `Fallos ${tmeta.label}`,
          topicNums: [tnum],
          count: "all",
          ...g
        }, pool);
      });
    });
  }

  function renderCombineTopicsList() {
    const list = getEl("combine-topics-list");
    list.innerHTML = topicsMeta.map(t => `
      <label class="topic-item checked">
        <input type="checkbox" value="${t.num}" checked />
        <div class="topic-item-text">
          <strong>${esc(t.label)}</strong>
          <span>${esc(t.title)}</span>
        </div>
        <span class="topic-count">${t.count}</span>
      </label>
    `).join("");

    list.querySelectorAll("input[type='checkbox']").forEach(cb => {
      cb.addEventListener("change", () => {
        cb.closest(".topic-item").classList.toggle("checked", cb.checked);
        updateCombinePreview();
      });
    });
  }

  function getCombineSelectedNums() {
    return [...document.querySelectorAll("#combine-topics-list input[type='checkbox']:checked")].map(c => Number(c.value));
  }

  function getCombinePool(topicNums, source) {
    const setT = new Set(topicNums);
    const setW = new Set(progress.wrongIds);
    const setS = new Set(progress.starredIds);
    return allQuestions.filter(q => {
      if (!setT.has(q.tema_num)) return false;
      if (source === "wrong") return setW.has(q.id);
      if (source === "starred") return setS.has(q.id);
      return true;
    });
  }

  function updateCombinePreview() {
    const nums = getCombineSelectedNums();
    const source = getEl("comb-source").value;
    const dist = getEl("comb-distribution").value;
    const isBalanced = dist === "balanced";

    getEl("comb-count").closest(".field").hidden = isBalanced;
    getEl("comb-per-topic-wrap").hidden = !isBalanced;

    const pool = getCombinePool(nums, source);
    const srcText = source === "wrong" ? "falladas pendientes" : (source === "starred" ? "marcadas" : "disponibles");
    getEl("combine-pool-info").textContent = `${nums.length} tema(s) seleccionado(s) · ${pool.length} preguntas ${srcText}.`;
    getEl("combine-msg").textContent = "";

    const preview = getEl("combine-preview");
    if (nums.length === 0) {
      preview.innerHTML = `<strong>Selecciona al menos un tema</strong> para ver el reparto.`;
      return;
    }

    if (isBalanced) {
      const perTopic = Math.max(1, Number(getEl("comb-per-topic").value) || 5);
      let estTotal = 0;
      const chips = nums.map(n => {
        const meta = topicsMeta.find(t => t.num === n);
        const avail = pool.filter(q => q.tema_num === n).length;
        const take = Math.min(perTopic, avail);
        estTotal += take;
        return `<span class="mini-chip">${esc(meta.label)}: ${take}</span>`;
      }).join("");
      preview.innerHTML = `<strong>Reparto equitativo (~${estTotal} preguntas):</strong><div class="preview-chips">${chips}</div>`;
    } else {
      const countVal = getEl("comb-count").value;
      const totalTake = countVal === "all" ? pool.length : Math.min(Number(countVal), pool.length);
      const chips = nums.map(n => {
        const meta = topicsMeta.find(t => t.num === n);
        const avail = pool.filter(q => q.tema_num === n).length;
        return `<span class="mini-chip">${esc(meta.label)} (${avail} disp.)</span>`;
      }).join("");
      preview.innerHTML = `<strong>Mezcla aleatoria de ${totalTake} preguntas</strong> entre los temas elegidos:<div class="preview-chips">${chips}</div>`;
    }
  }

  function renderFullBankPanel() {
    getEl("full-bank-num").textContent = allQuestions.length;
    getEl("full-bank-breakdown").innerHTML = topicsMeta
      .map(t => `<span class="mini-chip">${esc(t.label)}: ${t.count}</span>`)
      .join("");
  }

  // --- SESIÓN DE TEST ---
  function buildItemFromQuestion(q, shuffleOptions, presetOrder = null) {
    const letters = ["A", "B", "C"];
    let order = presetOrder;
    if (!order) {
      order = shuffleOptions ? shuffle(letters) : letters.slice();
    }
    const options = order.map((origLetter, idx) => ({
      letter: letters[idx],
      origLetter,
      text: q.opciones[origLetter],
      isValid: q.valida === origLetter
    }));
    const validLetter = options.find(o => o.isValid).letter;
    return {
      question: q,
      options,
      validLetter,
      userAnswer: null,
      locked: false
    };
  }

  function launchSession(config, poolQuestions) {
    if (!poolQuestions || poolQuestions.length === 0) {
      alert("No hay preguntas disponibles para iniciar este test.");
      return;
    }

    let pool = poolQuestions.slice();
    if (config.distribution === "balanced" && Array.isArray(config.topicNums)) {
      const perTopic = Math.max(1, Number(config.perTopic) || 5);
      const picked = [];
      for (const tnum of config.topicNums) {
        let sub = pool.filter(q => q.tema_num === tnum);
        if (config.shuffleQuestions) sub = shuffle(sub);
        picked.push(...sub.slice(0, perTopic));
      }
      pool = config.shuffleQuestions ? shuffle(picked) : picked;
    } else {
      if (config.shuffleQuestions) pool = shuffle(pool);
      if (config.count && config.count !== "all") {
        pool = pool.slice(0, Math.min(Number(config.count), pool.length));
      }
    }

    if (pool.length === 0) {
      alert("No hay preguntas suficientes con esa configuración.");
      return;
    }

    lastConfig = { ...config, explicitPoolIds: config.kind === "wrong" ? pool.map(q => q.id) : null };
    stopTimer();

    session = {
      meta: {
        kind: config.kind || "combine",
        kindDetail: config.kindDetail || KIND_LABELS[config.kind] || "Test",
        topicNums: [...new Set(pool.map(q => q.tema_num))].sort((a, b) => a - b)
      },
      items: pool.map(q => buildItemFromQuestion(q, Boolean(config.shuffleOptions))),
      index: 0,
      mode: config.mode || "study",
      passPct: config.passPct || 80,
      timerSecondsLeft: (config.timerMinutes || 0) > 0 ? config.timerMinutes * 60 : null,
      startedAt: Date.now(),
      prevElapsed: 0
    };

    saveActiveSession();
    openQuizUI();
  }

  function resumeSavedSession() {
    const data = loadActiveSession();
    if (!data) return;
    const restored = [];
    for (const row of data.items) {
      const q = qById.get(row.id);
      if (!q) continue;
      const it = buildItemFromQuestion(q, false, row.optOrder);
      it.userAnswer = row.userAnswer;
      it.locked = Boolean(row.locked);
      restored.push(it);
    }
    if (restored.length === 0) {
      clearActiveSession();
      renderSetupView();
      return;
    }
    stopTimer();
    session = {
      meta: data.meta || { kind: "combine", kindDetail: "Test recuperado", topicNums: [...new Set(restored.map(i => i.question.tema_num))] },
      items: restored,
      index: Math.min(Math.max(0, data.index || 0), restored.length - 1),
      mode: data.mode || "study",
      passPct: data.passPct || 80,
      timerSecondsLeft: typeof data.timerSecondsLeft === "number" ? data.timerSecondsLeft : null,
      startedAt: Date.now(),
      prevElapsed: data.elapsedSoFar || 0
    };
    openQuizUI();
  }

  function openQuizUI() {
    getEl("quiz-kind-badge").textContent = session.meta.kindDetail;
    getEl("quiz-mode-badge").textContent = session.mode === "study" ? "Estudio" : "Examen";
    getEl("quiz-study-counters").style.visibility = session.mode === "study" ? "visible" : "hidden";

    if (session.timerSecondsLeft !== null) {
      getEl("quiz-timer").hidden = false;
      getEl("quiz-timer").textContent = formatTime(session.timerSecondsLeft);
      timerInterval = setInterval(() => {
        if (!session) return;
        session.timerSecondsLeft--;
        getEl("quiz-timer").textContent = formatTime(session.timerSecondsLeft);
        if (session.timerSecondsLeft <= 0) {
          stopTimer();
          finishSession();
        }
      }, 1000);
    } else {
      getEl("quiz-timer").hidden = true;
    }

    showView("quiz");
    renderCurrentQuestion();
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function renderCurrentQuestion() {
    const item = session.items[session.index];
    const q = item.question;
    const total = session.items.length;

    getEl("quiz-progress-text").textContent = `Pregunta ${session.index + 1} de ${total}`;
    getEl("progress-fill").style.width = `${Math.round(((session.index + 1) / total) * 100)}%`;

    getEl("q-tema").textContent = q.tema;
    getEl("q-id").textContent = q.id;
    getEl("q-apartado").textContent = q.apartado || q.tema_titulo;
    getEl("q-apartado").hidden = !(q.apartado || q.tema_titulo);
    getEl("q-text").textContent = `${q.num}. ${q.pregunta}`;

    const isStarred = progress.starredIds.includes(q.id);
    const starBtn = getEl("btn-star");
    starBtn.textContent = isStarred ? "★" : "☆";
    starBtn.classList.toggle("active", isStarred);

    const optsEl = getEl("q-options");
    optsEl.innerHTML = "";
    const showCorrection = session.mode === "study" && item.locked;

    item.options.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "opt-btn";
      let badgeHtml = "";

      if (showCorrection) {
        btn.disabled = true;
        if (opt.isValid) {
          btn.classList.add("correct");
          badgeHtml = `<span class="opt-badge">✓ OK</span>`;
        } else if (item.userAnswer === opt.letter) {
          btn.classList.add("wrong");
          badgeHtml = `<span class="opt-badge">✕ Tu respuesta</span>`;
        }
      } else if (item.userAnswer === opt.letter) {
        btn.classList.add("selected");
      }

      btn.innerHTML = `
        <span class="opt-letter">${esc(opt.letter)}</span>
        <span class="opt-body">${esc(opt.text)}</span>
        ${badgeHtml}
      `;
      btn.addEventListener("click", () => selectAnswer(opt.letter));
      optsEl.appendChild(btn);
    });

    const fb = getEl("q-feedback");
    if (showCorrection) {
      const ok = item.userAnswer === item.validLetter;
      fb.hidden = false;
      fb.className = `q-feedback ${ok ? "ok" : "ko"}`;
      fb.textContent = ok
        ? `✓ Respuesta correcta (${item.validLetter}).`
        : `✕ Incorrecta. La válida es la ${item.validLetter}. Guardada en tu banco de fallos.`;
    } else {
      fb.hidden = true;
    }

    if (session.mode === "study") {
      getEl("cnt-ok").textContent = session.items.filter(it => it.locked && it.userAnswer === it.validLetter).length;
      getEl("cnt-ko").textContent = session.items.filter(it => it.locked && it.userAnswer !== it.validLetter).length;
    }

    getEl("btn-prev").disabled = session.index === 0;
    getEl("btn-next").hidden = session.index === total - 1;
    getEl("btn-finish").textContent = session.index === total - 1 ? "Finalizar y ver gráficos" : "Finalizar";

    const answered = session.items.filter(it => it.userAnswer !== null).length;
    getEl("answered-count").textContent = `${answered} de ${total} respondidas`;
    renderQuestionMap();
  }

  function renderQuestionMap() {
    const mapEl = getEl("question-map");
    mapEl.innerHTML = "";
    session.items.forEach((it, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "map-dot";
      b.textContent = idx + 1;
      if (idx === session.index) b.classList.add("current");
      if (session.mode === "study" && it.locked) {
        b.classList.add(it.userAnswer === it.validLetter ? "correct" : "wrong");
      } else if (it.userAnswer !== null) {
        b.classList.add("answered");
      }
      b.addEventListener("click", () => {
        session.index = idx;
        saveActiveSession();
        renderCurrentQuestion();
      });
      mapEl.appendChild(b);
    });
  }

  function selectAnswer(letter) {
    if (!session) return;
    const item = session.items[session.index];
    if (session.mode === "study" && item.locked) return;
    item.userAnswer = letter;
    if (session.mode === "study") item.locked = true;
    saveActiveSession();
    renderCurrentQuestion();
  }

  function toggleStar(id) {
    const idx = progress.starredIds.indexOf(id);
    if (idx >= 0) progress.starredIds.splice(idx, 1);
    else progress.starredIds.push(id);
    saveProgress();
  }

  function finishSession() {
    if (!session) return;
    stopTimer();
    const nowIso = new Date().toISOString();
    const elapsedSec = Math.round((Date.now() - session.startedAt) / 1000) + (session.prevElapsed || 0);

    let ok = 0, ko = 0, blank = 0;
    const wrongSet = new Set(progress.wrongIds);
    const byTopic = {};
    const compactReview = [];

    for (const it of session.items) {
      const q = it.question;
      const tKey = String(q.tema_num);
      if (!byTopic[tKey]) byTopic[tKey] = { tema_num: q.tema_num, label: q.tema, ok: 0, ko: 0, blank: 0, total: 0 };
      if (!progress.topicStats[tKey]) progress.topicStats[tKey] = { ok: 0, ko: 0 };
      byTopic[tKey].total++;

      const userOrig = it.userAnswer ? (it.options.find(o => o.letter === it.userAnswer)?.origLetter || null) : null;
      compactReview.push({ id: q.id, userOrig, validOrig: q.valida });

      if (it.userAnswer === null) {
        blank++;
        byTopic[tKey].blank++;
      } else if (it.userAnswer === it.validLetter) {
        ok++;
        byTopic[tKey].ok++;
        progress.topicStats[tKey].ok++;
        if (wrongSet.has(q.id)) {
          wrongSet.delete(q.id);
        }
        if (progress.wrongHistory[q.id]) {
          progress.wrongHistory[q.id].lastCorrectAt = nowIso;
          progress.wrongHistory[q.id].status = "mastered";
        }
      } else {
        ko++;
        byTopic[tKey].ko++;
        progress.topicStats[tKey].ko++;
        wrongSet.add(q.id);
        if (!progress.wrongHistory[q.id]) {
          progress.wrongHistory[q.id] = { count: 1, lastWrongAt: nowIso, lastCorrectAt: null, status: "pending" };
        } else {
          progress.wrongHistory[q.id].count = (progress.wrongHistory[q.id].count || 0) + 1;
          progress.wrongHistory[q.id].lastWrongAt = nowIso;
          progress.wrongHistory[q.id].status = "pending";
        }
      }
    }

    progress.wrongIds = [...wrongSet];
    const total = session.items.length;
    const pct = total > 0 ? Math.round((ok / total) * 100) : 0;
    const passPct = session.passPct || 80;
    const passed = pct >= passPct;

    const recordId = `h_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const record = {
      id: recordId,
      date: nowIso,
      kind: session.meta.kind,
      kindDetail: session.meta.kindDetail,
      mode: session.mode,
      topics: Object.keys(byTopic).sort((a, b) => Number(a) - Number(b)).map(k => byTopic[k].label).join(", "),
      topicNums: Object.keys(byTopic).map(Number).sort((a, b) => a - b),
      total,
      ok,
      ko,
      blank,
      pct,
      seconds: elapsedSec,
      passPct,
      pass: passed,
      byTopic,
      review: compactReview
    };

    progress.history.unshift(record);
    // Mantener revisión detallada solo en los últimos 30 tests para no saturar localStorage
    for (let i = 30; i < progress.history.length; i++) {
      if (progress.history[i].review) delete progress.history[i].review;
    }
    progress.history = progress.history.slice(0, 150);
    saveProgress();
    clearActiveSession();

    const itemsSnapshot = session.items.slice();
    session = null;
    displayResultRecord(record, itemsSnapshot, false);
  }

  function displayResultRecord(record, itemsFromSession, fromHistory) {
    activeResultRecord = record;
    activeResultFromHistory = Boolean(fromHistory);

    if (itemsFromSession) {
      activeResultItems = itemsFromSession;
    } else if (Array.isArray(record.review)) {
      activeResultItems = record.review.map(r => {
        const q = qById.get(r.id);
        if (!q) return null;
        return {
          question: q,
          options: ["A", "B", "C"].map(letter => ({ letter, origLetter: letter, text: q.opciones[letter], isValid: q.valida === letter })),
          validLetter: q.valida,
          userAnswer: r.userOrig
        };
      }).filter(Boolean);
    } else {
      activeResultItems = [];
    }

    showView("results");

    const histBanner = getEl("res-history-banner");
    histBanner.hidden = !fromHistory;
    if (fromHistory) {
      getEl("res-history-label").textContent = `Gráficos del test realizado el ${formatDateShort(record.date)} · ${record.kindDetail || KIND_LABELS[record.kind] || "Test"}`;
    }

    window.TestCharts.renderDonut(getEl("chart-res-donut"), {
      ok: record.ok, ko: record.ko, blank: record.blank, pct: record.pct, pass: record.pass
    });

    const passPct = record.passPct || 80;
    const badge = getEl("res-badge");
    badge.textContent = record.pass ? `Superado (≥${passPct}%)` : `A repasar (<${passPct}%)`;
    badge.className = `result-badge ${record.pass ? "pass" : "fail"}`;

    getEl("res-title").textContent = `${record.kindDetail || KIND_LABELS[record.kind] || "Test"} — ${record.pass ? "¡Superado!" : "A reforzar"}`;
    getEl("res-subtitle").textContent = `${formatDateShort(record.date)} · Modo ${record.mode === "study" ? "Estudio" : "Examen"} · ${record.topics}`;
    getEl("res-ok").textContent = record.ok;
    getEl("res-ko").textContent = record.ko;
    getEl("res-blank").textContent = record.blank;
    getEl("res-time").textContent = formatTime(record.seconds);

    const hasWrongItems = activeResultItems.some(it => it.userAnswer !== null && it.userAnswer !== it.validLetter);
    getEl("btn-retry-wrong").hidden = !hasWrongItems;
    getEl("btn-new-same").hidden = fromHistory || !lastConfig;

    // Gráficos por cada tema de ESTE test
    const topicRows = Object.keys(record.byTopic || {})
      .sort((a, b) => Number(a) - Number(b))
      .map(k => record.byTopic[k]);

    window.TestCharts.renderStackedTopicBars(getEl("chart-res-stacked"), topicRows);
    window.TestCharts.renderAccuracyTopicBars(getEl("chart-res-accuracy"), topicRows, passPct);

    // Tabla por tema
    const tbody = getEl("res-topic-table").querySelector("tbody");
    tbody.innerHTML = topicRows.map(r => {
      const p = r.total > 0 ? Math.round((r.ok / r.total) * 100) : 0;
      const chip = p >= passPct
        ? `<span class="ok-chip">Superado</span>`
        : `<span class="ko-chip">Reforzar</span>`;
      return `
        <tr>
          <td><strong>${esc(r.label)}</strong></td>
          <td>${r.total}</td>
          <td style="color:var(--ok);font-weight:700">${r.ok}</td>
          <td style="color:var(--ko);font-weight:700">${r.ko}</td>
          <td style="color:var(--muted)">${r.blank}</td>
          <td><strong>${p}%</strong></td>
          <td>${chip}</td>
        </tr>
      `;
    }).join("");

    // Revisión de preguntas
    const revCard = getEl("res-review-card");
    if (activeResultItems.length === 0) {
      revCard.hidden = true;
    } else {
      revCard.hidden = false;
      document.querySelectorAll("#res-filter-pills .chip").forEach(ch => {
        ch.classList.toggle("active", ch.dataset.filter === "all");
      });
      renderReviewList("all");
    }
  }

  function renderReviewList(filter) {
    const listEl = getEl("res-review-list");
    const items = activeResultItems.filter(it => {
      if (filter === "wrong") return it.userAnswer !== null && it.userAnswer !== it.validLetter;
      if (filter === "correct") return it.userAnswer === it.validLetter;
      if (filter === "blank") return it.userAnswer === null;
      return true;
    });
    if (items.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No hay preguntas en este filtro.</div>`;
      return;
    }

    listEl.innerHTML = items.map(it => {
      const q = it.question;
      const status = it.userAnswer === null ? "blank" : (it.userAnswer === it.validLetter ? "ok" : "ko");
      const optsHtml = it.options.map(opt => {
        let cls = "rev-opt";
        let chip = "";
        if (opt.isValid) {
          cls += " is-valid";
          chip = `<span class="ok-chip">✓ OK</span>`;
        } else if (it.userAnswer === opt.letter) {
          cls += " is-user-wrong";
          chip = `<span class="ko-chip">✕ Tu respuesta</span>`;
        }
        return `<div class="${cls}"><span><strong>${esc(opt.letter)})</strong> ${esc(opt.text)}</span>${chip}</div>`;
      }).join("");
      return `
        <div class="rev-item ${status}">
          <div class="q-tags">
            <span class="tag tag-tema">${esc(q.tema)}</span>
            <span class="tag">${esc(q.id)}</span>
            ${status === "blank" ? `<span class="tag">En blanco</span>` : ""}
          </div>
          <p class="rev-q">${esc(q.num)}. ${esc(q.pregunta)}</p>
          <div class="rev-opts">${optsHtml}</div>
        </div>
      `;
    }).join("");
  }

  // --- VISTA: BANCO DE PREGUNTAS FALLADAS ---
  function getWrongFilteredQuestions() {
    const pendingSet = new Set(progress.wrongIds);
    const topicVal = getEl("wrong-topic").value;
    const query = getEl("wrong-search").value.trim().toLowerCase();
    const sortBy = getEl("wrong-sort").value;

    const entries = Object.keys(progress.wrongHistory).map(id => {
      const q = qById.get(id);
      if (!q) return null;
      const meta = progress.wrongHistory[id];
      const isPending = pendingSet.has(id);
      return { q, meta, isPending };
    }).filter(Boolean);

    const filtered = entries.filter(({ q, isPending }) => {
      if (wrongFilterStatus === "pending" && !isPending) return false;
      if (wrongFilterStatus === "mastered" && isPending) return false;
      if (topicVal !== "all" && q.tema_num !== Number(topicVal)) return false;
      if (query) {
        const hay = `${q.pregunta} ${q.apartado} ${q.opciones.A} ${q.opciones.B} ${q.opciones.C} ${q.id}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === "count") return (b.meta.count || 0) - (a.meta.count || 0) || (a.q.tema_num - b.q.tema_num);
      if (sortBy === "recent") return String(b.meta.lastWrongAt || "").localeCompare(String(a.meta.lastWrongAt || ""));
      return (a.q.tema_num - b.q.tema_num) || (a.q.num - b.q.num);
    });

    return filtered;
  }

  function renderWrongBank() {
    const pendingSet = new Set(progress.wrongIds);
    const histIds = Object.keys(progress.wrongHistory).filter(id => qById.has(id));
    const pendingCount = histIds.filter(id => pendingSet.has(id)).length;
    const masteredCount = histIds.length - pendingCount;
    const totalErrs = histIds.reduce((sum, id) => sum + (progress.wrongHistory[id].count || 0), 0);

    getEl("wr-kpi-pending").textContent = pendingCount;
    getEl("wr-kpi-hist").textContent = histIds.length;
    getEl("wr-kpi-total-errs").textContent = totalErrs;
    getEl("wr-kpi-mastered").textContent = masteredCount;

    getEl("btn-test-wrong-pending").disabled = pendingCount === 0;
    getEl("btn-test-wrong-all").disabled = histIds.length === 0;

    // Gráfico de fallos por tema
    const chartRows = topicsMeta.map(t => {
      let pending = 0, mastered = 0;
      for (const id of histIds) {
        const q = qById.get(id);
        if (q.tema_num === t.num) {
          if (pendingSet.has(id)) pending++;
          else mastered++;
        }
      }
      return { label: t.label, pending, mastered };
    });
    window.TestCharts.renderWrongByTopicBars(getEl("chart-wrong-topics"), chartRows);

    // Lista filtrada
    const showAns = getEl("wrong-show-answers").checked;
    const starSet = new Set(progress.starredIds);
    const filtered = getWrongFilteredQuestions();
    getEl("btn-test-wrong-filtered").disabled = filtered.length === 0;
    getEl("wrong-list-count").textContent = `Mostrando ${filtered.length} preguntas (${wrongFilterStatus === "pending" ? "pendientes" : (wrongFilterStatus === "mastered" ? "superadas" : "históricas")}).`;

    const listEl = getEl("wrong-list");
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="card empty-state">${histIds.length === 0 ? "Aún no has fallado ninguna pregunta. ¡Sigue así!" : "No hay preguntas falladas con esos filtros."}</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(({ q, meta, isPending }) => {
      const starred = starSet.has(q.id);
      const optsHtml = ["A", "B", "C"].map(letter => {
        const valid = showAns && q.valida === letter;
        return `
          <div class="rev-opt ${valid ? "is-valid" : ""}">
            <span><strong>${letter})</strong> ${esc(q.opciones[letter])}</span>
            ${valid ? `<span class="ok-chip">✓ OK</span>` : ""}
          </div>
        `;
      }).join("");
      return `
        <div class="rev-item ${isPending ? "ko" : "ok"}">
          <div class="q-top" style="margin-bottom:0.3rem">
            <div class="q-tags">
              <span class="tag tag-tema">${esc(q.tema)}</span>
              <span class="tag">${esc(q.id)}</span>
              <span class="tag tag-warn">×${meta.count || 1} fallo${(meta.count || 1) === 1 ? "" : "s"}</span>
              <span class="${isPending ? "ko-chip" : "ok-chip"}">${isPending ? "Pendiente" : "Superada"}</span>
              ${meta.lastWrongAt ? `<span class="tag">${esc(formatDateShort(meta.lastWrongAt))}</span>` : ""}
            </div>
            <div class="inline-actions">
              <button class="btn btn-secondary btn-xs" data-toggle-master="${esc(q.id)}" type="button">${isPending ? "Marcar dominada" : "Reañadir"}</button>
              <button class="star-btn ${starred ? "active" : ""}" data-wstar-id="${esc(q.id)}" type="button" title="Favorita">${starred ? "★" : "☆"}</button>
            </div>
          </div>
          <p class="rev-q">${esc(q.num)}. ${esc(q.pregunta)}</p>
          <div class="rev-opts">${optsHtml}</div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-toggle-master]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggleMaster;
        const idx = progress.wrongIds.indexOf(id);
        if (idx >= 0) {
          progress.wrongIds.splice(idx, 1);
          if (progress.wrongHistory[id]) {
            progress.wrongHistory[id].status = "mastered";
            progress.wrongHistory[id].lastCorrectAt = new Date().toISOString();
          }
        } else {
          progress.wrongIds.push(id);
          if (progress.wrongHistory[id]) progress.wrongHistory[id].status = "pending";
        }
        saveProgress();
        updateWrongBadge();
        renderWrongBank();
      });
    });

    listEl.querySelectorAll("[data-wstar-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        toggleStar(btn.dataset.wstarId);
        renderWrongBank();
      });
    });
  }

  function exportWrongCsv() {
    const rows = getWrongFilteredQuestions();
    if (rows.length === 0) {
      alert("No hay preguntas falladas en el filtro actual para exportar.");
      return;
    }
    const qEsc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["ID", "Tema", "Apartado", "Nº", "Pregunta", "Respuesta A", "OK A", "Respuesta B", "OK B", "Respuesta C", "OK C", "Válida", "Veces Fallada", "Estado"];
    const lines = [header.join(";")];
    for (const { q, meta, isPending } of rows) {
      lines.push([
        q.id, q.tema, q.apartado, q.num, q.pregunta,
        q.opciones.A, q.valida === "A" ? "OK" : "",
        q.opciones.B, q.valida === "B" ? "OK" : "",
        q.opciones.C, q.valida === "C" ? "OK" : "",
        q.valida, meta.count || 1, isPending ? "Pendiente" : "Superada"
      ].map(qEsc).join(";"));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "preguntas-falladas-armas.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  // --- VISTA: BANCO COMPLETO ---
  function renderBank() {
    const query = getEl("bank-search").value.trim().toLowerCase();
    const topicVal = getEl("bank-topic").value;
    const flagVal = getEl("bank-flag").value;
    const showAns = getEl("bank-show-answers").checked;
    const wrongSet = new Set(progress.wrongIds);
    const starSet = new Set(progress.starredIds);

    const filtered = allQuestions.filter(q => {
      if (topicVal !== "all" && q.tema_num !== Number(topicVal)) return false;
      if (flagVal === "wrong" && !wrongSet.has(q.id)) return false;
      if (flagVal === "starred" && !starSet.has(q.id)) return false;
      if (query) {
        const hay = `${q.pregunta} ${q.apartado} ${q.opciones.A} ${q.opciones.B} ${q.opciones.C} ${q.id}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    getEl("bank-count").textContent = `Mostrando ${filtered.length} de ${allQuestions.length} preguntas.`;
    const listEl = getEl("bank-list");
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="card empty-state">No hay coincidencias con esos filtros.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(q => {
      const starred = starSet.has(q.id);
      const isWrong = wrongSet.has(q.id);
      const optsHtml = ["A", "B", "C"].map(letter => {
        const valid = showAns && q.valida === letter;
        return `
          <div class="rev-opt ${valid ? "is-valid" : ""}">
            <span><strong>${letter})</strong> ${esc(q.opciones[letter])}</span>
            ${valid ? `<span class="ok-chip">✓ OK</span>` : ""}
          </div>
        `;
      }).join("");
      return `
        <div class="rev-item">
          <div class="q-top" style="margin-bottom:0.3rem">
            <div class="q-tags">
              <span class="tag tag-tema">${esc(q.tema)}</span>
              <span class="tag">${esc(q.id)}</span>
              ${isWrong ? `<span class="ko-chip">Fallada</span>` : ""}
              <span class="tag tag-sub">${esc(q.apartado)}</span>
            </div>
            <button class="star-btn ${starred ? "active" : ""}" data-star-id="${esc(q.id)}" type="button" title="Favorita">${starred ? "★" : "☆"}</button>
          </div>
          <p class="rev-q">${esc(q.num)}. ${esc(q.pregunta)}</p>
          <div class="rev-opts">${optsHtml}</div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-star-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        toggleStar(btn.dataset.starId);
        renderBank();
      });
    });
  }

  // --- VISTA: PROGRESO Y GRÁFICOS DE CADA TEST ---
  function ensureRecordByTopic(rec) {
    if (rec.byTopic && Object.keys(rec.byTopic).length > 0) return rec.byTopic;
    // Compatibilidad con historial v1 (sin byTopic guardado)
    const fallback = {};
    if (Array.isArray(rec.topicNums) && rec.topicNums.length === 1) {
      const n = rec.topicNums[0];
      const meta = topicsMeta.find(t => t.num === n);
      fallback[String(n)] = {
        tema_num: n,
        label: meta ? meta.label : `Tema ${n}`,
        ok: rec.ok || 0,
        ko: rec.ko || 0,
        blank: rec.blank || 0,
        total: rec.total || 0
      };
    }
    return fallback;
  }

  function renderStats() {
    const passPct = getGlobalSettings().passPct;
    const hist = progress.history;

    let okSum = 0, koSum = 0;
    const globalRows = topicsMeta.map(t => {
      const s = progress.topicStats[String(t.num)] || { ok: 0, ko: 0 };
      okSum += s.ok || 0;
      koSum += s.ko || 0;
      return { label: t.label, ok: s.ok || 0, ko: s.ko || 0, blank: 0, total: (s.ok || 0) + (s.ko || 0) };
    });

    const totalAns = okSum + koSum;
    getEl("st-tests").textContent = hist.length;
    getEl("st-answered").textContent = totalAns;
    getEl("st-acc").textContent = totalAns > 0 ? `${Math.round((okSum / totalAns) * 100)}%` : "—";

    const last5 = hist.slice(0, 5);
    getEl("st-last5").textContent = last5.length > 0
      ? `${Math.round(last5.reduce((s, r) => s + (r.pct || 0), 0) / last5.length)}%`
      : "—";

    // Gráficos globales por tema
    window.TestCharts.renderStackedTopicBars(getEl("chart-global-stacked"), globalRows);
    window.TestCharts.renderAccuracyTopicBars(getEl("chart-global-accuracy"), globalRows, passPct);

    // Gráfico de evolución en cada test (cronológico antiguo → reciente)
    const evoTopic = getEl("evo-topic-filter").value;
    const chronological = hist.slice().reverse();
    const evoPoints = [];
    chronological.forEach((rec, i) => {
      const byT = ensureRecordByTopic(rec);
      if (evoTopic === "all") {
        evoPoints.push({
          histId: rec.id || String(i),
          pct: rec.pct || 0,
          shortLabel: `#${i + 1}`,
          tooltip: `Test #${i + 1} (${formatDateShort(rec.date)}) · ${rec.kindDetail || rec.topics} · ${rec.ok}/${rec.total} (${rec.pct}%)`
        });
      } else {
        const tr = byT[evoTopic];
        if (tr && tr.total > 0) {
          const tp = Math.round((tr.ok / tr.total) * 100);
          evoPoints.push({
            histId: rec.id || String(i),
            pct: tp,
            shortLabel: `#${i + 1}`,
            tooltip: `Test #${i + 1} (${formatDateShort(rec.date)}) · ${tr.label}: ${tr.ok}/${tr.total} (${tp}%)`
          });
        }
      }
    });

    window.TestCharts.renderEvolutionLine(getEl("chart-evolution"), evoPoints, passPct, histId => {
      const rec = progress.history.find((r, idx) => (r.id || String(idx)) === histId);
      if (rec) {
        rec.byTopic = ensureRecordByTopic(rec);
        displayResultRecord(rec, null, true);
      }
    });

    // Historial filtrado por tipo
    const kindFilter = getEl("hist-kind-filter").value;
    const filteredHist = hist.filter(r => kindFilter === "all" || r.kind === kindFilter);
    const histEl = getEl("stats-history");

    if (filteredHist.length === 0) {
      histEl.innerHTML = `<div class="empty-state">${hist.length === 0 ? "Aún no has completado ningún test." : "No hay tests de este tipo todavía."}</div>`;
      return;
    }

    histEl.innerHTML = filteredHist.map((h, idx) => {
      const recId = h.id || `legacy_${idx}`;
      const byT = ensureRecordByTopic(h);
      const tKeys = Object.keys(byT).sort((a, b) => Number(a) - Number(b));
      const miniBars = tKeys.map(k => {
        const tr = byT[k];
        const tp = tr.total > 0 ? Math.round((tr.ok / tr.total) * 100) : 0;
        const color = tp >= (h.passPct || passPct) ? "var(--ok)" : (tp >= (h.passPct || passPct) - 15 ? "var(--warn)" : "var(--ko)");
        return `
          <div class="hmb" title="${esc(tr.label)}: ${tr.ok}/${tr.total} (${tp}%)">
            <strong>${esc(tr.label.replace("Tema ", "T"))}</strong>
            <span class="hmb-bar"><span class="hmb-fill" style="width:${tp}%;background:${color}"></span></span>
            <span>${tp}%</span>
          </div>
        `;
      }).join("");

      return `
        <div class="hist-card">
          <div class="hist-head">
            <div class="hist-meta">
              <strong>${esc(formatDateShort(h.date))}</strong>
              <span class="pill pill-kind">${esc(h.kindDetail || KIND_LABELS[h.kind] || "Test")}</span>
              <span class="pill">${h.mode === "study" ? "Estudio" : "Examen"}</span>
              <span class="muted">${h.ok}/${h.total} (${h.pct}%) · ${formatTime(h.seconds || 0)}</span>
              <span class="${h.pass ? "ok-chip" : "ko-chip"}">${h.pass ? "Superado" : "A repasar"}</span>
            </div>
            <button class="btn btn-secondary btn-sm" data-open-hist="${esc(recId)}" type="button">Ver gráficos por tema</button>
          </div>
          ${miniBars ? `<div class="hist-mini-bars">${miniBars}</div>` : `<span class="muted small">Temas: ${esc(h.topics || "—")}</span>`}
        </div>
      `;
    }).join("");

    histEl.querySelectorAll("[data-open-hist]").forEach(btn => {
      btn.addEventListener("click", () => {
        const targetId = btn.dataset.openHist;
        const rec = progress.history.find((r, i) => (r.id || `legacy_${i}`) === targetId);
        if (!rec) return;
        rec.byTopic = ensureRecordByTopic(rec);
        displayResultRecord(rec, null, true);
      });
    });
  }

  // --- EVENTOS ---
  function bindEvents() {
    getEl("btn-theme").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });

    const leaveQuizConfirm = () => {
      if (!session) return true;
      return confirm("Tienes un test en curso. Se quedará guardado para continuar luego. ¿Salir a otra sección?");
    };

    getEl("btn-logo").addEventListener("click", () => {
      if (!leaveQuizConfirm()) return;
      if (session) saveActiveSession();
      stopTimer();
      session = null;
      showView("setup");
    });

    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        if (!leaveQuizConfirm()) return;
        if (session) saveActiveSession();
        stopTimer();
        session = null;
        showView(btn.dataset.view);
      });
    });

    getEl("kpi-wrong-card").addEventListener("click", () => showView("wrong"));

    // 3 modos de test
    document.querySelectorAll(".mode-card").forEach(btn => {
      btn.addEventListener("click", () => setSetupMode(btn.dataset.setupMode));
    });

    // Sesión guardada
    getEl("btn-resume-session").addEventListener("click", resumeSavedSession);
    getEl("btn-discard-session").addEventListener("click", () => {
      if (!confirm("¿Descartar el test guardado a medias?")) return;
      clearActiveSession();
      renderSetupView();
    });

    // Re-render de umbral cuando cambie
    getEl("opt-pass").addEventListener("change", () => {
      if (getEl("view-setup").classList.contains("active")) renderTopicCards();
    });

    // Combinar temas
    getEl("btn-comb-all").addEventListener("click", () => {
      document.querySelectorAll("#combine-topics-list input").forEach(cb => {
        cb.checked = true;
        cb.closest(".topic-item").classList.add("checked");
      });
      updateCombinePreview();
    });
    getEl("btn-comb-none").addEventListener("click", () => {
      document.querySelectorAll("#combine-topics-list input").forEach(cb => {
        cb.checked = false;
        cb.closest(".topic-item").classList.remove("checked");
      });
      updateCombinePreview();
    });
    getEl("comb-source").addEventListener("change", updateCombinePreview);
    getEl("comb-distribution").addEventListener("change", updateCombinePreview);
    getEl("comb-count").addEventListener("change", updateCombinePreview);
    getEl("comb-per-topic").addEventListener("input", updateCombinePreview);

    getEl("btn-start-combine").addEventListener("click", () => {
      const nums = getCombineSelectedNums();
      const source = getEl("comb-source").value;
      const dist = getEl("comb-distribution").value;
      const pool = getCombinePool(nums, source);
      if (nums.length === 0) {
        getEl("combine-msg").textContent = "Selecciona al menos un tema.";
        return;
      }
      if (pool.length === 0) {
        getEl("combine-msg").textContent = "No hay preguntas disponibles con ese filtro en los temas elegidos.";
        return;
      }
      const g = getGlobalSettings();
      launchSession({
        kind: source === "wrong" ? "wrong" : "combine",
        kindDetail: source === "wrong" ? `Fallos (${nums.length} temas)` : `Combinado (${nums.length} temas)`,
        topicNums: nums,
        distribution: dist,
        perTopic: Number(getEl("comb-per-topic").value) || 5,
        count: getEl("comb-count").value,
        ...g
      }, pool);
    });

    // Todo el banco junto (423 preguntas)
    getEl("btn-start-full-bank").addEventListener("click", () => {
      const g = getGlobalSettings();
      const ordered = getEl("full-bank-order").value === "ordered";
      launchSession({
        kind: "full-bank",
        kindDetail: `Todo el banco (${allQuestions.length})`,
        topicNums: topicsMeta.map(t => t.num),
        count: "all",
        mode: g.mode,
        timerMinutes: g.timerMinutes,
        passPct: g.passPct,
        shuffleQuestions: !ordered,
        shuffleOptions: g.shuffleOptions
      }, allQuestions);
    });

    // Banco de fallos
    document.querySelectorAll("#wrong-status-pills .chip").forEach(ch => {
      ch.addEventListener("click", () => {
        document.querySelectorAll("#wrong-status-pills .chip").forEach(c => c.classList.remove("active"));
        ch.classList.add("active");
        wrongFilterStatus = ch.dataset.wstatus;
        renderWrongBank();
      });
    });
    getEl("wrong-search").addEventListener("input", renderWrongBank);
    getEl("wrong-topic").addEventListener("change", renderWrongBank);
    getEl("wrong-sort").addEventListener("change", renderWrongBank);
    getEl("wrong-show-answers").addEventListener("change", renderWrongBank);
    getEl("btn-export-wrong-csv").addEventListener("click", exportWrongCsv);

    getEl("btn-test-wrong-pending").addEventListener("click", () => {
      const setW = new Set(progress.wrongIds);
      const pool = allQuestions.filter(q => setW.has(q.id));
      const g = getGlobalSettings();
      launchSession({
        kind: "wrong",
        kindDetail: `Fallos pendientes (${pool.length})`,
        topicNums: [...new Set(pool.map(q => q.tema_num))],
        count: "all",
        mode: getEl("wrong-test-mode").value,
        timerMinutes: g.timerMinutes,
        passPct: g.passPct,
        shuffleQuestions: true,
        shuffleOptions: g.shuffleOptions
      }, pool);
    });

    getEl("btn-test-wrong-all").addEventListener("click", () => {
      const pool = Object.keys(progress.wrongHistory).map(id => qById.get(id)).filter(Boolean);
      const g = getGlobalSettings();
      launchSession({
        kind: "wrong",
        kindDetail: `Fallos históricos (${pool.length})`,
        topicNums: [...new Set(pool.map(q => q.tema_num))],
        count: "all",
        mode: getEl("wrong-test-mode").value,
        timerMinutes: g.timerMinutes,
        passPct: g.passPct,
        shuffleQuestions: true,
        shuffleOptions: g.shuffleOptions
      }, pool);
    });

    getEl("btn-test-wrong-filtered").addEventListener("click", () => {
      const pool = getWrongFilteredQuestions().map(r => r.q);
      const g = getGlobalSettings();
      launchSession({
        kind: "wrong",
        kindDetail: `Fallos filtrados (${pool.length})`,
        topicNums: [...new Set(pool.map(q => q.tema_num))],
        count: "all",
        mode: getEl("wrong-test-mode").value,
        timerMinutes: g.timerMinutes,
        passPct: g.passPct,
        shuffleQuestions: true,
        shuffleOptions: g.shuffleOptions
      }, pool);
    });

    getEl("btn-clear-wrong").addEventListener("click", () => {
      if (progress.wrongIds.length === 0) return;
      if (!confirm("¿Vaciar las preguntas falladas pendientes? El historial de fallos pasará a «Superadas».")) return;
      const nowIso = new Date().toISOString();
      for (const id of progress.wrongIds) {
        if (progress.wrongHistory[id]) {
          progress.wrongHistory[id].status = "mastered";
          progress.wrongHistory[id].lastCorrectAt = nowIso;
        }
      }
      progress.wrongIds = [];
      saveProgress();
      updateWrongBadge();
      renderWrongBank();
    });

    // Quiz
    getEl("btn-prev").addEventListener("click", () => {
      if (session && session.index > 0) {
        session.index--;
        saveActiveSession();
        renderCurrentQuestion();
      }
    });
    getEl("btn-next").addEventListener("click", () => {
      if (session && session.index < session.items.length - 1) {
        session.index++;
        saveActiveSession();
        renderCurrentQuestion();
      }
    });
    getEl("btn-finish").addEventListener("click", () => {
      if (!session) return;
      const unanswered = session.items.filter(it => it.userAnswer === null).length;
      if (unanswered > 0 && !confirm(`Te quedan ${unanswered} preguntas en blanco. ¿Finalizar igualmente y ver los gráficos?`)) return;
      finishSession();
    });
    getEl("btn-save-quit").addEventListener("click", () => {
      if (!session) return;
      saveActiveSession();
      stopTimer();
      session = null;
      showView("setup");
    });
    getEl("btn-quit-quiz").addEventListener("click", () => {
      if (!confirm("¿Salir y descartar este test sin guardar sus resultados?")) return;
      clearActiveSession();
      stopTimer();
      session = null;
      showView("setup");
    });
    getEl("btn-star").addEventListener("click", () => {
      if (!session) return;
      toggleStar(session.items[session.index].question.id);
      renderCurrentQuestion();
    });

    // Teclado
    document.addEventListener("keydown", e => {
      if (!session || !getEl("view-quiz").classList.contains("active")) return;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === "a" || key === "1") selectAnswer("A");
      else if (key === "b" || key === "2") selectAnswer("B");
      else if (key === "c" || key === "3") selectAnswer("C");
      else if (e.key === "ArrowRight" && session.index < session.items.length - 1) {
        session.index++; saveActiveSession(); renderCurrentQuestion();
      } else if (e.key === "ArrowLeft" && session.index > 0) {
        session.index--; saveActiveSession(); renderCurrentQuestion();
      } else if (e.key === "Enter" && session.index < session.items.length - 1) {
        session.index++; saveActiveSession(); renderCurrentQuestion();
      }
    });

    // Resultados
    getEl("btn-back-to-stats").addEventListener("click", () => showView("stats"));
    getEl("btn-open-stats").addEventListener("click", () => showView("stats"));
    getEl("btn-print-results").addEventListener("click", () => window.print());

    document.querySelectorAll("#res-filter-pills .chip").forEach(ch => {
      ch.addEventListener("click", () => {
        document.querySelectorAll("#res-filter-pills .chip").forEach(c => c.classList.remove("active"));
        ch.classList.add("active");
        renderReviewList(ch.dataset.filter);
      });
    });

    getEl("btn-retry-wrong").addEventListener("click", () => {
      const wrongs = activeResultItems
        .filter(it => it.userAnswer !== null && it.userAnswer !== it.validLetter)
        .map(it => it.question);
      if (wrongs.length === 0) return;
      const g = getGlobalSettings();
      launchSession({
        kind: "wrong",
        kindDetail: `Fallos del test (${wrongs.length})`,
        topicNums: [...new Set(wrongs.map(q => q.tema_num))],
        count: "all",
        ...g
      }, wrongs);
    });

    getEl("btn-new-same").addEventListener("click", () => {
      if (!lastConfig) { showView("setup"); return; }
      let pool = allQuestions;
      if (Array.isArray(lastConfig.explicitPoolIds)) {
        pool = lastConfig.explicitPoolIds.map(id => qById.get(id)).filter(Boolean);
      } else if (Array.isArray(lastConfig.topicNums)) {
        const setT = new Set(lastConfig.topicNums);
        pool = allQuestions.filter(q => setT.has(q.tema_num));
      }
      launchSession(lastConfig, pool);
    });

    // Banco completo
    getEl("bank-search").addEventListener("input", renderBank);
    getEl("bank-topic").addEventListener("change", renderBank);
    getEl("bank-flag").addEventListener("change", renderBank);
    getEl("bank-show-answers").addEventListener("change", renderBank);

    // Progreso
    getEl("evo-topic-filter").addEventListener("change", renderStats);
    getEl("hist-kind-filter").addEventListener("change", renderStats);

    getEl("btn-export-progress").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(progress, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "progreso-test-armas.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    getEl("input-import-progress").addEventListener("change", async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        progress = normalizeProgress(data);
        saveProgress();
        updateWrongBadge();
        renderStats();
        alert("Progreso importado correctamente.");
      } catch {
        alert("No se pudo importar el archivo JSON.");
      }
      e.target.value = "";
    });

    getEl("btn-reset-stats").addEventListener("click", () => {
      if (!confirm("¿Seguro que quieres borrar todo tu progreso, historial de gráficos y preguntas falladas?")) return;
      progress = makeDefaultProgress();
      clearActiveSession();
      saveProgress();
      updateWrongBadge();
      renderSetupView();
      renderStats();
    });
  }

  // Arranque
  (async function boot() {
    let savedTheme = "light";
    try { savedTheme = localStorage.getItem(THEME_KEY) || "light"; } catch {}
    applyTheme(savedTheme);

    await initData();
    renderCombineTopicsList();
    bindEvents();
    updateWrongBadge();
    renderSetupView();
  })();
})();
