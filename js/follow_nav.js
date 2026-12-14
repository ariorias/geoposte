"use strict";

// =========================================================================
// MODO SÍGUEME (TIPO GOOGLE MAPS) + DISTANCIÓMETRO EN VIVO + WAKE LOCK
// =========================================================================
async function requestWakeLock() {
  if (!("wakeLock" in navigator) || wakeLockSentinel) return;
  try {
    wakeLockSentinel = await navigator.wakeLock.request("screen");
    wakeLockSentinel.addEventListener("release", () => {
      wakeLockSentinel = null;
    });
  } catch (_) {}
}

async function releaseWakeLock() {
  if (!wakeLockSentinel) return;
  try {
    await wakeLockSentinel.release();
  } catch (_) {}
  wakeLockSentinel = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && liveWatchId !== null) {
    requestWakeLock();
  }
});

function refreshLocateFabStyle() {
  el.btnLocateLive.classList.remove("active", "gps-passive");
  if (liveWatchId !== null) {
    if (followUserGps) {
      el.btnLocateLive.classList.add("active");
      el.btnLocateLive.title = "Modo Sígueme activo (tocar para apagar)";
    } else {
      el.btnLocateLive.classList.add("gps-passive");
      el.btnLocateLive.title = "Centrar y seguir mi ubicación";
    }
  } else {
    el.btnLocateLive.title = "Activar Modo Sígueme (GPS en vivo)";
  }
}

function updateLiveRangefinder() {
  liveGpsLayerGroup.clearLayers();
  if (!lastLivePos) {
    el.rangefinderPill.classList.remove("visible", "ok", "warn", "close-warn");
    return;
  }
  const { lat, lon, acc } = lastLivePos;

  el.rangefinderPill.classList.add("visible");
  el.rangefinderPill.classList.remove("ok", "warn", "close-warn");

  // Si la señal es por torre/IP (> 100 m), no dibujar círculo gigante ni tirar alertas rojas falsas
  if (acc > 100) {
    el.rangefinderText.textContent = "📡 GPS débil";
    el.rangefinderAcc.textContent = `±${Math.round(acc)} m`;
    return;
  }

  L.circle([lat, lon], {
    radius: Math.min(acc, 60),
    color: "#38BDF8",
    fillColor: "#38BDF8",
    fillOpacity: 0.14,
    weight: 1.5,
    interactive: false,
  }).addTo(liveGpsLayerGroup);

  L.circleMarker([lat, lon], {
    radius: 7,
    color: "#FFFFFF",
    fillColor: "#0EA5E9",
    fillOpacity: 1,
    weight: 2.5,
    interactive: false,
  }).addTo(liveGpsLayerGroup);

  el.rangefinderAcc.textContent = `±${acc.toFixed(1)} m`;

  if (state.poles.length > 0) {
    const ramal = (state.activeRamal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
    const last = getPrevPoleInRamal(ramal);
    if (!last) {
      el.rangefinderText.textContent = `Tramo "${ramal}" listo (sin puntos)`;
      return;
    }
    const d = geodesicDistanceM(last.Latitud, last.Longitud, lat, lon);
    const independent = isIndependentMode();
    const maxSpan = Number(state.maxSpanM) || 35;

    if (d < 2.0) {
      el.rangefinderPill.classList.add("close-warn");
      el.rangefinderText.textContent = `⚠ ${d.toFixed(1)} m desde ${last.ID_Poste}`;
    } else if (!independent && d > maxSpan) {
      el.rangefinderPill.classList.add("warn");
      el.rangefinderText.textContent = `⚠ ${d.toFixed(1)} m desde ${last.ID_Poste} (>${maxSpan}m)`;
    } else if (independent) {
      el.rangefinderText.textContent = `🚶 ${d.toFixed(1)} m desde ${last.ID_Poste}`;
    } else {
      el.rangefinderPill.classList.add("ok");
      el.rangefinderText.textContent = `🚶 ${d.toFixed(1)} m desde ${last.ID_Poste}`;
    }
  } else {
    el.rangefinderText.textContent = followUserGps ? "◎ Te estoy siguiendo" : "📡 GPS listo";
  }
}

function stopLiveGps() {
  if (liveWatchId !== null) {
    navigator.geolocation.clearWatch(liveWatchId);
    liveWatchId = null;
  }
  lastLivePos = null;
  followUserGps = false;
  liveCenteredOnce = false;
  releaseWakeLock();
  refreshLocateFabStyle();
  updateLiveRangefinder();
}

function startLiveGps({ autoFollow = true, silentError = false } = {}) {
  if (!("geolocation" in navigator)) {
    if (!silentError) showToast("GPS no disponible en este dispositivo", "warn");
    return;
  }
  if (liveWatchId !== null) {
    followUserGps = autoFollow;
    refreshLocateFabStyle();
    if (autoFollow && lastLivePos) {
      panLatLngToCrosshairKeepZoom(lastLivePos.lat, lastLivePos.lon, 19);
    }
    updateLiveRangefinder();
    return;
  }

  followUserGps = autoFollow;
  liveCenteredOnce = false;
  refreshLocateFabStyle();
  requestWakeLock();

  liveWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      lastLivePos = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        acc: Number(pos.coords.accuracy) || 15,
        ts: Date.now(),
      };
      const canAutoPan =
        followUserGps &&
        activeDrawer === null &&
        relocatingIndex === null &&
        insertingAfterIndex === null &&
        !el.gpsModal.classList.contains("visible");
      if (canAutoPan) {
        const minZ = liveCenteredOnce ? null : 19;
        panLatLngToCrosshairKeepZoom(lastLivePos.lat, lastLivePos.lon, minZ);
        liveCenteredOnce = true;
      }
      updateLiveRangefinder();
    },
    () => {
      stopLiveGps();
      if (!silentError) {
        showToast("Sin permiso o señal GPS (en celular requiere https://)", "warn");
      }
    },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
  );
}

