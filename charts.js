/* TestCharts — Motor de gráficos SVG puro (sin dependencias externas, funciona offline y en modo claro/oscuro) */
window.TestCharts = (() => {
  "use strict";

  const C_OK = "var(--ok)";
  const C_KO = "var(--ko)";
  const C_BLANK = "var(--blank)";
  const C_WARN = "var(--warn)";
  const C_TEXT = "var(--text)";
  const C_MUTED = "var(--muted)";
  const C_GRID = "var(--border)";
  const C_ACCENT = "var(--accent)";

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderDonut(container, { ok, ko, blank, pct, pass }) {
    const total = Math.max(0, ok + ko + blank);
    const size = 148;
    const stroke = 16;
    const r = (size - stroke) / 2;
    const cx = size / 2;
    const cy = size / 2;
    const circ = 2 * Math.PI * r;

    let segs = "";
    if (total === 0) {
      segs = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C_GRID}" stroke-width="${stroke}" />`;
    } else {
      const okLen = (ok / total) * circ;
      const koLen = (ko / total) * circ;
      const blLen = (blank / total) * circ;
      let offset = 0;

      if (ok > 0) {
        segs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C_OK}" stroke-width="${stroke}" stroke-dasharray="${okLen} ${circ}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>Aciertos: ${ok}</title></circle>`;
        offset += okLen;
      }
      if (ko > 0) {
        segs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C_KO}" stroke-width="${stroke}" stroke-dasharray="${koLen} ${circ}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>Fallos: ${ko}</title></circle>`;
        offset += koLen;
      }
      if (blank > 0) {
        segs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C_BLANK}" stroke-width="${stroke}" stroke-dasharray="${blLen} ${circ}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>En blanco: ${blank}</title></circle>`;
      }
    }

    const textColor = total === 0 ? C_MUTED : (pass ? C_OK : C_KO);
    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Nota del test: ${pct}%">
        ${segs}
        <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="${textColor}" font-size="26" font-weight="800">${pct}%</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="${C_MUTED}" font-size="11" font-weight="600">${ok}/${total}</text>
      </svg>
    `;
  }

  function renderStackedTopicBars(container, rows) {
    if (!rows || rows.length === 0) {
      container.innerHTML = `<div class="empty-state">Sin datos para mostrar.</div>`;
      return;
    }

    const hasBlank = rows.some(r => (r.blank || 0) > 0);
    const barH = 24;
    const gap = 14;
    const padL = 74;
    const padR = 54;
    const padT = 12;
    const padB = 26;
    const W = 460;
    const chartW = W - padL - padR;
    const H = padT + rows.length * (barH + gap) - gap + padB;
    const maxVal = Math.max(1, ...rows.map(r => (r.ok || 0) + (r.ko || 0) + (r.blank || 0)));

    let grid = "";
    const steps = maxVal <= 4 ? maxVal : 4;
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const x = padL + (val / maxVal) * chartW;
      grid += `<line x1="${x}" y1="${padT - 4}" x2="${x}" y2="${H - padB + 4}" stroke="${C_GRID}" stroke-width="1" stroke-dasharray="3 3" />`;
      grid += `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="${C_MUTED}" font-size="10">${val}</text>`;
    }

    let bars = "";
    rows.forEach((r, idx) => {
      const y = padT + idx * (barH + gap);
      const ok = r.ok || 0;
      const ko = r.ko || 0;
      const bl = r.blank || 0;
      const tot = ok + ko + bl;
      let curX = padL;

      const labelShort = r.label.replace("Tema ", "T. ");
      bars += `<text x="${padL - 10}" y="${y + barH / 2 + 4}" text-anchor="end" fill="${C_TEXT}" font-size="12" font-weight="700">${esc(labelShort)}</text>`;

      if (tot === 0) {
        bars += `<rect x="${padL}" y="${y}" width="${chartW}" height="${barH}" rx="4" fill="${C_GRID}" opacity="0.35" />`;
      } else {
        if (ok > 0) {
          const w = (ok / maxVal) * chartW;
          bars += `<rect x="${curX}" y="${y}" width="${w}" height="${barH}" rx="2" fill="${C_OK}"><title>${esc(r.label)} · Aciertos: ${ok}</title></rect>`;
          if (w >= 18) bars += `<text x="${curX + w / 2}" y="${y + barH / 2 + 4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">${ok}</text>`;
          curX += w;
        }
        if (ko > 0) {
          const w = (ko / maxVal) * chartW;
          bars += `<rect x="${curX}" y="${y}" width="${w}" height="${barH}" rx="2" fill="${C_KO}"><title>${esc(r.label)} · Fallos: ${ko}</title></rect>`;
          if (w >= 18) bars += `<text x="${curX + w / 2}" y="${y + barH / 2 + 4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">${ko}</text>`;
          curX += w;
        }
        if (bl > 0) {
          const w = (bl / maxVal) * chartW;
          bars += `<rect x="${curX}" y="${y}" width="${w}" height="${barH}" rx="2" fill="${C_BLANK}"><title>${esc(r.label)} · En blanco: ${bl}</title></rect>`;
          if (w >= 18) bars += `<text x="${curX + w / 2}" y="${y + barH / 2 + 4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">${bl}</text>`;
          curX += w;
        }
      }
      bars += `<text x="${padL + chartW + 8}" y="${y + barH / 2 + 4}" fill="${C_MUTED}" font-size="11" font-weight="600">${tot}</text>`;
    });

    const legend = `
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-dot" style="background:${C_OK}"></span>Aciertos</span>
        <span class="legend-item"><span class="legend-dot" style="background:${C_KO}"></span>Fallos</span>
        ${hasBlank ? `<span class="legend-item"><span class="legend-dot" style="background:${C_BLANK}"></span>En blanco</span>` : ""}
      </div>
    `;

    container.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras por tema">${grid}${bars}</svg>${legend}`;
  }

  function renderAccuracyTopicBars(container, rows, passPct = 80) {
    if (!rows || rows.length === 0) {
      container.innerHTML = `<div class="empty-state">Sin datos para mostrar.</div>`;
      return;
    }

    const barH = 24;
    const gap = 14;
    const padL = 74;
    const padR = 54;
    const padT = 18;
    const padB = 26;
    const W = 460;
    const chartW = W - padL - padR;
    const H = padT + rows.length * (barH + gap) - gap + padB;

    let grid = "";
    [0, 25, 50, 75, 100].forEach(p => {
      const x = padL + (p / 100) * chartW;
      grid += `<line x1="${x}" y1="${padT - 4}" x2="${x}" y2="${H - padB + 4}" stroke="${C_GRID}" stroke-width="1" stroke-dasharray="3 3" />`;
      grid += `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="${C_MUTED}" font-size="10">${p}%</text>`;
    });

    let bars = "";
    rows.forEach((r, idx) => {
      const y = padT + idx * (barH + gap);
      const tot = r.total || 0;
      const pct = tot > 0 ? Math.round(((r.ok || 0) / tot) * 100) : null;
      const labelShort = r.label.replace("Tema ", "T. ");
      bars += `<text x="${padL - 10}" y="${y + barH / 2 + 4}" text-anchor="end" fill="${C_TEXT}" font-size="12" font-weight="700">${esc(labelShort)}</text>`;
      bars += `<rect x="${padL}" y="${y}" width="${chartW}" height="${barH}" rx="4" fill="${C_GRID}" opacity="0.3" />`;

      if (pct !== null) {
        const w = (pct / 100) * chartW;
        const color = pct >= passPct ? C_OK : (pct >= passPct - 15 ? C_WARN : C_KO);
        bars += `<rect x="${padL}" y="${y}" width="${w}" height="${barH}" rx="4" fill="${color}"><title>${esc(r.label)}: ${r.ok}/${tot} (${pct}%)</title></rect>`;
        bars += `<text x="${padL + chartW + 8}" y="${y + barH / 2 + 4}" fill="${C_TEXT}" font-size="11" font-weight="700">${pct}%</text>`;
      } else {
        bars += `<text x="${padL + chartW + 8}" y="${y + barH / 2 + 4}" fill="${C_MUTED}" font-size="10">—</text>`;
      }
    });

    const thX = padL + (passPct / 100) * chartW;
    const threshold = `
      <line x1="${thX}" y1="${padT - 6}" x2="${thX}" y2="${H - padB + 4}" stroke="${C_ACCENT}" stroke-width="2" stroke-dasharray="5 3" />
      <text x="${thX}" y="${padT - 8}" text-anchor="middle" fill="${C_ACCENT}" font-size="9.5" font-weight="700">Meta ${passPct}%</text>
    `;

    const legend = `
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-dot" style="background:${C_OK}"></span>≥ ${passPct}%</span>
        <span class="legend-item"><span class="legend-dot" style="background:${C_WARN}"></span>Cerca</span>
        <span class="legend-item"><span class="legend-dot" style="background:${C_KO}"></span>A reforzar</span>
      </div>
    `;

    container.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Porcentaje de acierto por tema">${grid}${bars}${threshold}</svg>${legend}`;
  }

  function renderWrongByTopicBars(container, rows) {
    if (!rows || rows.length === 0) {
      container.innerHTML = `<div class="empty-state">No tienes fallos registrados todavía.</div>`;
      return;
    }

    const barH = 22;
    const gap = 12;
    const padL = 74;
    const padR = 54;
    const padT = 10;
    const padB = 26;
    const W = 560;
    const chartW = W - padL - padR;
    const H = padT + rows.length * (barH + gap) - gap + padB;
    const maxVal = Math.max(1, ...rows.map(r => (r.pending || 0) + (r.mastered || 0)));

    let grid = "";
    const steps = maxVal <= 4 ? maxVal : 4;
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const x = padL + (val / maxVal) * chartW;
      grid += `<line x1="${x}" y1="${padT - 3}" x2="${x}" y2="${H - padB + 3}" stroke="${C_GRID}" stroke-width="1" stroke-dasharray="3 3" />`;
      grid += `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="${C_MUTED}" font-size="10">${val}</text>`;
    }

    let bars = "";
    rows.forEach((r, idx) => {
      const y = padT + idx * (barH + gap);
      const p = r.pending || 0;
      const m = r.mastered || 0;
      const tot = p + m;
      let curX = padL;
      bars += `<text x="${padL - 10}" y="${y + barH / 2 + 4}" text-anchor="end" fill="${C_TEXT}" font-size="12" font-weight="700">${esc(r.label.replace("Tema ", "T. "))}</text>`;
      if (tot === 0) {
        bars += `<rect x="${padL}" y="${y}" width="${chartW}" height="${barH}" rx="4" fill="${C_GRID}" opacity="0.28" />`;
      } else {
        if (p > 0) {
          const w = (p / maxVal) * chartW;
          bars += `<rect x="${curX}" y="${y}" width="${w}" height="${barH}" rx="2" fill="${C_KO}"><title>${esc(r.label)} · Pendientes: ${p}</title></rect>`;
          if (w >= 18) bars += `<text x="${curX + w / 2}" y="${y + barH / 2 + 4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">${p}</text>`;
          curX += w;
        }
        if (m > 0) {
          const w = (m / maxVal) * chartW;
          bars += `<rect x="${curX}" y="${y}" width="${w}" height="${barH}" rx="2" fill="${C_OK}"><title>${esc(r.label)} · Superadas: ${m}</title></rect>`;
          if (w >= 18) bars += `<text x="${curX + w / 2}" y="${y + barH / 2 + 4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">${m}</text>`;
        }
      }
      bars += `<text x="${padL + chartW + 8}" y="${y + barH / 2 + 4}" fill="${C_MUTED}" font-size="11" font-weight="600">${tot}</text>`;
    });

    const legend = `
      <div class="chart-legend">
        <span class="legend-item"><span class="legend-dot" style="background:${C_KO}"></span>Fallos pendientes</span>
        <span class="legend-item"><span class="legend-dot" style="background:${C_OK}"></span>Superadas tras fallar</span>
      </div>
    `;

    container.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fallos por tema">${grid}${bars}</svg>${legend}`;
  }

  function renderEvolutionLine(container, points, passPct, onPointClick) {
    if (!points || points.length === 0) {
      container.innerHTML = `<div class="empty-state">No hay tests con datos para este filtro todavía.</div>`;
      return;
    }

    const W = 720;
    const H = 220;
    const padL = 44;
    const padR = 24;
    const padT = 22;
    const padB = 34;
    const cw = W - padL - padR;
    const ch = H - padT - padB;

    let grid = "";
    [0, 25, 50, 75, 100].forEach(p => {
      const y = padT + ch - (p / 100) * ch;
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${C_GRID}" stroke-width="1" stroke-dasharray="3 3" />`;
      grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="${C_MUTED}" font-size="10">${p}%</text>`;
    });

    const thY = padT + ch - (passPct / 100) * ch;
    grid += `<line x1="${padL}" y1="${thY}" x2="${W - padR}" y2="${thY}" stroke="${C_ACCENT}" stroke-width="1.6" stroke-dasharray="6 4" />`;

    const coords = points.map((pt, idx) => {
      const x = points.length === 1 ? padL + cw / 2 : padL + (idx / (points.length - 1)) * cw;
      const y = padT + ch - (pt.pct / 100) * ch;
      return { ...pt, x, y, idx };
    });

    let lineHtml = "";
    if (coords.length > 1) {
      const pathD = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
      const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${padT + ch} L${coords[0].x.toFixed(1)},${padT + ch} Z`;
      lineHtml = `
        <path d="${areaD}" fill="${C_ACCENT}" opacity="0.12" />
        <path d="${pathD}" fill="none" stroke="${C_ACCENT}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      `;
    }

    const labelStep = Math.max(1, Math.ceil(coords.length / 10));
    const dotsHtml = coords.map(c => {
      const dotColor = c.pct >= passPct ? C_OK : (c.pct >= passPct - 15 ? C_WARN : C_KO);
      const showLbl = (c.idx % labelStep === 0) || c.idx === coords.length - 1;
      return `
        ${showLbl ? `<text x="${c.x}" y="${H - 12}" text-anchor="middle" fill="${C_MUTED}" font-size="10">${esc(c.shortLabel)}</text>` : ""}
        <circle class="evo-dot" data-hist-id="${esc(c.histId)}" cx="${c.x}" cy="${c.y}" r="5" fill="${dotColor}" stroke="var(--surface)" stroke-width="2">
          <title>${esc(c.tooltip)}</title>
        </circle>
      `;
    }).join("");

    container.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de resultados">${grid}${lineHtml}${dotsHtml}</svg>`;

    if (typeof onPointClick === "function") {
      container.querySelectorAll(".evo-dot").forEach(dot => {
        dot.addEventListener("click", () => onPointClick(dot.dataset.histId));
      });
    }
  }

  return {
    renderDonut,
    renderStackedTopicBars,
    renderAccuracyTopicBars,
    renderWrongByTopicBars,
    renderEvolutionLine
  };
})();
