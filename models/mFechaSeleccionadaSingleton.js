// FechaSeleccionada.js
import { getServerNow } from "../utils/v2/gamesApiClient";

/**
 * @typedef {Object} mFechaSeleccionadaSingleton
 * @property {Date} selectedDate
 */

class FechaSeleccionada {
  /** @type {Date} */
  selectedDate = getServerNow();

  /** @returns {Date} */
  getFecha() {
    return this.selectedDate;
  }

  /** @param {Date} nuevaFecha */
  setFecha(nuevaFecha) {
    if (!nuevaFecha) return;
    const dt =
      nuevaFecha instanceof Date ? nuevaFecha : new Date(nuevaFecha);
    if (!Number.isNaN(dt.getTime())) {
      this.selectedDate = dt;
    }
  }

  /** Resetea a la fecha actual */
  resetFecha() {
    this.selectedDate = getServerNow();
  }
}

// Exporta una sola instancia
const fechaSeleccionadaInstance = new FechaSeleccionada();
export default fechaSeleccionadaInstance;
