"use strict";

// =========================================================================
// TIRA RÁPIDA DE TIPOS DE POSTE + AJUSTES RÁPIDOS + TRAMOS
// =========================================================================
function shortConfigLabel() {
  const alt = normalizeAltura(state.activeAltura || "9");
  const lum = state.activeLum || "LED 200W";
  const shortLum = lum.replace("Sin luminaria", "S/Lum").replace("LED ", "").replace("Gota ", "G");
  let bzTag = "S/Bz";
  if (state.activeBrazoMode !== "Sin brazo") {
    const cleanLen = String(state.activeBrazoLen || "2.5 m").replace(/\s+/g, "");
    bzTag = state.activeBrazoMode === "Doble" ? `2×${cleanLen}` : `Bz ${cleanLen}`;
  }
  return `⚙ ${alt}m·${bzTag}·${shortLum} ▾`;
}

function renderQuickTypeStrip() {
  el.quickTypeStrip.innerHTML = "";
  for (const pr of AP_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "type-pill" + (state.activeTipoAp === pr.id ? " active" : "");
    btn.setAttribute("data-ap", pr.id);
    btn.textContent = pr.chipLabel;
    btn.addEventListener("click", () => {
      state.activeTipoAp = pr.id;
      saveState();
      renderQuickTypeStrip();
    });
    el.quickTypeStrip.appendChild(btn);
  }

  const cfgBtn = document.createElement("button");
  cfgBtn.type = "button";
  cfgBtn.className = "type-config-pill";
  cfgBtn.id = "btnQuickConfig";
  cfgBtn.textContent = shortConfigLabel();
  cfgBtn.addEventListener("click", () => {
    renderDefaultsDrawer();
    openDrawer("drawerDefaults");
  });
  el.quickTypeStrip.appendChild(cfgBtn);

  const activePreset = getPreset(state.activeTipoAp);
  el.dropCenterLabel.textContent = activePreset.dropLabel;
}

function buildChips(container, items, getSelected, onSelect) {
  container.innerHTML = "";
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (getSelected() === item ? " selected" : "");
    btn.textContent = item;
    btn.addEventListener("click", () => {
      onSelect(item);
      buildChips(container, items, getSelected, onSelect);
    });
    container.appendChild(btn);
  }
}

function renderDefaultsDrawer() {
  buildChips(el.chipsDefaultLum, QUICK_LUM_OPTIONS, () => state.activeLum, (v) => {
    state.activeLum = v;
    saveState();
    renderQuickTypeStrip();
  });

  buildChips(el.chipsDefaultBrazoMode, BRAZO_MODES, () => state.activeBrazoMode, (v) => {
    state.activeBrazoMode = v;
    el.defaultBrazoLenWrap.style.display = v === "Sin brazo" ? "none" : "block";
    saveState();
    renderQuickTypeStrip();
  });

  el.defaultBrazoLenWrap.style.display = state.activeBrazoMode === "Sin brazo" ? "none" : "block";
  buildChips(el.chipsDefaultBrazoLen, BRAZO_LENGTHS, () => normalizeBrazoLen(state.activeBrazoLen), (v) => {
    state.activeBrazoLen = v;
    el.inputDefaultBrazoLenCustom.value = "";
    saveState();
    renderQuickTypeStrip();
  });
  el.inputDefaultBrazoLenCustom.value = BRAZO_LENGTHS.includes(normalizeBrazoLen(state.activeBrazoLen)) ? "" : state.activeBrazoLen;

  buildChips(el.chipsDefaultAltura, ALTURA_OPTIONS, () => normalizeAltura(state.activeAltura), (v) => {
    state.activeAltura = v;
    el.inputDefaultAlturaCustom.value = "";
    saveState();
    renderQuickTypeStrip();
  });
  el.inputDefaultAlturaCustom.value = ALTURA_OPTIONS.includes(normalizeAltura(state.activeAltura)) ? "" : state.activeAltura;

  el.inputActiveRamal.value = state.activeRamal || DEFAULT_RAMAL;
}

el.inputDefaultBrazoLenCustom.addEventListener("input", () => {
  const val = el.inputDefaultBrazoLenCustom.value.trim();
  if (!val) return;
  state.activeBrazoLen = normalizeBrazoLen(val);
  saveState();
  renderQuickTypeStrip();
  buildChips(el.chipsDefaultBrazoLen, BRAZO_LENGTHS, () => normalizeBrazoLen(state.activeBrazoLen), (v) => {
    state.activeBrazoLen = v;
    el.inputDefaultBrazoLenCustom.value = "";
    saveState();
    renderQuickTypeStrip();
  });
});

el.inputDefaultAlturaCustom.addEventListener("input", () => {
  const val = normalizeAltura(el.inputDefaultAlturaCustom.value);
  if (!val) return;
  state.activeAltura = val;
  saveState();
  renderQuickTypeStrip();
  buildChips(el.chipsDefaultAltura, ALTURA_OPTIONS, () => normalizeAltura(state.activeAltura), (v) => {
    state.activeAltura = v;
    el.inputDefaultAlturaCustom.value = "";
    saveState();
    renderQuickTypeStrip();
  });
});

el.inputActiveRamal.addEventListener("input", () => {
  state.activeRamal = el.inputActiveRamal.value.trim() || DEFAULT_RAMAL;
  saveState();
  renderAll();
});

