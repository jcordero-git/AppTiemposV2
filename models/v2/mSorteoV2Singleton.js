// Singleton para mantener referencia rápida al sorteo V2 activo entre pantallas V2
const mSorteoV2 = {
  id: null,
  code: "",
  name: "",
  gameType: "TIEMPOS_V2",
  limits: {
    minBet: 100,
    maxBet: 50000,
    step: 100,
    maxTicketTotal: 500000,
  },
  multiDraw: {
    enabled: false,
    maxDraws: 1,
    advanceDays: 0,
  },
  betTypes: [],
  sellerRates: {},
  upcomingDraws: [],
  selectedDrawIds: [],
  sharedDrawId: null,

  setFromCatalogSorteo(sorteo) {
    if (!sorteo) return;
    const isSameSorteo = this.id !== null && String(this.id) === String(sorteo.id);
    this.id = sorteo.id;
    this.code = sorteo.code || "";
    this.name = sorteo.name || "";
    this.gameType = sorteo.gameType || "TIEMPOS_V2";
    this.limits = sorteo.limits || {
      minBet: 100,
      maxBet: 50000,
      step: 100,
      maxTicketTotal: 500000,
    };
    this.multiDraw = sorteo.multiDraw || {
      enabled: false,
      maxDraws: 1,
      advanceDays: 0,
    };
    this.betTypes = Array.isArray(sorteo.betTypes) ? sorteo.betTypes : [];
    this.sellerRates = sorteo.sellerRates || {};
    this.upcomingDraws = Array.isArray(sorteo.upcomingDraws)
      ? sorteo.upcomingDraws
      : [];
    if (!isSameSorteo) {
      if (this.upcomingDraws.length > 0) {
        this.selectedDrawIds = [this.upcomingDraws[0].id];
        this.sharedDrawId = this.upcomingDraws[0].id;
      } else {
        this.selectedDrawIds = [];
        this.sharedDrawId = null;
      }
    }
  },

  reset() {
    this.id = null;
    this.code = "";
    this.name = "";
    this.gameType = "TIEMPOS_V2";
    this.betTypes = [];
    this.sellerRates = {};
    this.upcomingDraws = [];
    this.selectedDrawIds = [];
    this.sharedDrawId = null;
  },
};

export default mSorteoV2;
