/* GeoPoste Campo — edición masiva de equipo (luminaria, brazo, altura) */
const BULK_SKIP_LUMINAIRES = ["Tablero AP / Fotocontrol"];

/**
 * Copia luminaria, brazo y altura de `source` a los postes dentro del alcance.
 * scope: "todos" | "ramal" (solo los del mismo ramal que `ramalName`).
 * Los puntos de encendido/medición (tablero) no se modifican.
 * Devuelve { poles: nuevoArray, count: cantidadModificada }.
 */
function applyBulkEquipment(poles, source, scope, ramalName) {
  let count = 0;
  const out = poles.map((p) => {
    if (scope === "ramal" && String(p.Ramal || "") !== String(ramalName || "")) return p;
    if (BULK_SKIP_LUMINAIRES.includes(p.Luminaria)) return p;
    count += 1;
    return { ...p, Luminaria: source.Luminaria, Brazo: source.Brazo, Altura_m: source.Altura_m };
  });
  return { poles: out, count };
}