map.on("dragstart", () => {
  if (followUserGps) {
    followUserGps = false;
    refreshLocateFabStyle();
    updateLiveRangefinder();
  }
});

el.btnLocateLive.addEventListener("click", () => {
  if (!("geolocation" in navigator)) {
    showToast("GPS no disponible en este dispositivo", "warn");
    return;
  }
  if (liveWatchId === null) {
    startLiveGps({ autoFollow: true, silentError: false });
    showToast("◎ Modo Sígueme activado", "success");
  } else if (!followUserGps) {
    followUserGps = true;
    refreshLocateFabStyle();
    if (lastLivePos) {
      panLatLngToCrosshairKeepZoom(lastLivePos.lat, lastLivePos.lon, 19);
    }
    updateLiveRangefinder();
    showToast("◎ Siguiendo tu ubicación", "success");
  } else {
    stopLiveGps();
    showToast("GPS en vivo desactivado");
  }
});

// =========================================================================
// CAPAS BASE Y BOTONES DE NAVEGACIÓN
// =========================================================================
function setBaseLayer(mode) {
  activeLayerMode = mode;
  el.btnLayerSat.classList.toggle("active", mode === "sat");
  el.btnLayerOsm.classList.toggle("active", mode === "osm");
  if (mode === "sat") {
    if (map.hasLayer(osmLayer)) map.removeLayer(osmLayer);
    if (!map.hasLayer(esriSat)) esriSat.addTo(map);
    if (streetLabelsVisible && !map.hasLayer(esriLabels)) esriLabels.addTo(map);
  } else {
    if (map.hasLayer(esriSat)) map.removeLayer(esriSat);
    if (map.hasLayer(esriLabels)) map.removeLayer(esriLabels);
    if (!map.hasLayer(osmLayer)) osmLayer.addTo(map);
  }
}

el.btnLayerSat.addEventListener("click", () => setBaseLayer("sat"));
el.btnLayerOsm.addEventListener("click", () => setBaseLayer("osm"));

el.btnStreetLabels.addEventListener("click", () => {
  streetLabelsVisible = !streetLabelsVisible;
  el.btnStreetLabels.classList.toggle("active", streetLabelsVisible);
  if (activeLayerMode === "sat") {
    if (streetLabelsVisible) esriLabels.addTo(map);
    else if (map.hasLayer(esriLabels)) map.removeLayer(esriLabels);
  }
});

el.btnToggleCrosshair.addEventListener("click", () => {
  crosshairEnabled = !crosshairEnabled;
  el.btnToggleCrosshair.classList.toggle("active", crosshairEnabled);
  updateCrosshairVisibility();
  showToast(crosshairEnabled ? "Mira activa para marcar" : "Mira oculta (solo ver mapa)");
});

el.btnFitTrace.addEventListener("click", () => {
  if (state.poles.length >= 2) {
    const bounds = L.latLngBounds(state.poles.map((p) => [p.Latitud, p.Longitud]));
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 19 });
  } else if (state.poles.length === 1) {
    map.setView([state.poles[0].Latitud, state.poles[0].Longitud], 19);
  } else if (lastLivePos) {
    map.setView([lastLivePos.lat, lastLivePos.lon], 19);
  } else {
    map.setView(DEFAULT_CENTER, 16);
  }
});

el.btnOpenList.addEventListener("click", () => openDrawer("drawerList"));
el.btnOpenExport.addEventListener("click", () => openDrawer("drawerExport"));
el.btnHudOpenExport.addEventListener("click", () => openDrawer("drawerExport"));
