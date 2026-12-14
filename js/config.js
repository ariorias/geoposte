"use strict";

// =========================================================================
// CONSTANTES SINCRONIZADAS CON GEOPOSTE PRO + CATÁLOGO AP TUCUMÁN
// =========================================================================
const STORAGE_KEY = "geoposte_campo_state_v1";
const WORK_TYPE_LIGHTING = "Alumbrado Público / Baja Tensión";
const WORK_TYPE_MT = "Media Tensión (13,2 / 33 kV)";
const WORK_TYPE_FIBER = "Fibra Óptica / Telecomunicaciones";
const WORK_TYPE_INDEPENDENT = "Puntos Independientes (Cámaras / Cartelería / Semáforos)";
const WORK_TYPE_DEFS = [
  { id: WORK_TYPE_LIGHTING, short: "Alumbrado / BT (35 m)", defaultSpan: 35 },
  { id: WORK_TYPE_MT, short: "Media Tensión (60 m)", defaultSpan: 60 },
  { id: WORK_TYPE_FIBER, short: "Fibra Óptica (50 m)", defaultSpan: 50 },
  { id: WORK_TYPE_INDEPENDENT, short: "Puntos Independientes", defaultSpan: 0 },
];

const STRUCTURE_TYPES = [
  "Columna Metálica",
  "Poste Madera",
  "Existente/Retención",
  "Hormigón 9m",
  "Hormigón 7.5m",
  "Hormigón 10.5m",
  "Hormigón 12m",
  "Columna Cámara/Especial",
];

const POLE_FUNCTIONS = [
  "Suspensión",
  "Retención doble",
  "Terminal",
  "Desvío / Ángulo",
  "Derivación (T)",
  "SETA / Tablero AP",
];

const LUMINAIRE_TYPES = [
  "LED 200W",
  "LED 150W",
  "Gota 100W",
  "LED 100W",
  "Doble brazo",
  "Sin luminaria",
  "Tablero AP / Fotocontrol",
  "Cámara / Domo",
  "Caja Empalme FO",
];

const QUICK_LUM_OPTIONS = ["LED 200W", "LED 150W", "Gota 100W", "Sin luminaria"];
const BRAZO_MODES = ["Simple", "Doble", "Sin brazo"];
const BRAZO_LENGTHS = ["0.50 m", "1 m", "1.2 m", "2 m", "2.5 m", "3 m"];
const ALTURA_OPTIONS = ["7", "7.5", "9", "10", "12"];

function normalizeAltura(raw) {
  const s = String(raw ?? "").trim().replace(",", ".");
  if (!s || s === "—") return "";
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return s;
  return Number.isInteger(n) ? String(n) : String(n);
}

function normalizeBrazoLen(raw) {
  let s = String(raw || "").trim();
  if (!s) return "2.5 m";
  s = s.replace(/(\d)(m|mt|mts)$/i, "$1 m").replace(/\s*(mt|mts)$/i, " m");
  return s;
}

function parseBrazo(raw) {
  const s = String(raw || "").trim();
  const low = s.toLowerCase();
  if (!s || low.includes("sin")) {
    return { mode: "Sin brazo", len: "2.5 m" };
  }
  const mode = low.includes("doble") ? "Doble" : "Simple";
  const m = s.match(/(\d+(?:[.,]\d+)?)/);
  if (m) {
    const numStr = m[1].replace(",", ".");
    return { mode, len: `${numStr} m` };
  }
  return { mode, len: "2.5 m" };
}

function formatBrazo(mode, length) {
  if (mode === "Sin brazo") return "Sin brazo";
  const cleanLen = normalizeBrazoLen(length || "2.5 m");
  return `${mode} ${cleanLen}`;
}

const AP_PRESETS = [
  {
    id: "C1_T200",
    chipLabel: "C1 · 200kg",
    dropLabel: "Marcar C1",
    shortLabel: "C1",
    estructura: "Columna Metálica",
    funcion: "Suspensión",
    pat: true,
    usesActiveLum: true,
    usesActiveBrazo: true,
    usesActiveAltura: true,
    fixedLum: null,
    fixedBrazo: null,
  },
  {
    id: "C2_T500",
    chipLabel: "C2 · 500kg",
    dropLabel: "Marcar C2",
    shortLabel: "C2",
    estructura: "Columna Metálica",
    funcion: "Retención doble",
    pat: true,
    usesActiveLum: true,
    usesActiveBrazo: true,
    usesActiveAltura: true,
    fixedLum: null,
    fixedBrazo: null,
  },
  {
    id: "MADERA",
    chipLabel: "Madera",
    dropLabel: "Marcar Madera",
    shortLabel: "Madera",
    estructura: "Poste Madera",
    funcion: "Suspensión",
    pat: false,
    usesActiveLum: false,
    usesActiveBrazo: false,
    usesActiveAltura: true,
    fixedLum: "Sin luminaria",
    fixedBrazo: "Sin brazo",
  },
  {
    id: "EXIST_BZ",
    chipLabel: "Exist. / Bz",
    dropLabel: "Marcar Exist.",
    shortLabel: "Exist.",
    estructura: "Existente/Retención",
    funcion: "Suspensión",
    pat: false,
    usesActiveLum: true,
    usesActiveBrazo: false,
    usesActiveAltura: false,
    fixedLum: null,
    fixedBrazo: "Simple 1.2 m",
  },
  {
    id: "PE_M",
    chipLabel: "⚡ PE M",
    dropLabel: "Marcar PE M",
    shortLabel: "PE M",
    estructura: "Existente/Retención",
    funcion: "SETA / Tablero AP",
    pat: true,
    usesActiveLum: false,
    usesActiveBrazo: false,
    usesActiveAltura: false,
    fixedLum: "Tablero AP / Fotocontrol",
    fixedBrazo: "Sin brazo",
  },
];

const DEFAULT_FUNCTION = "Suspensión";
const DEFAULT_RAMAL = "Principal";
const ACCESSORY_ITEMS = new Set(["Cámara / Domo", "Caja Empalme FO", "Tablero AP / Fotocontrol"]);
const DEFAULT_CENTER = [-26.8205, -65.2034]; // San Miguel de Tucumán
const GPS_DURATION_MS = 4000;
const GPS_MAX_ACCURACY_M = 15.0;
const GPS_HARD_REJECT_M = 30.0;
