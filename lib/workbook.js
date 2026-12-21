import { readSheet } from "read-excel-file/universal";
import { DrawError, POSITIONS, prepareRoster } from "./tournament.js";

const normalize = (text) => typeof text === "string"
  ? text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()
  : "";

export async function readRoster(file) {
  if (!file || typeof file.arrayBuffer !== "function" || !/\.xlsx$/i.test(file.name) || file.size > 1_000_000) {
    throw new DrawError("Selecciona un archivo .xlsx de hasta 1 MB.");
  }
  let rows;
  try {
    rows = await readSheet(await file.arrayBuffer());
  } catch {
    throw new DrawError("No pudimos leer el Excel. Revisa que el archivo se pueda abrir.");
  }
  const header = rows.findIndex((row) => {
    const fields = row.map(normalize);
    return ["nombre", "posicion", "nivel"].every((column) => fields.includes(column));
  });
  if (header < 0) throw new DrawError("El Excel necesita las columnas Nombre, Posición y Nivel en su primera hoja.");
  const fields = rows[header].map(normalize);
  const ageColumn = fields.indexOf("edad");
  const [nameColumn, positionColumn, levelColumn] = ["nombre", "posicion", "nivel"].map((column) => fields.indexOf(column));
  const players = rows.slice(header + 1)
    .filter((row) => row[nameColumn] != null || row[levelColumn] != null)
    .map((row) => {
      const positionText = normalize(row[positionColumn]);
      const position = POSITIONS.find(({ id, label }) => id === positionText || normalize(label) === positionText)?.id;
      const rawLevel = row[levelColumn];
      const level = typeof rawLevel === "string" && /^(?:[1-9]|10)$/.test(rawLevel.trim()) ? Number(rawLevel) : rawLevel;
      const age = row[ageColumn];
      return { name: row[nameColumn], position, level,
        ...(age != null && {age: typeof age === "string" && /^\d+$/.test(age.trim()) ? Number(age) : age}) };
    });
  prepareRoster(players);
  return players;
}
