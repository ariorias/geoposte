"use strict";

// =========================================================================
// DRAWER DE EDICIÓN PUNTUAL (AL TOCAR MARCADOR O DESDE LISTA)
// =========================================================================
function startEditPole(idx) {
  const p = state.poles[idx];
  if (!p) return;
  if (relocatingIndex !== null || insertingAfterIndex !== null) {
    exitSpecialMode();
  }
  // Abrir primero: openDrawer() → closeDrawers() anula editingIndex/editDraft, así que
  // el estado de edición debe crearse DESPUÉS de abrir el cajón (si no, nada responde).
  openDrawer("drawerEdit");
  editingIndex = idx;
  const parsedBz = parseBrazo(p.Brazo);
  editDraft = {
    ...p,
    Tipo_AP: inferTipoAp(p),
    brazoMode: parsedBz.mode,
    brazoLen: parsedBz.len,
    Altura_m: normalizeAltura(p.Altura_m),
  };

  el.editTitle.textContent = `Editar ${editDraft.ID_Poste}`;
  const prev = getPrevPoleInRamal(editDraft.Ramal || DEFAULT_RAMAL, idx);
  if (prev) {
    const d = geodesicDistanceM(prev.Latitud, prev.Longitud, editDraft.Latitud, editDraft.Longitud);
    const warn = !isIndependentMode() && (d > (Number(state.maxSpanM) || 35) || d < 2);
    el.editSpanPill.className = "drawer-subpill" + (warn ? " warn" : "");
    el.editSpanPill.textContent = `${d.toFixed(1)} m desde ${prev.ID_Poste}`;
  } else {
    el.editSpanPill.className = "drawer-subpill";
    el.editSpanPill.textContent = `Inicio (${editDraft.Ramal || DEFAULT_RAMAL})`;
  }

  el.editCodigoEdet.value = editDraft.Codigo_EDET || "";
  el.editRefEsquina.value = editDraft.Referencia_Esquina || "";
  el.editPoleId.value = editDraft.ID_Poste || "";
  el.editRamal.value = editDraft.Ramal || DEFAULT_RAMAL;
  el.editObs.value = editDraft.Observaciones || "";
  el.editAdvDetails.open = false;

  refreshEditDrawerChips();
  renderAll();
  map.panTo([p.Latitud, p.Longitud]);
}

function refreshEditPatAndCodeLabel() {
  const isPem = editDraft.Tipo_AP === "PE_M" || editDraft.Funcion_Apoyo === "SETA / Tablero AP";
  el.editCodigoLabel.textContent = isPem ? "N° SET Existente" : "Chapa EDET (opc.)";
  el.editCodigoEdet.placeholder = isPem ? "Ej.: SET N° 9412" : "Ej.: EDET-1401";
  el.btnEditPat.classList.toggle("selected", Boolean(editDraft.Puesta_Tierra));
  el.btnEditPat.textContent = editDraft.Puesta_Tierra ? "⚡ PAT: Sí" : "⚡ PAT: No";
}

