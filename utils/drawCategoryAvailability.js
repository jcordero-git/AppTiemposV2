import { formatDate } from "./datetimeUtils";

/**
 * Convierte una fecha (Date o string) a formato "YYYY-MM-DD".
 * @param {Date|string} dateInput
 * @returns {string}
 */
export function toDateYMD(dateInput) {
  if (!dateInput) return "";
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
  }
  return formatDate(dateInput, "yyyy-MM-dd");
}

/**
 * Obtiene el día de la semana ISO (1 = lunes ... 7 = domingo) a partir de "YYYY-MM-DD".
 * @param {string} ymd - Fecha en formato "YYYY-MM-DD"
 * @returns {number|null}
 */
export function getIsoWeekdayFromYMD(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [year, month, day] = ymd.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (isNaN(utcDate.getTime())) return null;
  const jsDay = utcDate.getUTCDay(); // 0 = domingo ... 6 = sábado
  return jsDay === 0 ? 7 : jsDay;
}

/**
 * Evalúa si una categoría de sorteo (drawCategory) está disponible en la fecha indicada.
 *
 * Reglas:
 * - `diasDisponibles`: int[] | null (1 = lunes ... 7 = domingo). null = todos los días.
 * - `disponibleDesde`: "YYYY-MM-DD" | null (inclusive). null = sin límite inferior.
 * - `disponibleHasta`: "YYYY-MM-DD" | null (inclusive). null = sin límite superior.
 *
 * @param {Object} category - Objeto drawCategory
 * @param {Date|string} dateInput - Fecha seleccionada (Date o "YYYY-MM-DD")
 * @returns {boolean}
 */
export function isAvailableOn(category, dateInput) {
  if (!category) return false;

  const ymd = toDateYMD(dateInput);
  if (!ymd) return true;

  const { diasDisponibles, disponibleDesde, disponibleHasta } = category;

  if (disponibleDesde != null && disponibleDesde !== "") {
    if (ymd < String(disponibleDesde).trim()) {
      return false;
    }
  }

  if (disponibleHasta != null && disponibleHasta !== "") {
    if (ymd > String(disponibleHasta).trim()) {
      return false;
    }
  }

  if (diasDisponibles !== null && diasDisponibles !== undefined) {
    if (!Array.isArray(diasDisponibles) || diasDisponibles.length === 0) {
      return false;
    }
    const isoWeekday = getIsoWeekdayFromYMD(ymd);
    if (isoWeekday === null) return false;
    const allowedDays = diasDisponibles.map((d) => Number(d));
    if (!allowedDays.includes(isoWeekday)) {
      return false;
    }
  }

  return true;
}

/**
 * Limpia el singleton de sorteo cuando deja de estar disponible.
 * @param {Object} sorteoSingleton
 */
export function resetSorteoSingleton(sorteoSingleton) {
  if (!sorteoSingleton) return;
  sorteoSingleton.id = 0;
  sorteoSingleton.name = "";
  sorteoSingleton.limitTime = "";
  sorteoSingleton.sellerPercent = 0;
  sorteoSingleton.revPrizeTimes = null;
  sorteoSingleton.idDrawCategory = 0;
  sorteoSingleton.useReventado = false;
  sorteoSingleton.restringidos = [];
  sorteoSingleton.diasDisponibles = null;
  sorteoSingleton.disponibleDesde = null;
  sorteoSingleton.disponibleHasta = null;
  sorteoSingleton.disponibleHoy = true;
}
