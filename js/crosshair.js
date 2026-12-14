"use strict";

// =========================================================================
// MIRA CENTRAL EXACTA + CINTA MÉTRICA EN VIVO (SIMPLE Y DOBLE)
// =========================================================================
function updateCrosshairGeometry() {
  const hudRect = el.topHud.getBoundingClientRect();
  const dockRect = el.bottomDock.getBoundingClientRect();
  const topBound = Math.max(0, hudRect.bottom);
  const bottomBound = dockRect.top > topBound ? dockRect.top : window.innerHeight - 135;
  crosshairX = Math.round(window.innerWidth / 2);
  crosshairY = Math.round((topBound + bottomBound) / 2);
  el.crosshairOverlay.style.left = crosshairX + "px";
  el.crosshairOverlay.style.top = crosshairY + "px";
}

function getCrosshairLatLng() {
  return map.containerPointToLatLng([crosshairX, crosshairY]);
}

function panLatLngToCrosshairKeepZoom(lat, lon, minZoom = null) {
  updateCrosshairGeometry();
  const targetZoom = minZoom !== null ? Math.max(map.getZoom(), minZoom) : map.getZoom();
  map.setView([lat, lon], targetZoom, { animate: false });
  const ptTarget = map.latLngToContainerPoint([lat, lon]);
  const centerPt = map.latLngToContainerPoint(map.getCenter());
  const newCenterPt = L.point(
    centerPt.x + (ptTarget.x - crosshairX),
    centerPt.y + (ptTarget.y - crosshairY)
  );
  map.setView(map.containerPointToLatLng(newCenterPt), targetZoom, { animate: false });
}

function panLatLngToCrosshair(lat, lon) {
  panLatLngToCrosshairKeepZoom(lat, lon, 19);
}

function getPrevPoleInRamal(ramalName, beforeIdx = null) {
  const limit = beforeIdx !== null ? beforeIdx : state.poles.length;
  for (let i = limit - 1; i >= 0; i--) {
    if ((state.poles[i].Ramal || DEFAULT_RAMAL) === ramalName) {
      return state.poles[i];
    }
  }
  return null;
}

function getNextPoleInRamal(ramalName, afterIdx) {
  for (let i = afterIdx + 1; i < state.poles.length; i++) {
    if ((state.poles[i].Ramal || DEFAULT_RAMAL) === ramalName) {
      return state.poles[i];
    }
  }
  return null;
}

function drawGuideSpan(pA, pB, lineColor) {
  L.polyline(
    [[pA.Latitud, pA.Longitud], [pB.lat, pB.lng]],
    { color: "#0F172A", weight: 5, opacity: 0.45, dashArray: "7 6", interactive: false }
  ).addTo(crosshairLayerGroup);

  L.polyline(
    [[pA.Latitud, pA.Longitud], [pB.lat, pB.lng]],
    { color: lineColor, weight: 3, opacity: 0.95, dashArray: "7 6", interactive: false }
  ).addTo(crosshairLayerGroup);
}