function refreshEditDrawerChips() {
  if (!editDraft) return;

  el.chipsEditTipoAp.innerHTML = "";
  for (const pr of AP_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (editDraft.Tipo_AP === pr.id ? " selected" : "");
    btn.textContent = pr.chipLabel;
    btn.addEventListener("click", () => {
      editDraft.Tipo_AP = pr.id;
      editDraft.Tipo_Estructura = pr.estructura;
      editDraft.Funcion_Apoyo = pr.funcion;
      editDraft.Puesta_Tierra = pr.pat;
      if (!pr.usesActiveLum) editDraft.Luminaria = pr.fixedLum;
      else if (editDraft.Luminaria === "Tablero AP / Fotocontrol") editDraft.Luminaria = state.activeLum;

      if (!pr.usesActiveBrazo) {
        const fb = parseBrazo(pr.fixedBrazo);
        editDraft.brazoMode = fb.mode;
        editDraft.brazoLen = fb.len;
      } else if (editDraft.brazoMode === "Sin brazo") {
        editDraft.brazoMode = state.activeBrazoMode === "Sin brazo" ? "Simple" : state.activeBrazoMode;
        editDraft.brazoLen = state.activeBrazoLen;
      }
      editDraft.Brazo = formatBrazo(editDraft.brazoMode, editDraft.brazoLen);
      if (!pr.usesActiveAltura && pr.id === "PE_M") {
        editDraft.Altura_m = "";
      } else if (pr.usesActiveAltura && !editDraft.Altura_m) {
        editDraft.Altura_m = normalizeAltura(state.activeAltura || "9");
      }
      refreshEditDrawerChips();
    });
    el.chipsEditTipoAp.appendChild(btn);
  }

  buildChips(el.chipsEditBrazoMode, BRAZO_MODES, () => editDraft.brazoMode, (v) => {
    editDraft.brazoMode = v;
    editDraft.Brazo = formatBrazo(editDraft.brazoMode, editDraft.brazoLen);
    el.editBrazoLenWrap.style.display = v === "Sin brazo" ? "none" : "block";
    if (v === "Doble" && editDraft.Luminaria === "Sin luminaria") {
      editDraft.Luminaria = state.activeLum !== "Sin luminaria" ? state.activeLum : "LED 200W";
      refreshEditDrawerChips();
    }
  });

  el.editBrazoLenWrap.style.display = editDraft.brazoMode === "Sin brazo" ? "none" : "block";
  buildChips(el.chipsEditBrazoLen, BRAZO_LENGTHS, () => normalizeBrazoLen(editDraft.brazoLen), (v) => {
    editDraft.brazoLen = v;
    editDraft.Brazo = formatBrazo(editDraft.brazoMode, editDraft.brazoLen);
    el.editBrazoLenCustom.value = "";
  });
  el.editBrazoLenCustom.value = BRAZO_LENGTHS.includes(normalizeBrazoLen(editDraft.brazoLen)) ? "" : editDraft.brazoLen;

  buildChips(el.chipsEditLum, QUICK_LUM_OPTIONS, () => editDraft.Luminaria, (v) => {
    editDraft.Luminaria = v;
    refreshEditDrawerChips();
  });

  buildChips(el.chipsEditAltura, [...ALTURA_OPTIONS, "—"], () => normalizeAltura(editDraft.Altura_m) || "—", (v) => {
    editDraft.Altura_m = v === "—" ? "" : v;
    el.editAlturaCustom.value = "";
  });
  el.editAlturaCustom.value =
    !editDraft.Altura_m || ALTURA_OPTIONS.includes(normalizeAltura(editDraft.Altura_m))
      ? ""
      : editDraft.Altura_m;

  buildChips(el.chipsEditEstructura, STRUCTURE_TYPES, () => editDraft.Tipo_Estructura, (v) => {
    editDraft.Tipo_Estructura = v;
  });

  buildChips(el.chipsEditFuncion, POLE_FUNCTIONS, () => editDraft.Funcion_Apoyo, (v) => {
    editDraft.Funcion_Apoyo = v;
    refreshEditPatAndCodeLabel();
  });

  buildChips(el.chipsEditLumFull, LUMINAIRE_TYPES, () => editDraft.Luminaria, (v) => {
    editDraft.Luminaria = v;
    refreshEditDrawerChips();
  });

  refreshEditPatAndCodeLabel();
}

el.editBrazoLenCustom.addEventListener("input", () => {
  if (!editDraft) return;
  const val = el.editBrazoLenCustom.value.trim();
  if (!val) return;
  editDraft.brazoLen = normalizeBrazoLen(val);
  editDraft.Brazo = formatBrazo(editDraft.brazoMode, editDraft.brazoLen);
  buildChips(el.chipsEditBrazoLen, BRAZO_LENGTHS, () => normalizeBrazoLen(editDraft.brazoLen), (v) => {
    editDraft.brazoLen = v;
    editDraft.Brazo = formatBrazo(editDraft.brazoMode, editDraft.brazoLen);
    el.editBrazoLenCustom.value = "";
  });
});

el.editAlturaCustom.addEventListener("input", () => {
  if (!editDraft) return;
  const val = normalizeAltura(el.editAlturaCustom.value);
  editDraft.Altura_m = val;
  buildChips(el.chipsEditAltura, [...ALTURA_OPTIONS, "—"], () => normalizeAltura(editDraft.Altura_m) || "—", (v) => {
    editDraft.Altura_m = v === "—" ? "" : v;
    el.editAlturaCustom.value = "";
  });
});

