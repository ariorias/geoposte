"use strict";

// =========================================================================
// GPS DE PRECISIÓN DE 4s (NORMAL, REUBICAR E INSERTAR)
// =========================================================================
function stopGpsCapture() {
  if (captureWatchId !== null) {
    navigator.geolocation.clearWatch(captureWatchId);
    captureWatchId = null;
  }
  clearTimeout(captureTimerId);
  clearInterval(captureIntervalId);
  el.gpsModal.classList.remove("visible");
  updateCrosshairVisibility();
}

el.btnCancelGps.addEventListener("click", () => {
  stopGpsCapture();
  showToast("Captura GPS cancelada");
});

function startGpsCaptureFlow() {
  if (!("geolocation" in navigator)) {
    showToast("Sin soporte GPS en este navegador. Usá la mira del mapa.", "warn");
    return;
  }

  const isSpecial = relocatingIndex !== null || insertingAfterIndex !== null;
  const freshLive = lastLivePos && (Date.now() - lastLivePos.ts <= 5000) && lastLivePos.acc <= 12.0;

  // Si el Modo Sígueme ya tiene señal caliente y precisa, guarda al instante (0 s)
  if (freshLive) {
    const { lat, lon, acc } = lastLivePos;
    const precNum = Number(acc.toFixed(1));
    const methodTxt = `GPS (±${precNum.toFixed(1)} m)`;
    if (isSpecial) {
      applySpecialLocation(lat, lon, relocatingIndex !== null ? "GPS" : methodTxt, precNum);
    } else {
      if (followUserGps) {
        panLatLngToCrosshairKeepZoom(lat, lon, 19);
      }
      addPoleAtLocation(lat, lon, methodTxt, null, precNum);
    }
    return;
  }

  const allSamples = [];
  const goodSamples = [];
  const startedAt = Date.now();

  el.gpsModal.classList.add("visible");
  updateCrosshairVisibility();
  el.gpsProgressFill.style.width = "0%";
  el.gpsModalStatus.textContent = "Mantené el celular firme 4 segundos…";
  el.gpsModalStats.textContent = "Esperando señal satelital…";

  captureIntervalId = setInterval(() => {
    const elapsed = Date.now() - startedAt;
    const pct = Math.min(100, (elapsed / GPS_DURATION_MS) * 100);
    el.gpsProgressFill.style.width = pct.toFixed(0) + "%";
  }, 100);

  captureWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      const acc = Number(accuracy) || 99;
      const sample = { lat: latitude, lon: longitude, acc };
      allSamples.push(sample);
      if (acc <= GPS_MAX_ACCURACY_M) goodSamples.push(sample);
      const bestAcc = Math.min(...allSamples.map((s) => s.acc));
      el.gpsModalStats.textContent = `${goodSamples.length} lecturas ≤15m (${allSamples.length} total) · ±${bestAcc.toFixed(1)} m`;
    },
    (err) => {
      stopGpsCapture();
      const msg =
        err.code === 1
          ? "Permiso de GPS denegado (en celular requiere abrir por https://)."
          : "No se pudo obtener GPS. Marcá con la mira del mapa.";
      showToast(msg, "warn");
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
  );

  captureTimerId = setTimeout(() => {
    stopGpsCapture();
    if (allSamples.length === 0) {
      showToast("Sin señal GPS en 4s. Marcá con la mira del mapa.", "warn");
      return;
    }

    let finalLat, finalLon, finalAcc, lowPrec;
    if (goodSamples.length > 0) {
      let wSum = 0, latSum = 0, lonSum = 0, accSum = 0;
      for (const s of goodSamples) {
        const effAcc = Math.max(s.acc, 1.0);
        const w = 1 / (effAcc * effAcc);
        wSum += w;
        latSum += s.lat * w;
        lonSum += s.lon * w;
        accSum += s.acc * w;
      }
      finalLat = latSum / wSum;
      finalLon = lonSum / wSum;
      finalAcc = accSum / wSum;
      lowPrec = false;
    } else {
      allSamples.sort((a, b) => a.acc - b.acc);
      finalLat = allSamples[0].lat;
      finalLon = allSamples[0].lon;
      finalAcc = allSamples[0].acc;
      if (finalAcc > GPS_HARD_REJECT_M) {
        showToast(`✗ GPS rechazado (±${Math.round(finalAcc)} m > ${GPS_HARD_REJECT_M} m máx.). Usá la mira en el mapa.`, "warn");
        return;
      }
      lowPrec = true;
    }

    const precNum = Number(finalAcc.toFixed(1));
    map.setView([finalLat, finalLon], Math.max(map.getZoom(), 19));
    const methodTxt = lowPrec ? `GPS baja prec. (±${precNum.toFixed(1)} m)` : `GPS (±${precNum.toFixed(1)} m)`;

    if (isSpecial) {
      applySpecialLocation(finalLat, finalLon, relocatingIndex !== null ? "GPS" : methodTxt, precNum);
    } else if (lowPrec) {
      addPoleAtLocation(finalLat, finalLon, methodTxt, null, precNum);
      showToast(`Precisión baja (±${precNum.toFixed(1)} m): podés mover el pin`, "warn");
    } else {
      addPoleAtLocation(finalLat, finalLon, methodTxt, `✓ GPS guardado · ±${precNum.toFixed(1)} m`, precNum);
    }

    // Dejar el GPS en vivo caliente para los puntos siguientes
    if (liveWatchId === null) {
      startLiveGps({ autoFollow: true, silentError: true });
    }
  }, GPS_DURATION_MS);
}

el.btnCaptureGps.addEventListener("click", startGpsCaptureFlow);
el.btnGpsSpecialMode.addEventListener("click", startGpsCaptureFlow);