function updateCrosshairMeasure() {
  crosshairLayerGroup.clearLayers();
  const isSpecial = relocatingIndex !== null || insertingAfterIndex !== null;
  if (activeDrawer !== null || el.gpsModal.classList.contains("visible") || (!crosshairEnabled && !isSpecial)) return;

  const target = getCrosshairLatLng();
  const independent = isIndependentMode();
  const maxSpan = Number(state.maxSpanM) || 35;

  // Modos especiales: Reubicar poste o Insertar en el medio (doble cinta métrica)
  if (relocatingIndex !== null || insertingAfterIndex !== null) {
    let prev = null;
    let next = null;
    let fallbackLabel = "";

    if (relocatingIndex !== null && state.poles[relocatingIndex]) {
      const p = state.poles[relocatingIndex];
      const ramal = p.Ramal || DEFAULT_RAMAL;
      prev = getPrevPoleInRamal(ramal, relocatingIndex);
      next = getNextPoleInRamal(ramal, relocatingIndex);
      fallbackLabel = `Moviendo ${p.ID_Poste}`;
    } else if (insertingAfterIndex !== null && state.poles[insertingAfterIndex]) {
      const ref = state.poles[insertingAfterIndex];
      const ramal = ref.Ramal || DEFAULT_RAMAL;
      prev = ref;
      next = getNextPoleInRamal(ramal, insertingAfterIndex);
      fallbackLabel = `Insertar después de ${ref.ID_Poste}`;
    }

    if (!prev && !next) {
      el.crosshairDistPill.className = "crosshair-dist-pill idle";
      el.crosshairDistPill.textContent = fallbackLabel || "Ubicá la mira y confirmá";
      return;
    }

    let anyTooClose = false;
    let anyExceeds = false;
    const parts = [];

    if (prev) {
      const dPrev = geodesicDistanceM(prev.Latitud, prev.Longitud, target.lat, target.lng);
      const closePrev = dPrev < 2.0;
      const excPrev = !independent && dPrev > maxSpan;
      if (closePrev) anyTooClose = true;
      if (excPrev) anyExceeds = true;
      const cPrev = closePrev ? "#F97316" : excPrev ? "#EF4444" : "#22C55E";
      drawGuideSpan(prev, target, cPrev);
      parts.push(`← ${dPrev.toFixed(1)} m`);
    }

    if (next) {
      const dNext = geodesicDistanceM(next.Latitud, next.Longitud, target.lat, target.lng);
      const closeNext = dNext < 2.0;
      const excNext = !independent && dNext > maxSpan;
      if (closeNext) anyTooClose = true;
      if (excNext) anyExceeds = true;
      const cNext = closeNext ? "#F97316" : excNext ? "#EF4444" : "#22C55E";
      drawGuideSpan(next, target, cNext);
      parts.push(`${dNext.toFixed(1)} m →`);
    }

    let cls = "crosshair-dist-pill";
    if (anyExceeds) cls += " warn";
    else if (anyTooClose) cls += " close-warn";
    else if (independent) cls += " idle";
    el.crosshairDistPill.className = cls;
    el.crosshairDistPill.textContent = (anyExceeds || anyTooClose ? "⚠ " : "") + parts.join(" | ");
    return;
  }

  // Modo normal: cinta métrica desde último poste del tramo activo
  const ramalName = (state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
  const prev = getPrevPoleInRamal(ramalName);

  if (!prev) {
    el.crosshairDistPill.className = "crosshair-dist-pill idle";
    el.crosshairDistPill.textContent =
      state.poles.length === 0 ? "Mové el mapa y tocá Marcar" : `Inicio "${ramalName}" · Tocá Marcar`;
    return;
  }

  const d = geodesicDistanceM(prev.Latitud, prev.Longitud, target.lat, target.lng);
  let cls = "crosshair-dist-pill";
  let lineColor = "#22C55E";
  let txt = `${d.toFixed(1)} m`;

  if (d < 2.0) {
    cls += " close-warn";
    lineColor = "#F97316";
    txt = `⚠ ${d.toFixed(1)} m (muy cerca)`;
  } else if (!independent && d > maxSpan) {
    cls += " warn";
    lineColor = "#EF4444";
    txt = `⚠ ${d.toFixed(1)} m (>${maxSpan}m)`;
  } else if (independent) {
    cls += " idle";
    lineColor = "#38BDF8";
    txt = `${d.toFixed(1)} m desde ${prev.ID_Poste}`;
  }

  el.crosshairDistPill.className = cls;
  el.crosshairDistPill.textContent = txt;
  drawGuideSpan(prev, target, lineColor);
}

function updateSpecialModeDock() {
  const isSpecial = relocatingIndex !== null || insertingAfterIndex !== null;
  el.dockNormalWrap.style.display = isSpecial ? "none" : "flex";
  el.dockModeBar.classList.toggle("visible", isSpecial);

  if (relocatingIndex !== null && state.poles[relocatingIndex]) {
    el.dockModeText.textContent = `📍 Reubicando ${state.poles[relocatingIndex].ID_Poste} — Mové el mapa al lugar correcto`;
  } else if (insertingAfterIndex !== null && state.poles[insertingAfterIndex]) {
    const ref = state.poles[insertingAfterIndex];
    const pr = getPreset(state.activeTipoAp);
    el.dockModeText.textContent = `➕ Insertando ${pr.shortLabel} después de ${ref.ID_Poste} (${ref.Ramal})`;
  }

  requestAnimationFrame(() => {
    updateCrosshairGeometry();
    updateCrosshairMeasure();
  });
}

function exitSpecialMode() {
  relocatingIndex = null;
  insertingAfterIndex = null;
  updateSpecialModeDock();
}

function enterRelocateMode(idx) {
  const p = state.poles[idx];
  if (!p) return;
  insertingAfterIndex = null;
  closeDrawers(false);
  relocatingIndex = idx;
  panLatLngToCrosshair(p.Latitud, p.Longitud);
  renderAll();
  updateSpecialModeDock();
  updateCrosshairVisibility();
}

function enterInsertAfterMode(idx) {
  const ref = state.poles[idx];
  if (!ref) return;
  relocatingIndex = null;
  closeDrawers(false);
  insertingAfterIndex = idx;
  const next = getNextPoleInRamal(ref.Ramal || DEFAULT_RAMAL, idx);
  if (next) {
    panLatLngToCrosshair((ref.Latitud + next.Latitud) / 2, (ref.Longitud + next.Longitud) / 2);
  } else {
    panLatLngToCrosshair(ref.Latitud, ref.Longitud);
  }
  updateSpecialModeDock();
  updateCrosshairVisibility();
}

function applySpecialLocation(lat, lon, methodTag, precisionGpsM = null) {
  if (relocatingIndex !== null && state.poles[relocatingIndex]) {
    const p = state.poles[relocatingIndex];
    p.Latitud = Number(lat.toFixed(6));
    p.Longitud = Number(lon.toFixed(6));
    p.Metodo_Captura = methodTag === "GPS" ? `GPS Reub.` : (String(p.Metodo_Captura || "Campo").includes("Reubicado") ? p.Metodo_Captura : `${p.Metodo_Captura || "Campo"} (Reubicado)`);
    p.Precision_GPS_m = Number.isFinite(precisionGpsM) ? Number(precisionGpsM.toFixed(1)) : null;
    saveState();
    exitSpecialMode();
    renderAll();
    showToast(`✓ ${p.ID_Poste} reubicado`, "success");
    return;
  }

  if (insertingAfterIndex !== null && state.poles[insertingAfterIndex]) {
    const ref = state.poles[insertingAfterIndex];
    const insertIdx = insertingAfterIndex + 1;
    const record = buildNewPoleRecord(lat, lon, methodTag, ref.Ramal || DEFAULT_RAMAL, precisionGpsM);
    state.poles.splice(insertIdx, 0, record);
    normalizeOrder();
    saveState();
    exitSpecialMode();
    renderAll();
    showToast(`✓ ${record.ID_Poste} insertado después de ${ref.ID_Poste}`, "success");
  }
}

el.btnConfirmSpecialMode.addEventListener("click", () => {
  const pt = getCrosshairLatLng();
  applySpecialLocation(pt.lat, pt.lng, "Mira en mapa");
});

el.btnCancelSpecialMode.addEventListener("click", () => {
  exitSpecialMode();
  showToast("Acción cancelada");
});

map.on("move zoom", updateCrosshairMeasure);
window.addEventListener("resize", () => {
  updateCrosshairGeometry();
  updateCrosshairMeasure();
});
window.addEventListener("orientationchange", () => {
  setTimeout(() => {
    updateCrosshairGeometry();
    updateCrosshairMeasure();
  }, 120);
});