el.btnEditPat.addEventListener("click", () => {
  if (!editDraft) return;
  editDraft.Puesta_Tierra = !editDraft.Puesta_Tierra;
  refreshEditPatAndCodeLabel();
});

document.querySelectorAll("#chipsEditQuickRef .chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    const refVal = btn.getAttribute("data-ref");
    if (!refVal) return;
    const cur = el.editRefEsquina.value.trim();
    el.editRefEsquina.value = cur ? cur + " · " + refVal : refVal;
  });
});

el.btnEditRelocate.addEventListener("click", () => {
  if (editingIndex === null) return;
  const idx = editingIndex;
  enterRelocateMode(idx);
});

el.btnEditInsertAfter.addEventListener("click", () => {
  if (editingIndex === null) return;
  const idx = editingIndex;
  enterInsertAfterMode(idx);
});

function applyEditEquipmentTo(scope) {
  if (editingIndex === null || !editDraft) return;
  const current = state.poles[editingIndex];
  const source = {
    Luminaria: editDraft.Luminaria,
    Brazo: formatBrazo(editDraft.brazoMode, editDraft.brazoLen),
    Altura_m: normalizeAltura(editDraft.Altura_m),
  };
  const ramalName = el.editRamal.value.trim() || current.Ramal || DEFAULT_RAMAL;
  const res = applyBulkEquipment(state.poles, source, scope, ramalName);
  const where = scope === "ramal" ? `el ramal "${ramalName}"` : "todos los puntos";
  if (res.count === 0) {
    showToast("No hay puntos para modificar en ese alcance");
    return;
  }
  const msg = `¿Copiar luminaria (${source.Luminaria}), brazo (${source.Brazo}) y altura (${source.Altura_m || "—"}) a ${where}? Se modifican ${res.count} puntos.`;
  if (!confirm(msg)) return;
  res.poles.forEach((p, i) => {
    state.poles[i] = p;
  });
  saveState();
  closeDrawers(true);
  renderAll();
  showToast(`✓ ${res.count} puntos actualizados`, "success");
}

el.btnEditApplyRamal.addEventListener("click", () => applyEditEquipmentTo("ramal"));
el.btnEditApplyAll.addEventListener("click", () => applyEditEquipmentTo("todos"));

el.btnEditSave.addEventListener("click", () => {
  if (editingIndex === null || !editDraft) return;
  const { id: finalId, renamed } = ensureUniquePoleId(el.editPoleId.value, editingIndex);
  const ramalVal = el.editRamal.value.trim() || DEFAULT_RAMAL;

  state.poles[editingIndex] = {
    ...state.poles[editingIndex],
    ID_Poste: finalId,
    Ramal: ramalVal,
    Tipo_AP: editDraft.Tipo_AP,
    Tipo_Estructura: editDraft.Tipo_Estructura,
    Funcion_Apoyo: editDraft.Funcion_Apoyo,
    Brazo: formatBrazo(editDraft.brazoMode, editDraft.brazoLen),
    Luminaria: editDraft.Luminaria,
    Altura_m: normalizeAltura(editDraft.Altura_m),
    Codigo_EDET: el.editCodigoEdet.value.trim(),
    Puesta_Tierra: Boolean(editDraft.Puesta_Tierra),
    Referencia_Esquina: el.editRefEsquina.value.trim(),
    Observaciones: el.editObs.value.trim(),
  };

  normalizeOrder();
  saveState();
  closeDrawers(true);
  renderAll();
  showToast(renamed ? `Guardado como ${finalId}` : `✓ ${finalId} actualizado`, "success");
});

el.btnEditDelete.addEventListener("click", () => {
  if (editingIndex === null) return;
  const p = state.poles[editingIndex];
  if (!confirm(`¿Borrar el punto ${p.ID_Poste}?`)) return;
  state.poles.splice(editingIndex, 1);
  normalizeOrder();
  saveState();
  closeDrawers(true);
  renderAll();
  showToast(`Punto ${p.ID_Poste} borrado`);
});
