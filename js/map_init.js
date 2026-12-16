"use strict";

// =========================================================================
// INICIALIZACIÓN DEL MAPA LEAFLET
// =========================================================================
const map = L.map("map", {
  center: DEFAULT_CENTER,
  zoom: 17,
  maxZoom: 21,
  zoomControl: false,
});

const esriSat = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { maxNativeZoom: 19, maxZoom: 21, attribution: "Esri, Maxar" }
).addTo(map);

const esriLabels = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
  { maxNativeZoom: 19, maxZoom: 21, opacity: 0.85, attribution: "Esri" }
).addTo(map);

const osmLayer = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  { maxNativeZoom: 19, maxZoom: 21, attribution: "Tiles © Esri" }
);

const spansLayerGroup = L.layerGroup().addTo(map);
const labelsLayerGroup = L.layerGroup().addTo(map);
const polesLayerGroup = L.layerGroup().addTo(map);
const crosshairLayerGroup = L.layerGroup().addTo(map);
const liveGpsLayerGroup = L.layerGroup().addTo(map);

// =========================================================================
// REFERENCIAS DOM
// =========================================================================
const el = {
  topHud: document.getElementById("topHud"),
  bottomDock: document.getElementById("bottomDock"),
  dockNormalWrap: document.getElementById("dockNormalWrap"),
  dockModeBar: document.getElementById("dockModeBar"),
  dockModeText: document.getElementById("dockModeText"),
  btnConfirmSpecialMode: document.getElementById("btnConfirmSpecialMode"),
  btnGpsSpecialMode: document.getElementById("btnGpsSpecialMode"),
  btnCancelSpecialMode: document.getElementById("btnCancelSpecialMode"),
  hudProjectTitle: document.getElementById("hudProjectTitle"),
  hudProjectSub: document.getElementById("hudProjectSub"),
  btnHudOpenExport: document.getElementById("btnHudOpenExport"),
  btnLayerSat: document.getElementById("btnLayerSat"),
  btnLayerOsm: document.getElementById("btnLayerOsm"),
  rangefinderPill: document.getElementById("rangefinderPill"),
  rangefinderText: document.getElementById("rangefinderText"),
  rangefinderAcc: document.getElementById("rangefinderAcc"),
  btnLocateLive: document.getElementById("btnLocateLive"),
  btnFitTrace: document.getElementById("btnFitTrace"),
  btnStreetLabels: document.getElementById("btnStreetLabels"),
  btnToggleCrosshair: document.getElementById("btnToggleCrosshair"),
  crosshairOverlay: document.getElementById("crosshairOverlay"),
  crosshairDistPill: document.getElementById("crosshairDistPill"),
  quickTypeStrip: document.getElementById("quickTypeStrip"),
  btnCaptureGps: document.getElementById("btnCaptureGps"),
  btnDropCenter: document.getElementById("btnDropCenter"),
  dropCenterLabel: document.getElementById("dropCenterLabel"),
  btnUndoLast: document.getElementById("btnUndoLast"),
  btnOpenList: document.getElementById("btnOpenList"),
  btnCutLine: document.getElementById("btnCutLine"),
  btnOpenExport: document.getElementById("btnOpenExport"),
  drawerBackdrop: document.getElementById("drawerBackdrop"),
  drawerDefaults: document.getElementById("drawerDefaults"),
  drawerEdit: document.getElementById("drawerEdit"),
  drawerList: document.getElementById("drawerList"),
  drawerExport: document.getElementById("drawerExport"),
  chipsDefaultLum: document.getElementById("chipsDefaultLum"),
  chipsDefaultBrazoMode: document.getElementById("chipsDefaultBrazoMode"),
  defaultBrazoLenWrap: document.getElementById("defaultBrazoLenWrap"),
  chipsDefaultBrazoLen: document.getElementById("chipsDefaultBrazoLen"),
  inputDefaultBrazoLenCustom: document.getElementById("inputDefaultBrazoLenCustom"),
  chipsDefaultAltura: document.getElementById("chipsDefaultAltura"),
  inputDefaultAlturaCustom: document.getElementById("inputDefaultAlturaCustom"),
  inputActiveRamal: document.getElementById("inputActiveRamal"),
  btnNewTramo: document.getElementById("btnNewTramo"),
  ramalOptions: document.getElementById("ramalOptions"),
  editTitle: document.getElementById("editTitle"),
  editSpanPill: document.getElementById("editSpanPill"),
  chipsEditTipoAp: document.getElementById("chipsEditTipoAp"),
  chipsEditBrazoMode: document.getElementById("chipsEditBrazoMode"),
  editBrazoLenWrap: document.getElementById("editBrazoLenWrap"),
  chipsEditBrazoLen: document.getElementById("chipsEditBrazoLen"),
  editBrazoLenCustom: document.getElementById("editBrazoLenCustom"),
  chipsEditLum: document.getElementById("chipsEditLum"),
  chipsEditAltura: document.getElementById("chipsEditAltura"),
  editAlturaCustom: document.getElementById("editAlturaCustom"),
  editCodigoLabel: document.getElementById("editCodigoLabel"),
  editCodigoEdet: document.getElementById("editCodigoEdet"),
  btnEditPat: document.getElementById("btnEditPat"),
  editRefEsquina: document.getElementById("editRefEsquina"),
  editAdvDetails: document.getElementById("editAdvDetails"),
  editPoleId: document.getElementById("editPoleId"),
  editRamal: document.getElementById("editRamal"),
  chipsEditEstructura: document.getElementById("chipsEditEstructura"),
  chipsEditFuncion: document.getElementById("chipsEditFuncion"),
  chipsEditLumFull: document.getElementById("chipsEditLumFull"),
  editObs: document.getElementById("editObs"),
  btnEditInsertAfter: document.getElementById("btnEditInsertAfter"),
  btnEditApplyRamal: document.getElementById("btnEditApplyRamal"),
  btnEditApplyAll: document.getElementById("btnEditApplyAll"),
  btnEditRelocate: document.getElementById("btnEditRelocate"),
  btnEditSave: document.getElementById("btnEditSave"),
  btnEditDelete: document.getElementById("btnEditDelete"),
  statCount: document.getElementById("statCount"),
  statDist: document.getElementById("statDist"),
  statAlerts: document.getElementById("statAlerts"),
  typeCountBar: document.getElementById("typeCountBar"),
  ramalSummaryBar: document.getElementById("ramalSummaryBar"),
  polesListContainer: document.getElementById("polesListContainer"),
  btnExportShareKml: document.getElementById("btnExportShareKml"),
  btnDownloadKmlDirect: document.getElementById("btnDownloadKmlDirect"),
  inputObraName: document.getElementById("inputObraName"),
  inputDepartamento: document.getElementById("inputDepartamento"),
  inputComuna: document.getElementById("inputComuna"),
  inputOperador: document.getElementById("inputOperador"),
  inputMaxSpan: document.getElementById("inputMaxSpan"),
  maxSpanFieldWrap: document.getElementById("maxSpanFieldWrap"),
  chipsWorkType: document.getElementById("chipsWorkType"),
  btnImportKml: document.getElementById("btnImportKml"),
  hiddenKmlInput: document.getElementById("hiddenKmlInput"),
  btnNewProject: document.getElementById("btnNewProject"),
  gpsModal: document.getElementById("gpsModal"),
  gpsModalStatus: document.getElementById("gpsModalStatus"),
  gpsModalStats: document.getElementById("gpsModalStats"),
  gpsProgressFill: document.getElementById("gpsProgressFill"),
  btnCancelGps: document.getElementById("btnCancelGps"),
  toast: document.getElementById("toast"),
};

