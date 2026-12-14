"use strict";

// =========================================================================
// ESTADO + MIGRACIÓN SEGURA DESDE LOCALSTORAGE
// =========================================================================
let state = loadState();
let editingIndex = null;
let editDraft = null;
let relocatingIndex = null;
let insertingAfterIndex = null;
let activeDrawer = null;
let liveWatchId = null;
let lastLivePos = null;
let followUserGps = false;
let liveCenteredOnce = false;
let wakeLockSentinel = null;
let captureWatchId = null;
let captureTimerId = null;
let captureIntervalId = null;
let activeLayerMode = "sat";
let streetLabelsVisible = true;
let crosshairEnabled = true;
let crosshairX = Math.round(window.innerWidth / 2);
let crosshairY = Math.round(window.innerHeight * 0.45);

function defaultState() {
  return {
    obra: "Relevamiento AP",
    departamento: "",
    comuna: "",
    operador: "",
    tipoObra: WORK_TYPE_LIGHTING,
    tipoObraElegido: true,
    maxSpanM: 35,
    activeRamal: DEFAULT_RAMAL,
    activeTipoAp: "C1_T200",
    activeLum: "LED 200W",
    activeBrazoMode: "Simple",
    activeBrazoLen: "2.5 m",
    activeAltura: "9",
    poles: [],
  };
}

function normalizeWorkType(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("media tens") || s.includes("13,2") || s.includes("13.2") || s.includes("33 kv") || s.includes("33kv")) {
    return WORK_TYPE_MT;
  }
  if (s.includes("fibra") || s.includes("telecom") || s.includes("fo")) return WORK_TYPE_FIBER;
  if (s.includes("indep") || s.includes("camar") || s.includes("cámar") || s.includes("cartel") || s.includes("sem")) {
    return WORK_TYPE_INDEPENDENT;
  }
  return WORK_TYPE_LIGHTING;
}

function normalizeFunction(raw) {
  const s = String(raw || "").trim();
  return POLE_FUNCTIONS.includes(s) ? s : DEFAULT_FUNCTION;
}

function normalizeLuminaire(raw) {
  const s = String(raw || "").trim();
  if (s === "Caja Emplame FO") return "Caja Empalme FO";
  return LUMINAIRE_TYPES.includes(s) ? s : "LED 200W";
}

function inferTipoAp(p) {
  const raw = String(p.Tipo_AP || "").trim().toUpperCase();
  if (AP_PRESETS.some((pr) => pr.id === raw)) return raw;
  const func = normalizeFunction(p.Funcion_Apoyo);
  const est = String(p.Tipo_Estructura || "").trim();
  const lum = normalizeLuminaire(p.Luminaria);
  if (func === "SETA / Tablero AP" || lum === "Tablero AP / Fotocontrol") return "PE_M";
  if (est === "Poste Madera") return "MADERA";
  if (est === "Existente/Retención") return "EXIST_BZ";
  if (func === "Retención doble" || func === "Terminal" || func === "Desvío / Ángulo") return "C2_T500";
  return "C1_T200";
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const tipo = normalizeWorkType(parsed.tipoObra);
    const defSpan = tipo === WORK_TYPE_MT ? 60 : tipo === WORK_TYPE_FIBER ? 50 : 35;
    const rawPoles = Array.isArray(parsed.poles) ? parsed.poles : [];
    const poles = rawPoles.map((p, idx) => {
      const normFunc = normalizeFunction(p.Funcion_Apoyo);
      const normLum = normalizeLuminaire(p.Luminaria);
      const normEst = STRUCTURE_TYPES.includes(p.Tipo_Estructura) ? p.Tipo_Estructura : "Columna Metálica";
      const tipoAp = inferTipoAp({ ...p, Funcion_Apoyo: normFunc, Luminaria: normLum, Tipo_Estructura: normEst });
      const parsedBrazo = p.Brazo
        ? parseBrazo(p.Brazo)
        : tipoAp === "EXIST_BZ"
        ? { mode: "Simple", len: "1.2 m" }
        : tipoAp === "MADERA" || tipoAp === "PE_M"
        ? { mode: "Sin brazo", len: "2.5 m" }
        : { mode: "Simple", len: "2.5 m" };
      const rawAlt = p.Altura_m !== undefined ? p.Altura_m : tipoAp === "PE_M" || tipoAp === "EXIST_BZ" ? "" : "9";
      return {
        ...p,
        Orden: Number(p.Orden) || idx + 1,
        ID_Poste: String(p.ID_Poste || `P${idx + 1}`).trim(),
        Ramal: String(p.Ramal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL,
        Conectar_Desde: String(p.Conectar_Desde || "").trim(),
        Tipo_AP: tipoAp,
        Tipo_Estructura: normEst,
        Funcion_Apoyo: normFunc,
        Brazo: formatBrazo(parsedBrazo.mode, parsedBrazo.len),
        Luminaria: normLum,
        Altura_m: normalizeAltura(rawAlt),
        Codigo_EDET: String(p.Codigo_EDET || "").trim(),
        Puesta_Tierra: Boolean(p.Puesta_Tierra),
        Referencia_Esquina: String(p.Referencia_Esquina || "").trim(),
        Observaciones: String(p.Observaciones || "").trim(),
        Metodo_Captura: String(p.Metodo_Captura || "Campo").trim(),
        Precision_GPS_m: Number.isFinite(Number(p.Precision_GPS_m)) && Number(p.Precision_GPS_m) > 0 ? Number(p.Precision_GPS_m) : null,
      };
    });

    const legacyBrazo = parseBrazo(parsed.activeBrazo || "Simple 2.5 m");
    const activeBrazoMode = BRAZO_MODES.includes(parsed.activeBrazoMode) ? parsed.activeBrazoMode : legacyBrazo.mode;
    const activeBrazoLen = parsed.activeBrazoLen ? normalizeBrazoLen(parsed.activeBrazoLen) : legacyBrazo.len;
    const activeAltura = normalizeAltura(parsed.activeAltura || "9") || "9";

    return {
      obra: typeof parsed.obra === "string" && parsed.obra.trim() ? parsed.obra : "Relevamiento AP",
      departamento: typeof parsed.departamento === "string" ? parsed.departamento : "",
      comuna: typeof parsed.comuna === "string" ? parsed.comuna : "",
      operador: typeof parsed.operador === "string" ? parsed.operador : "",
      tipoObra: tipo,
      tipoObraElegido: true,
      maxSpanM: Number(parsed.maxSpanM) > 0 ? Number(parsed.maxSpanM) : defSpan,
      activeRamal: typeof parsed.activeRamal === "string" && parsed.activeRamal.trim() ? parsed.activeRamal.trim() : DEFAULT_RAMAL,
      activeTipoAp: AP_PRESETS.some((pr) => pr.id === parsed.activeTipoAp) ? parsed.activeTipoAp : "C1_T200",
      activeLum: QUICK_LUM_OPTIONS.includes(parsed.activeLum) ? parsed.activeLum : "LED 200W",
      activeBrazoMode,
      activeBrazoLen,
      activeAltura,
      poles,
    };
  } catch (err) {
    console.warn("Error leyendo localStorage:", err);
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    showToast("No se pudo guardar en memoria local", "warn");
  }
}

function isIndependentMode() {
  return state.tipoObra === WORK_TYPE_INDEPENDENT;
}

function getPreset(tipoApId) {
  return AP_PRESETS.find((pr) => pr.id === tipoApId) || AP_PRESETS[0];
}
