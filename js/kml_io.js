"use strict";

      // =========================================================================
      // OBRA, OPCIONES AVANZADAS, IMPORTACIÓN Y EXPORTACIÓN KML
      // =========================================================================
      function applyWorkType(newType) {
        state.tipoObra = normalizeWorkType(newType);
        state.tipoObraElegido = true;
        if (state.tipoObra === WORK_TYPE_MT) state.maxSpanM = 60;
        else if (state.tipoObra === WORK_TYPE_FIBER) state.maxSpanM = 50;
        else if (state.tipoObra === WORK_TYPE_LIGHTING) state.maxSpanM = 35;

        el.inputMaxSpan.value = state.maxSpanM;
        el.maxSpanFieldWrap.style.opacity = isIndependentMode() ? "0.4" : "1";
        el.inputMaxSpan.disabled = isIndependentMode();
        saveState();
        refreshWorkTypeChips();
        renderAll();
      }

      function refreshWorkTypeChips() {
        el.chipsWorkType.innerHTML = "";
        for (const def of WORK_TYPE_DEFS) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "chip" + (state.tipoObra === def.id ? " selected" : "");
          btn.textContent = def.short;
          btn.addEventListener("click", () => applyWorkType(def.id));
          el.chipsWorkType.appendChild(btn);
        }
        el.maxSpanFieldWrap.style.opacity = isIndependentMode() ? "0.4" : "1";
        el.inputMaxSpan.disabled = isIndependentMode();
      }

      el.inputObraName.value = state.obra;
      el.inputDepartamento.value = state.departamento;
      el.inputComuna.value = state.comuna;
      el.inputOperador.value = state.operador;
      el.inputMaxSpan.value = state.maxSpanM;

      el.inputObraName.addEventListener("input", () => {
        state.obra = el.inputObraName.value;
        saveState();
        el.hudProjectTitle.textContent = (state.obra || "").trim() || "Relevamiento AP";
      });

      el.inputDepartamento.addEventListener("input", () => {
        state.departamento = el.inputDepartamento.value;
        saveState();
      });

      el.inputComuna.addEventListener("input", () => {
        state.comuna = el.inputComuna.value;
        saveState();
      });

      el.inputOperador.addEventListener("input", () => {
        state.operador = el.inputOperador.value;
        saveState();
      });

      el.inputMaxSpan.addEventListener("change", () => {
        state.maxSpanM = Math.max(10, Number(el.inputMaxSpan.value) || 35);
        saveState();
        renderAll();
      });

      el.btnNewProject.addEventListener("click", () => {
        if (!confirm("Paso 1/2: ¿Iniciar una Nueva Obra y vaciar los puntos actuales?")) return;
        if (state.poles.length > 0 && !confirm(`Paso 2/2: Confirmá borrar los ${state.poles.length} puntos actuales.`)) {
          return;
        }
        state = defaultState();
        exitSpecialMode();
        el.inputObraName.value = state.obra;
        el.inputDepartamento.value = state.departamento;
        el.inputComuna.value = state.comuna;
        el.inputOperador.value = state.operador;
        el.inputMaxSpan.value = state.maxSpanM;
        saveState();
        refreshWorkTypeChips();
        renderQuickTypeStrip();
        closeDrawers(true);
        renderAll();
        showToast("Nueva obra iniciada", "success");
      });

      el.btnImportKml.addEventListener("click", () => el.hiddenKmlInput.click());
      el.hiddenKmlInput.addEventListener("change", async (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const imported = parseKmlText(text);
          if (imported.poles.length === 0) {
            showToast("El archivo KML no contiene puntos válidos", "warn");
            return;
          }
          state.poles = imported.poles;
          if (imported.obra) {
            state.obra = imported.obra;
            el.inputObraName.value = state.obra;
          }
          if (imported.departamento) {
            state.departamento = imported.departamento;
            el.inputDepartamento.value = state.departamento;
          }
          if (imported.comuna) {
            state.comuna = imported.comuna;
            el.inputComuna.value = state.comuna;
          }
          if (imported.operador) {
            state.operador = imported.operador;
            el.inputOperador.value = state.operador;
          }
          if (imported.tipoObra) {
            applyWorkType(imported.tipoObra);
          }
          normalizeOrder();
          saveState();
          closeDrawers(true);
          renderAll();
          el.btnFitTrace.click();
          showToast(`Importados ${state.poles.length} puntos`, "success");
        } catch (err) {
          showToast("No se pudo leer el archivo KML", "warn");
        } finally {
          el.hiddenKmlInput.value = "";
        }
      });

      function parseKmlText(xmlText) {
        const doc = new DOMParser().parseFromString(xmlText, "application/xml");
        if (doc.getElementsByTagName("parsererror").length > 0) {
          throw new Error("El archivo KML tiene sintaxis XML inválida.");
        }
        const poles = [];
        let obra = "";
        let departamento = "";
        let comuna = "";
        let operador = "";
        let tipoObra = "";

        const docNode = doc.getElementsByTagName("Document")[0];
        if (docNode) {
          for (const child of docNode.children) {
            if (child.localName === "ExtendedData") {
              for (const d of child.getElementsByTagName("*")) {
                if (d.localName === "Data") {
                  const key = d.getAttribute("name");
                  const valNode = d.getElementsByTagName("value")[0];
                  const val = valNode ? valNode.textContent.trim() : "";
                  if (key === "Nombre_Obra" && val) obra = val;
                  if (key === "Departamento" && val) departamento = val;
                  if (key === "Comuna" && val) comuna = val;
                  if (key === "Operador" && val) operador = val;
                  if (key === "Tipo_Obra" && val) tipoObra = val;
                }
              }
            }
          }
        }

        const placemarks = doc.getElementsByTagName("Placemark");
        for (const pm of placemarks) {
          const point = pm.getElementsByTagName("Point")[0];
          if (!point) continue;
          const coordNode = point.getElementsByTagName("coordinates")[0];
          if (!coordNode || !coordNode.textContent) continue;
          const parts = coordNode.textContent.trim().split(/\s+/)[0].split(",");
          const lon = parseFloat(parts[0]);
          const lat = parseFloat(parts[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

          const nameNode = pm.getElementsByTagName("name")[0];
          const rawName = nameNode ? nameNode.textContent.trim() : "";
          if (/^(?:[⚠!]\s*)?\d+(?:[.,]\d+)?\s*m$/i.test(rawName)) continue;

          const ext = {};
          for (const d of pm.getElementsByTagName("Data")) {
            const k = d.getAttribute("name");
            const v = d.getElementsByTagName("value")[0];
            if (k && v) ext[k] = v.textContent.trim();
          }

          const est = STRUCTURE_TYPES.includes(ext.Tipo_Estructura) ? ext.Tipo_Estructura : "Columna Metálica";
          const func = normalizeFunction(ext.Funcion_Apoyo);
          const lum = normalizeLuminaire(ext.Luminaria);
          const tipoAp = inferTipoAp({
            Tipo_AP: ext.Tipo_AP,
            Tipo_Estructura: est,
            Funcion_Apoyo: func,
            Luminaria: lum,
          });

          const parsedBz = ext.Brazo
            ? parseBrazo(ext.Brazo)
            : tipoAp === "EXIST_BZ"
            ? { mode: "Simple", len: "1.2 m" }
            : tipoAp === "MADERA" || tipoAp === "PE_M"
            ? { mode: "Sin brazo", len: "2.5 m" }
            : { mode: "Simple", len: "2.5 m" };

          poles.push({
            Orden: Number(ext.Orden) || poles.length + 1,
            ID_Poste: ext.ID_Poste || rawName || `P${poles.length + 1}`,
            Ramal: (ext.Ramal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL,
            Conectar_Desde: String(ext.Conectar_Desde || "").trim(),
            Latitud: Number(lat.toFixed(6)),
            Longitud: Number(lon.toFixed(6)),
            Tipo_AP: tipoAp,
            Tipo_Estructura: est,
            Funcion_Apoyo: func,
            Brazo: formatBrazo(parsedBz.mode, parsedBz.len),
            Luminaria: lum,
            Altura_m: normalizeAltura(ext.Altura_m || (tipoAp === "PE_M" || tipoAp === "EXIST_BZ" ? "" : "9")),
            Codigo_EDET: ext.Codigo_EDET || "",
            Puesta_Tierra: String(ext.Puesta_Tierra || "").toLowerCase() === "true" || String(ext.Puesta_Tierra || "").toLowerCase() === "si",
            Referencia_Esquina: ext.Referencia_Esquina || "",
            Observaciones: ext.Observaciones || "",
            Metodo_Captura: ext.Metodo_Captura || "Importado KML",
            Precision_GPS_m: Number.isFinite(Number(ext.Precision_GPS_m)) && Number(ext.Precision_GPS_m) > 0 ? Number(ext.Precision_GPS_m) : null,
          });
        }
        poles.sort((a, b) => a.Orden - b.Orden);
        return { poles, obra, departamento, comuna, operador, tipoObra };
      }

      function buildKmlString() {
        normalizeOrder();
        const today = new Date().toISOString().slice(0, 10);
        const obraTitle = (state.obra || "").trim() || "Obra_GeoPoste";
        const departamento = (state.departamento || "").trim();
        const comuna = (state.comuna || "").trim();
        const operador = (state.operador || "").trim();

        const placemarksXml = state.poles
          .map((p) => {
            const ramal = (p.Ramal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
            const tipoAp = inferTipoAp(p);
            const funcion = normalizeFunction(p.Funcion_Apoyo);
            const brazo = String(p.Brazo || "Sin brazo").trim();
            const altura = String(p.Altura_m || "").trim();
            const codEdet = String(p.Codigo_EDET || "").trim();
            const hasPat = Boolean(p.Puesta_Tierra);
            const desc =
              `Orden: ${p.Orden} | Ramal: ${ramal} | Tipo AP: ${tipoAp} | Estructura: ${p.Tipo_Estructura} | Función: ${funcion} | Brazo: ${brazo} | Luminaria: ${p.Luminaria}` +
              (altura ? ` | Altura: ${altura}m` : "") +
              (codEdet ? ` | Código/SET: ${codEdet}` : "") +
              (hasPat ? " | PAT: Sí" : "") +
              (p.Referencia_Esquina ? ` | Ref: ${p.Referencia_Esquina}` : "") +
              (p.Observaciones ? ` | Obs: ${p.Observaciones}` : "") +
              ` | Captura: ${p.Metodo_Captura || "Campo"}`;
            return `      <Placemark>
        <name>${escapeXml(p.ID_Poste)}</name>
        <description>${escapeXml(desc)}</description>
        <styleUrl>#poleStyle</styleUrl>
        <ExtendedData>
          <Data name="Orden"><value>${escapeXml(p.Orden)}</value></Data>
          <Data name="ID_Poste"><value>${escapeXml(p.ID_Poste)}</value></Data>
          <Data name="Ramal"><value>${escapeXml(ramal)}</value></Data>
          <Data name="Conectar_Desde"><value>${escapeXml(String(p.Conectar_Desde || "").trim())}</value></Data>
          <Data name="Tipo_AP"><value>${escapeXml(tipoAp)}</value></Data>
          <Data name="Tipo_Estructura"><value>${escapeXml(p.Tipo_Estructura)}</value></Data>
          <Data name="Funcion_Apoyo"><value>${escapeXml(funcion)}</value></Data>
          <Data name="Brazo"><value>${escapeXml(brazo)}</value></Data>
          <Data name="Luminaria"><value>${escapeXml(p.Luminaria)}</value></Data>
          <Data name="Altura_m"><value>${escapeXml(altura)}</value></Data>
          <Data name="Codigo_EDET"><value>${escapeXml(codEdet)}</value></Data>
          <Data name="Puesta_Tierra"><value>${hasPat ? "true" : "false"}</value></Data>
          <Data name="Referencia_Esquina"><value>${escapeXml(p.Referencia_Esquina || "")}</value></Data>
          <Data name="Observaciones"><value>${escapeXml(p.Observaciones || "")}</value></Data>
          <Data name="Metodo_Captura"><value>${escapeXml(p.Metodo_Captura || "Campo")}</value></Data>
          <Data name="Precision_GPS_m"><value>${p.Precision_GPS_m !== null && p.Precision_GPS_m !== undefined ? escapeXml(p.Precision_GPS_m) : ""}</value></Data>
          <Data name="Operador"><value>${escapeXml(operador)}</value></Data>
        </ExtendedData>
        <Point>
          <coordinates>${p.Longitud.toFixed(6)},${p.Latitud.toFixed(6)},0</coordinates>
        </Point>
      </Placemark>`;
          })
          .join("\n");

        let lineSection = "";
        if (!isIndependentMode() && state.poles.length >= 2) {
          const branches = new Map();
          for (const p of state.poles) {
            const r = (p.Ramal || DEFAULT_RAMAL).trim() || DEFAULT_RAMAL;
            if (!branches.has(r)) branches.set(r, []);
            branches.get(r).push(p);
          }
          const branchPlacemarks = [];
          for (const [ramal, bPoles] of branches.entries()) {
            if (bPoles.length < 2) continue;
            const lineCoords = bPoles
              .map((p) => `${p.Longitud.toFixed(6)},${p.Latitud.toFixed(6)},0`)
              .join(" ");
            branchPlacemarks.push(`      <Placemark>
        <name>${escapeXml(`Traza ${obraTitle} (${ramal})`)}</name>
        <styleUrl>#lineStyle</styleUrl>
        <LineString>
          <tessellate>1</tessellate>
          <coordinates>${lineCoords}</coordinates>
        </LineString>
      </Placemark>`);
          }
          if (branchPlacemarks.length > 0) {
            lineSection = `    <Folder>
      <name>Tendido</name>
${branchPlacemarks.join("\n")}
    </Folder>`;
          }
        }

        return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(obraTitle)}</name>
    <description>${escapeXml(`Relevamiento generado con GeoPoste Campo | Tipo: ${state.tipoObra} | Dpto: ${departamento || "-"} | Comuna: ${comuna || "-"} | Operador: ${operador || "-"} | Fecha: ${today}`)}</description>
    <ExtendedData>
      <Data name="Nombre_Obra"><value>${escapeXml(obraTitle)}</value></Data>
      <Data name="Departamento"><value>${escapeXml(departamento)}</value></Data>
      <Data name="Comuna"><value>${escapeXml(comuna)}</value></Data>
      <Data name="Operador"><value>${escapeXml(operador)}</value></Data>
      <Data name="Tipo_Obra"><value>${escapeXml(state.tipoObra)}</value></Data>
      <Data name="Fecha"><value>${escapeXml(today)}</value></Data>
      <Data name="App_Origen"><value>GeoPoste Campo</value></Data>
    </ExtendedData>
    <Style id="poleStyle">
      <IconStyle>
        <scale>1.0</scale>
        <Icon><href>http://maps.google.com/mapfiles/kml/paddle/blu-circle.png</href></Icon>
      </IconStyle>
    </Style>
    <Style id="lineStyle">
      <LineStyle>
        <color>ff5ec522</color>
        <width>4</width>
      </LineStyle>
    </Style>
    <Folder>
      <name>Postes</name>
${placemarksXml}
    </Folder>
${lineSection}
  </Document>
</kml>`;
      }

      function buildKmlFilename() {
        const cleanName = (state.obra || "Obra")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 32) || "Obra";
        const cleanOp = (state.operador || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 18);
        const d = new Date();
        const ymd =
          d.getFullYear().toString() +
          String(d.getMonth() + 1).padStart(2, "0") +
          String(d.getDate()).padStart(2, "0");
        return cleanOp ? `Obra_${cleanName}_${cleanOp}_${ymd}.kml` : `Obra_${cleanName}_${ymd}.kml`;
      }

      function triggerDirectDownload(kmlStr, filename) {
        const blob = new Blob([kmlStr], { type: "application/vnd.google-earth.kml+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }

      el.btnExportShareKml.addEventListener("click", async () => {
        if (state.poles.length === 0) {
          showToast("Marcá al menos 1 punto antes de enviar", "warn");
          return;
        }
        const kmlStr = buildKmlString();
        const filename = buildKmlFilename();

        if (navigator.share) {
          const mimeCandidates = [
            "application/vnd.google-earth.kml+xml",
            "text/xml",
            "application/octet-stream",
          ];
          for (const mime of mimeCandidates) {
            try {
              const file = new File([kmlStr], filename, { type: mime });
              if (!navigator.canShare || navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: `Relevamiento ${state.obra || "GeoPoste Campo"}`,
                  text: `Relevamiento de ${state.poles.length} puntos (${state.obra || "Obra"}). Abrir en GeoPoste Pro.`,
                  files: [file],
                });
                showToast("Archivo .KML enviado", "success");
                return;
              }
            } catch (err) {
              if (err && err.name === "AbortError") {
                showToast("Envío cancelado");
                return;
              }
            }
          }
        }

        triggerDirectDownload(kmlStr, filename);
        showToast(`Descargado ${filename} (listo para enviar por WhatsApp)`, "success");
      });

      el.btnDownloadKmlDirect.addEventListener("click", () => {
        if (state.poles.length === 0) {
          showToast("Marcá al menos 1 punto antes de descargar", "warn");
          return;
        }
        const kmlStr = buildKmlString();
        const filename = buildKmlFilename();
        triggerDirectDownload(kmlStr, filename);
        showToast(`Descargado ${filename}`, "success");
      });

      // =========================================================================
      // ARRANQUE INICIAL
      // =========================================================================
      refreshWorkTypeChips();
      renderQuickTypeStrip();
      renderDefaultsDrawer();
      renderAll();

      requestAnimationFrame(() => {
        updateCrosshairGeometry();
        updateCrosshairMeasure();
      });

      if ("serviceWorker" in navigator && (location.protocol === "https:" || location.protocol === "http:")) {
        window.addEventListener("load", () => {
          navigator.serviceWorker.register("./sw.js").catch(() => {});
        });
      }

      if (state.poles.length >= 2) {
        const bounds = L.latLngBounds(state.poles.map((p) => [p.Latitud, p.Longitud]));
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 19 });
      } else if (state.poles.length === 1) {
        map.setView([state.poles[0].Latitud, state.poles[0].Longitud], 19);
      }

      if (
        "geolocation" in navigator &&
        (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")
      ) {
        startLiveGps({ autoFollow: state.poles.length === 0, silentError: true });
      }