// =========================================================================
// TOAST Y DRAWERS CONTEXTUALES DESCARTABLES
// =========================================================================
let toastTimer = null;
function showToast(msg, variant = "") {
  el.toast.textContent = msg;
  el.toast.className = "toast show " + variant;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.remove("show");
  }, 3000);
}

function updateCrosshairVisibility() {
  const isSpecial = relocatingIndex !== null || insertingAfterIndex !== null;
  const hide = activeDrawer !== null || el.gpsModal.classList.contains("visible") || (!crosshairEnabled && !isSpecial);
  el.crosshairOverlay.classList.toggle("hidden", hide);
  if (hide) {
    crosshairLayerGroup.clearLayers();
  } else {
    updateCrosshairGeometry();
    updateCrosshairMeasure();
  }
}

function openDrawer(drawerId) {
  closeDrawers(false);
  activeDrawer = drawerId;
  el.drawerBackdrop.classList.add("visible");
  const target = document.getElementById(drawerId);
  if (target) target.classList.add("visible");
  updateCrosshairVisibility();
}

function closeDrawers(refreshCrosshair = true) {
  activeDrawer = null;
  el.drawerBackdrop.classList.remove("visible");
  document.querySelectorAll(".drawer.visible").forEach((d) => d.classList.remove("visible"));
  if (editingIndex !== null) {
    editingIndex = null;
    editDraft = null;
    renderAll();
  }
  if (refreshCrosshair) {
    updateCrosshairVisibility();
  }
}

el.drawerBackdrop.addEventListener("click", () => closeDrawers(true));
document.querySelectorAll("[data-close-drawer]").forEach((btn) => {
  btn.addEventListener("click", () => closeDrawers(true));
});
