"use strict";

// =========================================================================
// RENDERIZADO DEL MAPA, MARCADORES DIFERENCIADOS Y LISTA
// =========================================================================
function markerVisual(pole, isEditing) {
  const tipoAp = inferTipoAp(pole);
  const sz = isEditing ? 32 : 26;
  const hasLum = pole.Luminaria !== "Sin luminaria" && !ACCESSORY_ITEMS.has(pole.Luminaria);
  const isDouble = String(pole.Brazo || "").toLowerCase().includes("doble") || pole.Luminaria === "Doble brazo";

  let bg = "#1D4ED8";
  let border = "#FFFFFF";
  let color = "#FFFFFF";
  let radius = "50%";
  let text = escapeHtml(pole.ID_Poste);

  if (tipoAp === "C2_T500") {
    bg = "#FFFFFF";
    border = "#1E1B4B";
    color = "#1E1B4B";
  } else if (tipoAp === "MADERA") {
    bg = "#92400E";
    border = "#FDE68A";
  } else if (tipoAp === "EXIST_BZ") {
    bg = "#0F766E";
    border = "#CCFBF1";
  } else if (tipoAp === "PE_M") {
    bg = "#D97706";
    border = "#FEF3C7";
    radius = "7px";
    text = "⚡";
  } else if (pole.Luminaria === "Cámara / Domo" || pole.Tipo_Estructura === "Columna Cámara/Especial") {
    bg = "#0891B2";
  } else if (pole.Luminaria === "Caja Empalme FO") {
    bg = "#B45309";
  }

  if (isEditing) {
    border = "#FACC15";
  }

  const lumDot = hasLum
    ? `<span style="position:absolute;top:-4px;right:-4px;min-width:10px;height:10px;padding:0 2px;border-radius:999px;background:#FACC15;border:1.2px solid #0F172A;color:#0F172A;font-size:7.5px;font-weight:900;display:flex;align-items:center;justify-content:center;">${isDouble ? "2" : ""}</span>`
    : "";

  const borderWidth = tipoAp === "C2_T500" || isEditing ? "3px" : "2.2px";
  return {
    size: sz,
    html: `<div style="position:relative;width:${sz}px;height:${sz}px;border-radius:${radius};background:${bg};border:${borderWidth} solid ${border};color:${color};font-size:${tipoAp === "PE_M" ? 13 : 10.5}px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 7px rgba(0,0,0,0.55);">${text}${lumDot}</div>`,
  };
}

function refreshRamalDatalist() {
  const seen = new Set([DEFAULT_RAMAL]);
  for (const p of state.poles) {
    const r = String(p.Ramal || DEFAULT_RAMAL).trim();
    if (r) seen.add(r);
  }
  el.ramalOptions.innerHTML = Array.from(seen)
    .map((r) => `<option value="${escapeHtml(r)}"></option>`)
    .join("");
}