function startNextTramo(fromCut = false) {
  const curRamal = (state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
  const prevLast = fromCut ? getPrevPoleInRamal(curRamal) : null;
  let maxN = 1;
  const allRamales = [...state.poles.map((p) => p.Ramal || DEFAULT_RAMAL), curRamal];
  for (const r of allRamales) {
    const m = String(r).match(/tramo\s*(\d+)/i);
    if (m) maxN = Math.max(maxN, parseInt(m[1], 10));
  }
  const nextTramo = `Tramo ${maxN + 1}`;
  state.activeRamal = nextTramo;
  el.inputActiveRamal.value = nextTramo;
  saveState();
  renderAll();
  if (fromCut) {
    showToast(`✂ Línea cortada${prevLast ? " en " + prevLast.ID_Poste : ""} · ${nextTramo} listo`, "success");
  } else {
    showToast(`✓ Tramo activo: ${nextTramo}`, "success");
  }
}

el.btnNewTramo.addEventListener("click", () => startNextTramo(false));
el.btnCutLine.addEventListener("click", () => {
  if (isIndependentMode()) return;
  const curRamal = (state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
  if (!getPrevPoleInRamal(curRamal)) return;
  startNextTramo(true);
});

// =========================================================================
// GUARDADO INSTANTÁNEO EN 1 TOQUE (MIRA O GPS) + DESHACER
// =========================================================================
function countTrailingC1(ramalName) {
  let count = 0;
  for (let i = state.poles.length - 1; i >= 0; i--) {
    const p = state.poles[i];
    if ((p.Ramal || DEFAULT_RAMAL) !== ramalName) continue;
    if (inferTipoAp(p) === "C1_T200") count++;
    else break;
  }
  return count;
}

function buildNewPoleRecord(lat, lon, metodo, ramalOverride = null, precisionGpsM = null) {
  const preset = getPreset(state.activeTipoAp);
  const ramalVal = (ramalOverride || state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
  const { id: poleId } = ensureUniquePoleId(nextPoleId());

  const luminaria = preset.usesActiveLum ? state.activeLum : preset.fixedLum;
  const brazo = preset.usesActiveBrazo ? formatBrazo(state.activeBrazoMode, state.activeBrazoLen) : preset.fixedBrazo;
  const altura = preset.usesActiveAltura ? normalizeAltura(state.activeAltura || "9") : "";

  return {
    Orden: state.poles.length + 1,
    ID_Poste: poleId,
    Ramal: ramalVal,
    Latitud: Number(lat.toFixed(6)),
    Longitud: Number(lon.toFixed(6)),
    Tipo_AP: preset.id,
    Tipo_Estructura: preset.estructura,
    Funcion_Apoyo: preset.funcion,
    Brazo: brazo,
    Luminaria: luminaria,
    Altura_m: altura,
    Codigo_EDET: "",
    Puesta_Tierra: preset.pat,
    Referencia_Esquina: "",
    Observaciones: "",
    Metodo_Captura: metodo,
    Precision_GPS_m: Number.isFinite(precisionGpsM) ? Number(precisionGpsM.toFixed(1)) : null,
  };
}

function addPoleAtLocation(lat, lon, metodo, customSuccessToast = null, precisionGpsM = null) {
  const preset = getPreset(state.activeTipoAp);
  const ramalVal = (state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
  const prev = getPrevPoleInRamal(ramalVal);
  const distM = prev ? geodesicDistanceM(prev.Latitud, prev.Longitud, lat, lon) : null;
  const record = buildNewPoleRecord(lat, lon, metodo, ramalVal, precisionGpsM);

  state.poles.push(record);
  normalizeOrder();
  saveState();
  renderAll();

  if (typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(25);
    } catch (_) {}
  }

  const backupHint = state.poles.length % 10 === 0 ? " · 💾 Descargá .KML de respaldo" : "";
  if (customSuccessToast) {
    showToast(`${customSuccessToast}${backupHint}`, "success");
  } else if (state.tipoObra === WORK_TYPE_LIGHTING && countTrailingC1(ramalVal) === 5) {
    showToast("Tip: 5 C1 seguidas — ¿toca una C2 (500kg)?");
  } else if (distM !== null && !isIndependentMode() && distM > (Number(state.maxSpanM) || 35)) {
    showToast(`${record.ID_Poste} (${preset.shortLabel}) · ⚠ ${distM.toFixed(1)} m${backupHint}`, "warn");
  } else {
    const distSuffix = distM !== null ? ` · ${distM.toFixed(1)} m` : "";
    showToast(`✓ ${record.ID_Poste} (${preset.shortLabel})${distSuffix}${backupHint}`, "success");
  }
}

el.btnDropCenter.addEventListener("click", () => {
  if (!crosshairEnabled) {
    crosshairEnabled = true;
    el.btnToggleCrosshair.classList.add("active");
    updateCrosshairVisibility();
    showToast("Mira activada — tocá Marcar para confirmar");
    return;
  }
  const pt = getCrosshairLatLng();
  addPoleAtLocation(pt.lat, pt.lng, "Mira en mapa");
});

el.btnUndoLast.addEventListener("click", () => {
  if (state.poles.length === 0) return;
  const removed = state.poles.pop();
  if (editingIndex !== null && editingIndex >= state.poles.length) {
    closeDrawers(false);
  }
  normalizeOrder();
  saveState();
  renderAll();
  showToast(`↩ Se deshizo ${removed.ID_Poste}`);
});