function renderAll() {
  spansLayerGroup.clearLayers();
  labelsLayerGroup.clearLayers();
  polesLayerGroup.clearLayers();

  const independent = isIndependentMode();
  const maxSpan = Number(state.maxSpanM) || 35;
  let totalDist = 0;
  let exceededCount = 0;
  const segDistances = new Array(state.poles.length).fill(0);
  const segPrevIds = new Array(state.poles.length).fill(null);
  const branchLastIdx = new Map();
  const branchMetrics = new Map();

  // 1. Polilíneas, cotas y subtotales por ramal
  for (let i = 0; i < state.poles.length; i++) {
    const p2 = state.poles[i];
    const ramal = String(p2.Ramal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
    p2.Ramal = ramal;

    if (!branchMetrics.has(ramal)) {
      branchMetrics.set(ramal, { count: 0, dist: 0 });
    }
    branchMetrics.get(ramal).count += 1;

    if (branchLastIdx.has(ramal)) {
      const prevIdx = branchLastIdx.get(ramal);
      const p1 = state.poles[prevIdx];
      const d = geodesicDistanceM(p1.Latitud, p1.Longitud, p2.Latitud, p2.Longitud);
      segDistances[i] = d;
      segPrevIds[i] = p1.ID_Poste;

      if (!independent) {
        totalDist += d;
        branchMetrics.get(ramal).dist += d;
        const isExceeded = d > maxSpan;
        const isDup = d < 2.0;
        if (isExceeded) exceededCount++;

        const lineColor = isExceeded ? "#EF4444" : isDup ? "#F97316" : "#22C55E";
        const badgeBg = isExceeded ? "#DC2626" : isDup ? "#EA580C" : "#0F172A";
        const badgeBorder = isExceeded ? "#FCA5A5" : isDup ? "#FDBA74" : "#22C55E";
        const badgeTxt = (isExceeded || isDup ? "⚠ " : "") + d.toFixed(1) + " m";

        L.polyline(
          [[p1.Latitud, p1.Longitud], [p2.Latitud, p2.Longitud]],
          { color: "#0F172A", weight: 7, opacity: 0.55, interactive: false }
        ).addTo(spansLayerGroup);

        L.polyline(
          [[p1.Latitud, p1.Longitud], [p2.Latitud, p2.Longitud]],
          {
            color: lineColor,
            weight: 4,
            opacity: 0.95,
            dashArray: isDup ? "6 6" : null,
            interactive: false,
          }
        ).addTo(spansLayerGroup);

        const midLat = (p1.Latitud + p2.Latitud) / 2;
        const midLon = (p1.Longitud + p2.Longitud) / 2;
        const labelIcon = L.divIcon({
          className: "",
          iconSize: [0, 0],
          html: `<div style="pointer-events:none;transform:translate(-50%,-50%);display:inline-block;background:${badgeBg};color:#fff;font-size:10.5px;font-weight:800;padding:2px 6px;border-radius:999px;border:1.5px solid ${badgeBorder};white-space:nowrap;box-shadow:0 2px 5px rgba(0,0,0,0.45);">${badgeTxt}</div>`,
        });
        L.marker([midLat, midLon], { icon: labelIcon, interactive: false }).addTo(labelsLayerGroup);
      }
    }
    branchLastIdx.set(ramal, i);
  }

  // 2. Marcadores arrastrables de postes
  state.poles.forEach((pole, idx) => {
    const isEditing = editingIndex === idx || relocatingIndex === idx;
    const vis = markerVisual(pole, isEditing);
    const icon = L.divIcon({
      className: "",
      iconSize: [vis.size, vis.size],
      iconAnchor: [vis.size / 2, vis.size / 2],
      html: vis.html,
    });

    const marker = L.marker([pole.Latitud, pole.Longitud], {
      icon,
      draggable: true,
    }).addTo(polesLayerGroup);

    marker.on("click", (ev) => {
      L.DomEvent.stopPropagation(ev);
      startEditPole(idx);
    });

    marker.on("dragend", (ev) => {
      const ll = ev.target.getLatLng();
      state.poles[idx].Latitud = Number(ll.lat.toFixed(6));
      state.poles[idx].Longitud = Number(ll.lng.toFixed(6));
      if (!String(state.poles[idx].Metodo_Captura || "").includes("Ajustado")) {
        state.poles[idx].Metodo_Captura =
          (state.poles[idx].Metodo_Captura || "Manual") + " (Ajustado)";
      }
      saveState();
      renderAll();
      showToast(`${pole.ID_Poste} movido`, "success");
    });
  });

  // 3. HUD, Dock y Lista
  const obraLabel = (state.obra || "").trim() || "Relevamiento AP";
  const activeRamal = (state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
  const distinctRamales = new Set([...branchMetrics.keys(), activeRamal]);
  const isMultiRamal = distinctRamales.size > 1;

  el.hudProjectTitle.textContent = obraLabel;
  if (independent) {
    el.hudProjectSub.textContent = isMultiRamal
      ? `${activeRamal} · ${state.poles.length} pts`
      : `${state.poles.length} puntos`;
  } else {
    el.hudProjectSub.textContent = isMultiRamal
      ? `${activeRamal} · ${state.poles.length} pts · ${totalDist.toFixed(1)} m`
      : `${state.poles.length} pts · ${totalDist.toFixed(1)} m`;
  }

  el.btnOpenList.textContent = `📋 Lista (${state.poles.length})`;
  el.btnUndoLast.disabled = state.poles.length === 0;
  const hasPointsInRamal = Boolean(getPrevPoleInRamal(activeRamal));
  el.btnCutLine.disabled = independent || !hasPointsInRamal;
  el.btnCutLine.textContent = !independent && !hasPointsInRamal && state.poles.length > 0 ? "✂ Cortado" : "✂ Cortar";

  el.statCount.textContent = String(state.poles.length);
  el.statDist.textContent = independent ? "N/A" : `${totalDist.toFixed(1)} m`;
  el.statAlerts.textContent = independent ? "—" : String(exceededCount);
  el.statAlerts.style.color = !independent && exceededCount > 0 ? "#DC2626" : "#15803D";

  refreshRamalDatalist();
  renderTypeCountBar();
  renderRamalSummaryBar(branchMetrics, independent);
  renderPolesList(segDistances, segPrevIds, maxSpan);
  updateLiveRangefinder();
  updateCrosshairMeasure();
}

function renderTypeCountBar() {
  const counts = { C1_T200: 0, C2_T500: 0, MADERA: 0, EXIST_BZ: 0, PE_M: 0 };
  for (const p of state.poles) {
    const t = inferTipoAp(p);
    counts[t] = (counts[t] || 0) + 1;
  }
  const badges = [
    ["C1", counts.C1_T200],
    ["C2", counts.C2_T500],
    ["Madera", counts.MADERA],
    ["Exist.", counts.EXIST_BZ],
    ["PE M", counts.PE_M],
  ]
    .filter(([, n]) => n > 0)
    .map(([lbl, n]) => `<span class="count-badge">${lbl}: ${n}</span>`);
  el.typeCountBar.innerHTML = badges.join("");
}

function renderRamalSummaryBar(branchMetrics, independent) {
  if (branchMetrics.size <= 1) {
    el.ramalSummaryBar.innerHTML = "";
    el.ramalSummaryBar.style.display = "none";
    return;
  }
  el.ramalSummaryBar.style.display = "flex";
  const items = [];
  for (const [ramal, info] of branchMetrics.entries()) {
    const txt = independent
      ? `${ramal} (${info.count})`
      : `${ramal}: ${info.dist.toFixed(1)} m (${info.count})`;
    items.push(`<span class="count-badge" style="background:#EFF6FF; color:#1E40AF; border-color:#BFDBFE;">${escapeHtml(txt)}</span>`);
  }
  el.ramalSummaryBar.innerHTML = items.join("");
}

function renderPolesList(segDistances, segPrevIds, maxSpan) {
  if (state.poles.length === 0) {
    el.polesListContainer.innerHTML =
      `<div style="text-align:center;color:#64748B;font-size:13px;padding:20px 8px;">Todavía no marcaste puntos.<br>Mové el mapa y tocá <strong>📍 Marcar</strong> o <strong>📡 GPS aquí</strong>.</div>`;
    return;
  }

  el.polesListContainer.innerHTML = "";
  state.poles.forEach((p, idx) => {
    const card = document.createElement("div");
    card.className = "pole-item" + (editingIndex === idx ? " active" : "");

    const preset = getPreset(inferTipoAp(p));
    const prevId = segPrevIds[idx];
    let distBadge = `<span class="dist-pill" style="background:#EFF6FF;color:#1D4ED8;">Inicio</span>`;
    if (prevId) {
      const d = segDistances[idx];
      const warn = isIndependentMode() ? d < 2 : d > maxSpan || d < 2;
      distBadge = `<span class="dist-pill ${warn ? "warn" : ""}">${warn ? "⚠ " : ""}+${d.toFixed(1)} m desde ${escapeHtml(prevId)}</span>`;
    }
    const ramalTag =
      p.Ramal && p.Ramal !== DEFAULT_RAMAL
        ? `<span style="font-size:10.5px;font-weight:700;background:#E0F2FE;color:#0369A1;padding:2px 6px;border-radius:6px;">${escapeHtml(p.Ramal)}</span>`
        : "";

    const altInfo = p.Altura_m ? ` ${p.Altura_m}m` : "";
    const brazoInfo = p.Brazo && p.Brazo !== "Sin brazo" ? ` · ${p.Brazo}` : "";
    const lumInfo = p.Luminaria && p.Luminaria !== "Sin luminaria" ? ` · ${p.Luminaria}` : "";
    const codeLabel = inferTipoAp(p) === "PE_M" ? "SET" : "EDET";

    card.innerHTML = `
      <div class="pole-item-head">
        <div class="pole-title">#${idx + 1} · ${escapeHtml(p.ID_Poste)} <span class="count-badge">${escapeHtml(preset.shortLabel)}</span> ${ramalTag}</div>
        ${distBadge}
      </div>
      <div class="pole-meta">
        <strong>${escapeHtml(p.Tipo_Estructura)}${escapeHtml(altInfo)}</strong>${escapeHtml(brazoInfo)}${escapeHtml(lumInfo)}<br>
        ${p.Codigo_EDET ? `${codeLabel}: <strong>${escapeHtml(p.Codigo_EDET)}</strong> · ` : ""}${p.Puesta_Tierra ? "⚡ Con PAT · " : ""}${escapeHtml(p.Metodo_Captura || "Campo")}<br>
        ${p.Referencia_Esquina ? `Ref.: ${escapeHtml(p.Referencia_Esquina)}` : ""}
      </div>
      <div class="pole-actions">
        <button type="button" class="mini-btn" data-act="center">🎯 Ver</button>
        <button type="button" class="mini-btn" data-act="edit">✏️ Editar</button>
        <button type="button" class="mini-btn" data-act="move">📍 Mover</button>
        <button type="button" class="mini-btn" data-act="insert">➕ Insertar</button>
        ${idx > 0 ? `<button type="button" class="mini-btn" data-act="up">↑</button>` : ""}
        ${idx < state.poles.length - 1 ? `<button type="button" class="mini-btn" data-act="down">↓</button>` : ""}
        <button type="button" class="mini-btn danger" data-act="del">🗑</button>
      </div>
    `;

    card.querySelector('[data-act="center"]').addEventListener("click", () => {
      map.setView([p.Latitud, p.Longitud], Math.max(map.getZoom(), 19));
      closeDrawers(true);
    });
    card.querySelector('[data-act="edit"]').addEventListener("click", () => {
      startEditPole(idx);
    });
    card.querySelector('[data-act="move"]').addEventListener("click", () => {
      enterRelocateMode(idx);
    });
    card.querySelector('[data-act="insert"]').addEventListener("click", () => {
      enterInsertAfterMode(idx);
    });
    const btnUp = card.querySelector('[data-act="up"]');
    if (btnUp) {
      btnUp.addEventListener("click", () => {
        [state.poles[idx - 1], state.poles[idx]] = [state.poles[idx], state.poles[idx - 1]];
        normalizeOrder();
        saveState();
        renderAll();
      });
    }
    const btnDown = card.querySelector('[data-act="down"]');
    if (btnDown) {
      btnDown.addEventListener("click", () => {
        [state.poles[idx + 1], state.poles[idx]] = [state.poles[idx], state.poles[idx + 1]];
        normalizeOrder();
        saveState();
        renderAll();
      });
    }
    card.querySelector('[data-act="del"]').addEventListener("click", () => {
      if (!confirm(`¿Borrar ${p.ID_Poste}?`)) return;
      state.poles.splice(idx, 1);
      normalizeOrder();
      saveState();
      renderAll();
      showToast(`Punto ${p.ID_Poste} borrado`);
    });

    el.polesListContainer.appendChild(card);
  });
}

function normalizeOrder() {
  state.poles.forEach((p, idx) => {
    p.Orden = idx + 1;
  });
}
