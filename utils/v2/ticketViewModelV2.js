import { formatDate } from "../datetimeUtils";
import {
  getReventadosExtraConfig,
  getDrumBallLabel,
  getDrumBallPayout,
} from "./reventadosDrumUtils";

/**
 * Modelo de vista (neutral) del tiquete de venta Sorteos v2.
 *
 * Es la ÚNICA fuente de datos tanto para la vista previa HTML (generateHTMLV2)
 * como para la impresión física ESC/POS (escPosTicketV2), garantizando que
 * ambos muestren exactamente el mismo contenido, orden y agrupación.
 */

export function formatClosesAtHour(closesAtIso) {
  if (!closesAtIso) return "";
  const dt = new Date(closesAtIso);
  if (Number.isNaN(dt.getTime())) return String(closesAtIso);
  const h = dt.getHours();
  const m = String(dt.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${ampm}`;
}

export const BET_TYPE_LABELS = {
  EXACTO: "EXACTO",
  REVERSIBLE: "REVERSIBLE",
  PRIMERO: "PRIMERO (1° DÍGITO)",
  TERMINACION: "TERMINACIÓN (ÚLT. DÍGITO)",
  REVENTADOS: "REVENTADOS",
  MEGA: "MEGA REVENTADOS",
  MULTIPLIER: "MULTI-X",
  ORDEN: "3 MONAZOS • ORDEN",
  DESORDEN: "3 MONAZOS • DESORDEN",
  COMBO_ORDEN_DESORDEN: "3 MONAZOS • COMBO O+D",
  COMBO_ORDEN_ULT2: "3 MONAZOS • ORDEN + ÚLT 2",
  COMBO_ORDEN_ULTIMOS2: "3 MONAZOS • ORDEN + ÚLT 2",
  COMBO_ORDEN_ULTIMOS_DOS: "3 MONAZOS • ORDEN + ÚLT 2",
  LOTTO: "LOTTO",
  REGULAR: "LOTTO",
  REVANCHA: "LOTTO REVANCHA",
};

export const RATE_DISPLAY_LABELS = {
  EXACTO: "EXACTO",
  REVERSIBLE: "REVERSIBLE",
  PRIMERO: "PRIMERO",
  TERMINACION: "TERMINACIÓN",
  ORDEN: "ORDEN",
  DESORDEN: "DESORDEN",
  COMBO_ORDEN_DESORDEN: "COMBO ORDEN+DESORDEN",
  COMBO_ORDEN_ULT2: "ORDEN + ÚLT 2",
  COMBO_ORDEN_ULTIMOS2: "ORDEN + ÚLT 2",
  COMBO_ORDEN_ULTIMOS_DOS: "ORDEN + ÚLT 2",
  REVENTADOS: "REVENTADOS",
  REVENTADO: "REVENTADOS",
  MEGA: "MEGA REVENTADOS",
  MEGA_REVENTADOS: "MEGA REVENTADOS",
  MULTIPLIER: "MULTI-X",
  MULTIPLICADOR: "MULTI-X",
  MULTI_X: "MULTI-X",
  REGULAR: "LOTTO REGULAR",
  LOTTO: "LOTTO",
  REVANCHA: "REVANCHA",
};

const COMPACT_BET_TYPES = new Set([
  "EXACTO",
  "REVERSIBLE",
  "PRIMERO",
  "TERMINACION",
  "REVENTADOS",
  "MEGA",
  "MULTIPLIER",
]);

const MONAZOS_BET_TYPES = new Set([
  "ORDEN",
  "DESORDEN",
  "COMBO_ORDEN_DESORDEN",
  "COMBO_ORDEN_ULT2",
  "COMBO_ORDEN_ULTIMOS2",
  "COMBO_ORDEN_ULTIMOS_DOS",
]);

/**
 * @returns {{
 *   title: string,
 *   codigo: string,
 *   ticketCode: string,
 *   sorteoNombre: string,
 *   ediciones: string[],
 *   info: {label: string, value: string}[],
 *   rawReceiptLines: string[] | null,
 *   sections: {
 *     betType: string,
 *     title: string,
 *     kind: "compact" | "detail",
 *     rows: {
 *       items?: string[],
 *       label?: string,
 *       amount: number,
 *       extras?: {label: string, amount: number, tone: string}[],
 *     }[],
 *   }[],
 *   drawsCount: number,
 *   totals: {total: number, freePlayApplied: number, cashAmount: number},
 *   rates: {label: string, value: string}[],
 *   reprint: boolean,
 *   footer: string,
 *   barcode: {show: boolean, value: string},
 * }}
 */
export function buildTicketViewModelV2(
  ticket,
  sorteoSeleccionado,
  vendedorData,
  ticketProfile = {},
  re_impresion = false,
) {
  if (!ticket) return null;

  const codigo = ticket.id || "";
  const ticketCode = ticket.code || ticket?.receipt?.barcode || `${codigo}`;
  const clientName = ticket.clientName || "Sin Nombre";
  const rawSaleDate =
    ticket.createdAt ||
    ticket.soldAt ||
    ticket.created_at ||
    ticket.updatedAt ||
    null;
  const parsedSaleDate = rawSaleDate ? new Date(rawSaleDate) : null;
  const createdAt =
    parsedSaleDate && !Number.isNaN(parsedSaleDate.getTime())
      ? parsedSaleDate
      : new Date();
  const lines = Array.isArray(ticket.lines)
    ? ticket.lines
    : Array.isArray(ticket.plays)
      ? ticket.plays
      : [];
  const totals = ticket.totals || {};
  const receipt = ticket.receipt || null;

  const {
    phoneNumber,
    printBarCode = true,
    sellerName,
    ticketFooter = "",
    ticketTitle = "",
  } = ticketProfile || {};

  const vendedorNombre =
    sellerName && sellerName.trim() !== ""
      ? sellerName
      : vendedorData?.name || "";
  const vendedorCodigo = vendedorData?.userCode || "";
  const telefono =
    phoneNumber && phoneNumber.trim() !== ""
      ? phoneNumber
      : vendedorData?.phone || "N/A";

  const sorteoNombre =
    sorteoSeleccionado?.name ||
    ticket?.sorteo?.name ||
    `Sorteo #${ticket.sorteoId || ""}`;

  const effectiveGameType =
    ticket?.gameType ||
    ticket?.sorteo?.gameType ||
    sorteoSeleccionado?.gameType ||
    "TIEMPOS_V2";

  // Determinar ediciones cubiertas (filtrar las líneas del primer drawId para no duplicar visualmente en multi-sorteo)
  const coveredDraws =
    Array.isArray(ticket.coveredDraws) && ticket.coveredDraws.length > 0
      ? ticket.coveredDraws
      : [];
  const coveredDrawIds =
    Array.isArray(ticket.drawIds) && ticket.drawIds.length > 0
      ? ticket.drawIds
      : Array.isArray(ticket.coveredDrawIds) && ticket.coveredDrawIds.length > 0
        ? ticket.coveredDrawIds
        : coveredDraws.map((d) => d.id);

  const firstDrawId =
    coveredDrawIds[0] || ticket.drawId || lines[0]?.drawId || null;
  const baseLinesForDisplay =
    firstDrawId && lines.some((l) => l.drawId)
      ? lines.filter((l) => l.drawId === firstDrawId)
      : lines;

  // Determinar la edición o ediciones del sorteo para mostrar abajo del título (cada una en nueva línea, sin duplicados ni punto divisorio)
  const seenDrawKeys = new Set();
  const allDrawsSources = [
    ...(Array.isArray(ticket.draws) ? ticket.draws : []),
    ...(Array.isArray(ticket.coveredDraws) ? ticket.coveredDraws : []),
    ...(ticket.draw ? [ticket.draw] : []),
  ].filter((d) => {
    if (!d) return false;
    const key = d.id ?? d.label ?? d.closesAt;
    if (key && seenDrawKeys.has(key)) return false;
    if (key) seenDrawKeys.add(key);
    return true;
  });

  if (
    allDrawsSources.length === 0 &&
    Array.isArray(sorteoSeleccionado?.upcomingDraws)
  ) {
    const idsToMatch =
      coveredDrawIds.length > 0
        ? coveredDrawIds
        : firstDrawId
          ? [firstDrawId]
          : [];
    idsToMatch.forEach((id) => {
      const found = sorteoSeleccionado.upcomingDraws.find(
        (d) => String(d.id) === String(id),
      );
      if (found) allDrawsSources.push(found);
    });
  }

  const formatDrawDayStr = (rawDay, fallbackIso = null) => {
    if (rawDay && typeof rawDay === "string") {
      const mIso = rawDay.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (mIso) return `${mIso[3]}/${mIso[2]}/${mIso[1]}`;
      return rawDay;
    }
    if (fallbackIso) {
      const dt = new Date(fallbackIso);
      if (!Number.isNaN(dt.getTime())) {
        return formatDate(dt, "dd/MM/yyyy");
      }
    }
    return "";
  };

  const drawsCount = Math.max(
    1,
    coveredDrawIds.length || allDrawsSources.length || 1,
  );

  let drawDatesLabel = "";
  if (coveredDraws.length > 0) {
    drawDatesLabel = coveredDraws
      .map((d) => {
        const dayFormatted = formatDrawDayStr(
          d.drawDay || d.drawDate,
          d.closesAt || d.drawAt,
        );
        return `${dayFormatted}${d.label ? ` (${d.label})` : ""}`;
      })
      .filter(Boolean)
      .join(", ");
  } else if (Array.isArray(ticket.drawDays) && ticket.drawDays.length > 0) {
    drawDatesLabel = ticket.drawDays
      .map((day) => formatDrawDayStr(day))
      .filter(Boolean)
      .join(", ");
  } else if (allDrawsSources.length > 0) {
    const sourceDays = Array.from(
      new Set(
        allDrawsSources
          .map((d) =>
            formatDrawDayStr(d.drawDay || d.drawDate, d.closesAt || d.drawAt),
          )
          .filter(Boolean),
      ),
    );
    drawDatesLabel = sourceDays.join(", ");
  } else if (ticket.drawDay || ticket.drawDate) {
    drawDatesLabel = formatDrawDayStr(ticket.drawDay || ticket.drawDate);
  }
  if (!drawDatesLabel) {
    drawDatesLabel = formatDate(createdAt, "dd/MM/yyyy");
  }

  let edicionesList = [];

  if (allDrawsSources.length > 0) {
    const rawLabels = allDrawsSources
      .map((d) =>
        d.label
          ? String(d.label).trim()
          : d.closesAt
            ? formatClosesAtHour(d.closesAt)
            : "",
      )
      .filter(Boolean);
    edicionesList = Array.from(new Set(rawLabels));
  }

  if (
    edicionesList.length === 0 &&
    (ticket.edition || ticket.drawLabel || ticket.label)
  ) {
    const edStr = String(
      ticket.edition || ticket.drawLabel || ticket.label,
    ).trim();
    if (edStr) {
      edicionesList = edStr
        .split(" • ")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (
    edicionesList.length === 0 &&
    firstDrawId &&
    Array.isArray(sorteoSeleccionado?.upcomingDraws)
  ) {
    const foundDraw = sorteoSeleccionado.upcomingDraws.find(
      (d) => d.id === firstDrawId,
    );
    if (foundDraw) {
      const lbl =
        foundDraw.label ||
        (foundDraw.closesAt ? formatClosesAtHour(foundDraw.closesAt) : "");
      if (lbl) edicionesList = [lbl];
    }
  }

  if (edicionesList.length === 0 && Array.isArray(receipt?.lines)) {
    const dateLine = receipt.lines.find((line) =>
      /\d{1,2}\/\d{1,2}\/\d{2,4}\s+(.+)/i.test(line),
    );
    if (dateLine) {
      const match = dateLine.match(/\d{1,2}\/\d{1,2}\/\d{2,4}\s+(.+)/i);
      if (match && match[1]) {
        edicionesList = [match[1].trim()];
      }
    }
  }

  // Deduplicar y limpiar cualquier punto divisorio (" • ") para mostrar cada edición en línea separada
  edicionesList = Array.from(
    new Set(
      edicionesList.flatMap((ed) =>
        ed
          .split(" • ")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ),
  );

  // ---------------------------------------------------------------------------
  // Secciones de jugadas
  // ---------------------------------------------------------------------------
  const rawReceiptLines =
    baseLinesForDisplay.length === 0 && Array.isArray(receipt?.lines)
      ? receipt.lines
      : null;

  const buildSections = () => {
    if (rawReceiptLines) return [];

    const byBetType = {};
    baseLinesForDisplay.forEach((line) => {
      const bt = line.betType || "JUGADA";
      if (!byBetType[bt]) byBetType[bt] = [];
      byBetType[bt].push(line);

      // Si la jugada base de tiempos trae reventadosAmount en línea y no viene como línea separada
      const revAmt = Number(
        line.reventadosAmount || line.extras?.reventadosAmount || 0,
      );
      if (
        revAmt > 0 &&
        !baseLinesForDisplay.some((l) => l.betType === "REVENTADOS")
      ) {
        if (!byBetType["REVENTADOS"]) byBetType["REVENTADOS"] = [];
        byBetType["REVENTADOS"].push({
          ...line,
          betType: "REVENTADOS",
          amount: revAmt,
        });
      }

      // Si la jugada base de tiempos trae megaAmount en línea y no viene como línea separada
      const megaAmt = Number(line.megaAmount || line.extras?.megaAmount || 0);
      if (
        megaAmt > 0 &&
        !baseLinesForDisplay.some((l) => l.betType === "MEGA")
      ) {
        if (!byBetType["MEGA"]) byBetType["MEGA"] = [];
        byBetType["MEGA"].push({
          ...line,
          betType: "MEGA",
          selection: line.megaNumber || line.megaSelection || line.selection,
          amount: megaAmt,
        });
      }

      // Si la jugada base de tiempos trae multiplicador en línea y no viene como línea separada
      const multiAmt =
        Number(line.multiplierAmount || line.extras?.multiplierAmount || 0) ||
        (line.multiplier ? Number(line.amount || 0) : 0);
      if (
        Boolean(line.multiplier || line.extras?.multiplier) &&
        multiAmt > 0 &&
        !baseLinesForDisplay.some((l) => l.betType === "MULTIPLIER")
      ) {
        if (!byBetType["MULTIPLIER"]) byBetType["MULTIPLIER"] = [];
        byBetType["MULTIPLIER"].push({
          ...line,
          betType: "MULTIPLIER",
          amount: multiAmt,
        });
      }
    });

    return Object.entries(byBetType).map(([bt, btLines]) => {
      const sectionTitle = BET_TYPE_LABELS[bt] || bt;

      if (COMPACT_BET_TYPES.has(bt)) {
        // Agrupar por monto (hasta 3 números por fila), números a la izquierda y montos a la derecha
        const groupedByAmount = {};
        btLines.forEach((l) => {
          const amt = Number(l.amount) || 0;
          if (!groupedByAmount[amt]) groupedByAmount[amt] = [];
          const labelSel = `${l.selection}${l.galloTapado ? "(GT)" : ""}`;
          groupedByAmount[amt].push(labelSel);
        });

        const rows = [];
        Object.entries(groupedByAmount)
          .sort((a, b) => Number(b[0]) - Number(a[0]))
          .forEach(([amt, nums]) => {
            for (let i = 0; i < nums.length; i += 3) {
              rows.push({ items: nums.slice(i, i + 3), amount: Number(amt) });
            }
          });

        return { betType: bt, title: sectionTitle, kind: "compact", rows };
      }

      // Para MONAZOS, LOTTO, REVANCHA y MULTIPLIER mostrar cada selección a la izquierda y monto a la derecha
      const isLottoLine =
        bt === "REGULAR" ||
        bt === "LOTTO" ||
        sorteoSeleccionado?.gameType === "LOTTO" ||
        ticket?.gameType === "LOTTO" ||
        ticket?.sorteo?.gameType === "LOTTO";

      const revanchaPriceCatalog =
        Number(
          sorteoSeleccionado?.betTypes?.[0]?.extras?.find(
            (e) => e.code === "REVANCHA",
          )?.price,
        ) ||
        Number(
          ticket?.sorteo?.betTypes?.[0]?.extras?.find(
            (e) => e.code === "REVANCHA",
          )?.price,
        ) ||
        400;

      const rows = btLines.map((l) => {
        const gtTag = l.galloTapado ? " (GT)" : "";
        const rawSel = l.selection;
        const isMonazos =
          effectiveGameType === "MONAZOS" || MONAZOS_BET_TYPES.has(bt);

        let formattedSel = "";
        if (Array.isArray(rawSel)) {
          if (isMonazos) {
            formattedSel = rawSel.map((n) => String(n)).join("-");
          } else {
            formattedSel = rawSel
              .map((n) => String(n).padStart(2, "0"))
              .join("-");
          }
        } else if (isMonazos && /^\d{3}$/.test(String(rawSel ?? "").trim())) {
          formattedSel = String(rawSel).trim().split("").join("-");
        } else {
          formattedSel = String(rawSel ?? "");
        }

        const selLabel =
          bt === "MULTIPLIER"
            ? `${formattedSel} (${l.metadata?.extraValue === true ? "Multi-X" : l.metadata?.extraValue || "Multi-X"})`
            : `${formattedSel}${gtTag}`;

        // Detección exhaustiva de Revancha en la línea (Lotto)
        const ex = l.extras || {};
        const hasRevancha =
          isLottoLine &&
          Boolean(
            l.revancha === true ||
              ex.revancha === true ||
              (Array.isArray(l.extras) &&
                l.extras.some(
                  (e) =>
                    e.code === "REVANCHA" ||
                    e.name === "REVANCHA" ||
                    e.revancha === true,
                )) ||
              Number(l.revanchaAmount) > 0 ||
              Number(ex.revanchaAmount) > 0 ||
              l.metadata?.revancha === true,
          );

        const revAmount = hasRevancha
          ? Number(l.revanchaAmount) ||
            Number(ex.revanchaAmount) ||
            (Array.isArray(l.extras)
              ? Number(
                  l.extras.find(
                    (e) => e.code === "REVANCHA" || e.name === "REVANCHA",
                  )?.amount,
                )
              : 0) ||
            revanchaPriceCatalog
          : 0;

        // Detección de Reventados en la línea (Tiempos)
        const reventadosExtraAmount =
          Number(l.reventadosAmount) ||
          Number(ex.reventadosAmount) ||
          (Array.isArray(l.extras)
            ? Number(
                l.extras.find(
                  (e) => e.code === "REVENTADOS" || e.name === "REVENTADOS",
                )?.amount,
              )
            : 0) ||
          0;
        const hasReventadosExtra =
          bt !== "REVENTADOS" && reventadosExtraAmount > 0;

        // Detección de Mega en la línea (Tiempos)
        const megaExtraAmount =
          Number(l.megaAmount) ||
          Number(ex.megaAmount) ||
          (Array.isArray(l.extras)
            ? Number(
                l.extras.find((e) => e.code === "MEGA" || e.name === "MEGA")
                  ?.amount,
              )
            : 0) ||
          0;
        const megaNum =
          l.megaNumber || l.megaSelection || ex.megaNumber || ex.megaSelection;
        const hasMegaExtra = bt !== "MEGA" && megaExtraAmount > 0;

        // Detección de Multi-X en la línea (Tiempos)
        const multiExtraAmount =
          Number(l.multiplierAmount) ||
          Number(ex.multiplierAmount) ||
          (l.multiplier ? Number(l.amount || 0) : 0);
        const hasMultiExtra =
          bt !== "MULTIPLIER" &&
          Boolean(l.multiplier || ex.multiplier) &&
          multiExtraAmount > 0;

        const extras = [];
        if (hasRevancha) {
          extras.push({
            label: "+ REVANCHA",
            amount: Number(revAmount),
            tone: "revancha",
          });
        }
        if (hasReventadosExtra) {
          extras.push({
            label: "+ REVENTADOS",
            amount: Number(reventadosExtraAmount),
            tone: "reventados",
          });
        }
        if (hasMegaExtra) {
          extras.push({
            label: `+ MEGA ${megaNum ? `(#${megaNum})` : ""}`,
            amount: Number(megaExtraAmount),
            tone: "mega",
          });
        }
        if (hasMultiExtra) {
          extras.push({
            label: "+ MULTI-X",
            amount: Number(multiExtraAmount),
            tone: "multi",
          });
        }

        return {
          label: selLabel,
          amount: Number(l.amount || 0),
          extras,
        };
      });

      return { betType: bt, title: sectionTitle, kind: "detail", rows };
    });
  };

  // ---------------------------------------------------------------------------
  // Tasas de pago para pie de página (PAGOS / MULTIPLICADORES)
  // ---------------------------------------------------------------------------
  const sellerRates = sorteoSeleccionado?.sellerRates || {};
  const rates = [];

  const formatRateLabel = (rawKey) => {
    if (!rawKey) return "";
    const upper = String(rawKey).trim().toUpperCase();
    if (RATE_DISPLAY_LABELS[upper]) {
      return RATE_DISPLAY_LABELS[upper];
    }
    return upper.replace(/_/g, " ");
  };

  // 1. Modalidades desde sellerRates (Reventados se procesa en el bloque 2 para incluir todas las bolitas de drum[])
  Object.entries(sellerRates).forEach(([k, r]) => {
    const upperKey = String(k || "").trim().toUpperCase();
    if (upperKey === "REVENTADOS" || upperKey === "REVENTADO") {
      return;
    }
    // Si estamos en MONAZOS o LOTTO, descartar modalidades ajenas (ej. EXACTO filtrado por error del backend)
    if (
      effectiveGameType === "MONAZOS" &&
      (k === "EXACTO" || k === "PRIMERO" || k === "TERMINACION")
    ) {
      return;
    }
    if (
      effectiveGameType === "LOTTO" &&
      (k === "EXACTO" ||
        k === "PRIMERO" ||
        k === "TERMINACION" ||
        k === "ORDEN")
    ) {
      return;
    }

    const label = formatRateLabel(k);

    if (r) {
      if (typeof r.payout === "number" && r.payout > 0) {
        rates.push({ label, value: `${r.payout}x` });
      } else {
        const pO = r.payoutOrden ?? r.ordenPayout;
        const pD = r.payoutDesorden ?? r.desordenPayout;
        const pU = r.payoutUltimos ?? r.ult2Payout;
        if (pO && pD) {
          rates.push({ label, value: `${pO}/${pD}x` });
        } else if (pO && pU) {
          rates.push({ label, value: `${pO}/${pU}x` });
        }
      }
    }
  });

  // Si sellerRates no incluyó EXACTO pero existe tasa base en sorteo o vendedor (SÓLO para TIEMPOS_V2)
  if (
    effectiveGameType === "TIEMPOS_V2" &&
    !rates.some((row) => row.label === "EXACTO")
  ) {
    const basePayout =
      sorteoSeleccionado?.userValues?.prizeTimes ??
      vendedorData?.prizeTimes ??
      sorteoSeleccionado?.prizeTimes ??
      90;
    if (basePayout) {
      rates.unshift({
        label: "EXACTO",
        value: String(basePayout).includes("x")
          ? String(basePayout)
          : `${basePayout}x`,
      });
    }
  }

  // 2. Información de pago de Reventados (relevante para el comprador)
  const hasReventadosPlay = lines.some(
    (l) =>
      Number(l.extras?.reventadosAmount || l.reventadosAmount || 0) > 0 ||
      l.metadata?.reventados === true,
  );
  const reventadosExtra = getReventadosExtraConfig(sorteoSeleccionado);
  const payingDrumBalls = Array.isArray(reventadosExtra?.drum)
    ? reventadosExtra.drum.filter((b) => getDrumBallPayout(b) > 0)
    : [];

  const reventadosRelevant = Boolean(
    (reventadosExtra && reventadosExtra.enabled !== false) ||
      hasReventadosPlay ||
      (effectiveGameType === "TIEMPOS_V2" && sorteoSeleccionado?.useReventado) ||
      sellerRates?.REVENTADOS?.payout ||
      sellerRates?.REVENTADO?.payout,
  );

  if (reventadosRelevant) {
    if (payingDrumBalls.length > 1) {
      const seenRevLabels = new Set();
      payingDrumBalls.forEach((b) => {
        const ballName = (getDrumBallLabel(b) || "BOLITA").toUpperCase();
        const label = `REVENTADOS (${ballName})`;
        if (seenRevLabels.has(label)) return;
        seenRevLabels.add(label);
        rates.push({
          label,
          value: `${getDrumBallPayout(b)}x`,
        });
      });
    } else {
      const singleDrumPayout = payingDrumBalls[0]
        ? getDrumBallPayout(payingDrumBalls[0])
        : null;
      const reventadosPayout =
        sellerRates?.REVENTADOS?.payout ??
        sellerRates?.REVENTADO?.payout ??
        sorteoSeleccionado?.userValues?.revPrizeTimes ??
        vendedorData?.revPrizeTimes ??
        sorteoSeleccionado?.revPrizeTimes ??
        sorteoSeleccionado?.pagaReventado ??
        reventadosExtra?.payout ??
        reventadosExtra?.multiplier ??
        reventadosExtra?.payoutRate ??
        singleDrumPayout ??
        200;

      if (
        reventadosPayout &&
        !rates.some(
          (row) =>
            row.label.includes("REVENTADO") || row.value.includes("REVENTADO"),
        )
      ) {
        rates.push({
          label: "REVENTADOS",
          value: String(reventadosPayout).includes("x")
            ? String(reventadosPayout)
            : `${reventadosPayout}x`,
        });
      }
    }
  }

  // 3. Información de pago de Multiplicador (Multi-X)
  const getMultiXFactors = (extra, sorteo = null) => {
    const possibleLists = [
      extra?.drum,
      extra?.options,
      extra?.factors,
      extra?.multipliers,
      extra?.items,
      extra?.table,
      extra?.multiplierOptions,
      extra?.payouts,
      sorteo?.extraConfig?.multiplier?.options,
      sorteo?.extraConfig?.multiplier?.factors,
      sorteo?.extraConfig?.multiplier?.drum,
      sorteo?.extraConfig?.multiX?.options,
    ];

    const list =
      possibleLists.find((arr) => Array.isArray(arr) && arr.length > 0) || [];

    if (list.length > 0) {
      const formatted = list
        .map((it) => {
          if (typeof it === "string" || typeof it === "number") {
            const s = String(it).trim().toUpperCase();
            return s.includes("X") || s === "JG" ? s : `${s}X`;
          }
          if (!it || typeof it !== "object") return "";

          const isFree = Boolean(
            it.isFreePlay ||
              it.freePlay ||
              it.isFree ||
              it.jugadaGratis ||
              String(it.code || "").toUpperCase() === "JG" ||
              String(it.factor || "")
                .toUpperCase()
                .includes("GRATIS") ||
              String(it.label || "")
                .toUpperCase()
                .includes("GRATIS"),
          );
          if (isFree) return "JG";

          if (it.code) {
            const c = String(it.code).trim().toUpperCase();
            if (c.includes("X")) return c;
          }

          const val = it.factor ?? it.multiplier ?? it.payout ?? it.value;
          if (val !== undefined && val !== null && String(val).trim() !== "") {
            const s = String(val).trim().toUpperCase();
            return s.includes("X") ? s : `${s}X`;
          }

          return it.code ? String(it.code).trim().toUpperCase() : "";
        })
        .filter(Boolean);

      if (formatted.length > 0) {
        return Array.from(new Set(formatted)).join(", ");
      }
    }

    if (typeof extra?.factor === "string" && extra.factor) return extra.factor;
    if (typeof extra?.multiplier === "string" && extra.multiplier)
      return extra.multiplier;

    return "2X, 3X, 5X, JG";
  };

  const hasMultiPlay = lines.some(
    (l) =>
      Boolean(l.multiplier) ||
      Boolean(l.extras?.multiplier) ||
      Number(l.multiplierAmount || l.extras?.multiplierAmount || 0) > 0 ||
      l.betType === "MULTIPLIER",
  );
  const multiExtra =
    (sorteoSeleccionado?.betTypes || [])
      .flatMap((bt) => bt.extras || [])
      .find((e) => e.code === "MULTIPLIER") ||
    sorteoSeleccionado?.extraConfig?.multiplier ||
    sorteoSeleccionado?.extraConfig?.multiX ||
    sorteoSeleccionado?.multiExtra ||
    null;

  if (multiExtra || hasMultiPlay) {
    if (
      !rates.some(
        (row) =>
          `${row.label} ${row.value}`.includes("MULTI-X") ||
          `${row.label} ${row.value}`.includes("MULTIPLICADOR"),
      )
    ) {
      rates.push({
        label: "MULTI-X",
        value: getMultiXFactors(multiExtra, sorteoSeleccionado),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Totales y código de barras
  // ---------------------------------------------------------------------------
  const totalAmount = Number(totals.amount ?? 0);
  const freePlayApplied = Number(totals.freePlayApplied ?? 0);
  const cashAmount = Number(totals.cashAmount ?? totalAmount);
  const hasCodigo = codigo !== "" && codigo !== null && codigo !== undefined;
  const barcodeFromCodigo = hasCodigo ? String(codigo).padStart(3, "0") : "";
  const barcodeValue = barcodeFromCodigo || receipt?.barcode || ticketCode;
  const shouldPrintBarcode =
    printBarCode !== false &&
    (receipt ? receipt.barcode !== null : Boolean(barcodeValue));

  return {
    title: ticketTitle || "",
    codigo: String(codigo).padStart(2, "0"),
    ticketCode: String(ticketCode),
    sorteoNombre,
    ediciones: edicionesList,
    info: [
      {
        label: "VENDEDOR:",
        value: `${vendedorNombre}${vendedorCodigo ? ` - ${vendedorCodigo}` : ""}`,
      },
      { label: "TEL.:", value: telefono || "N/A" },
      { label: "CLIENTE:", value: clientName },
      { label: `SORTEOS (${drawsCount}x):`, value: drawDatesLabel },
      {
        label: "VENTA:",
        value: formatDate(createdAt, "dd/MM/yyyy hh:mm:a"),
      },
      {
        label: "IMPRESIÓN:",
        value: formatDate(new Date(), "dd/MM/yyyy hh:mm:a"),
      },
    ],
    rawReceiptLines,
    sections: buildSections(),
    drawsCount,
    totals: { total: totalAmount, freePlayApplied, cashAmount },
    rates: rates.slice(0, 16),
    reprint: re_impresion === true,
    footer: ticketFooter || "",
    barcode: {
      show: Boolean(shouldPrintBarcode && barcodeValue),
      value: String(barcodeValue || ""),
    },
  };
}

/**
 * Construye el modelo de vista neutral para el tiquete de Premiados / Comprobante de Pago de Premio,
 * compartiendo el mismo diseño térmico (58mm y 80mm) del tiquete de venta.
 */
export function buildPremiosTicketViewModelV2({
  prizes = [],
  total = 0,
  sorteoSeleccionado = null,
  activeDraw = null,
  fecha = null,
  resultSummary = "",
  vendedorData = null,
  ticketProfile = {},
  singlePaymentReceipt = null,
  isSinglePayment = false,
} = {}) {
  const {
    phoneNumber,
    printBarCode = true,
    sellerName,
    ticketFooter = "",
    ticketTitle = "",
  } = ticketProfile || {};

  const vendedorNombre =
    sellerName && sellerName.trim() !== ""
      ? sellerName
      : vendedorData?.name || "";
  const vendedorCodigo = vendedorData?.userCode || "";
  const telefono =
    phoneNumber && phoneNumber.trim() !== ""
      ? phoneNumber
      : vendedorData?.phone || "N/A";

  const sorteoNombre =
    sorteoSeleccionado?.name || activeDraw?.sorteoName || "SORTEO";

  const rawLabel = activeDraw?.label || activeDraw?.edition || "";
  const hourStr = formatClosesAtHour(activeDraw?.closesAt);
  const labelHasTime = /\d{1,2}:\d{2}/.test(rawLabel);
  const edText =
    rawLabel && hourStr && !labelHasTime
      ? `${rawLabel} ${hourStr}`
      : rawLabel || hourStr;
  const edicionesList = edText ? [edText] : [];

  const validPrizes = (Array.isArray(prizes) ? prizes : []).filter(
    (p) => p && !p.superseded,
  );
  const singlePrize =
    isSinglePayment && validPrizes.length === 1 ? validPrizes[0] : null;

  const rawSingleId = singlePrize
    ? singlePrize.ticketId || singlePrize.id || ""
    : "";
  const codigo =
    rawSingleId !== "" ? String(rawSingleId).padStart(2, "0") : "";
  const ticketCode = singlePrize
    ? String(
        singlePrize.ticketCode || singlePaymentReceipt?.barcode || codigo || "",
      )
    : "";

  const fechaDate = fecha ? new Date(fecha) : new Date();
  const safeFecha = !Number.isNaN(fechaDate.getTime()) ? fechaDate : new Date();

  const info = [
    {
      label: "VENDEDOR:",
      value: `${vendedorNombre}${vendedorCodigo ? ` - ${vendedorCodigo}` : ""}`,
    },
    { label: "TEL.:", value: telefono || "N/A" },
  ];

  if (singlePrize) {
    const cName =
      singlePrize.clientName ||
      singlePrize.client_name ||
      singlePrize.customerName ||
      singlePrize.ticket?.clientName ||
      singlePrize.ticket?.client_name ||
      "Sin Nombre";
    info.push({ label: "CLIENTE:", value: cName });
  }

  info.push({
    label: "SORTEO:",
    value: formatDate(safeFecha, "dd/MM/yyyy"),
  });

  if (resultSummary && String(resultSummary).trim()) {
    info.push({
      label: "RESULTADO:",
      value: String(resultSummary).trim(),
    });
  }

  info.push({
    label: "IMPRESIÓN:",
    value: formatDate(new Date(), "dd/MM/yyyy hh:mm:a"),
  });

  let paidAmount = 0;
  let pendingAmount = 0;
  let computedTotal = 0;

  const prizeItems = validPrizes.map((p) => {
    const pCodigo = String(p.ticketId || p.id || "").padStart(2, "0");
    const pRef = String(p.ticketCode || "");
    const pClient =
      p.clientName ||
      p.client_name ||
      p.customerName ||
      p.ticket?.clientName ||
      p.ticket?.client_name ||
      "Sin Nombre";
    const isPaid = Boolean(p.isPaid);
    const isLocalMatch = Boolean(p.isLocalMatch);
    const statusLabel = isLocalMatch
      ? "LOCAL"
      : isPaid
        ? "PAGADO"
        : "PENDIENTE";
    const displaySelection =
      p.selection !== undefined && p.selection !== null && p.selection !== ""
        ? String(p.selection)
        : p.winningNumber !== undefined && p.winningNumber !== null
          ? String(p.winningNumber).padStart(2, "0")
          : "--";
    const baseBetLabel =
      RATE_DISPLAY_LABELS[String(p.betType || "").toUpperCase()] ||
      String(p.betType || "EXACTO").toUpperCase();

    const components = Array.isArray(p.components) ? p.components : [];
    const rows = [];

    if (components.length > 0) {
      components.forEach((comp) => {
        const rawKind = String(
          comp.kind || comp.betType || p.betType || "PREMIO",
        ).toUpperCase();
        const kindLabel = RATE_DISPLAY_LABELS[rawKind] || rawKind;
        const betAmt = Number(comp.betAmount || 0);
        const mult = comp.multiplier ? `x${comp.multiplier}` : "";
        const betSuffix =
          betAmt > 0
            ? ` (C${betAmt.toLocaleString("en-US")}${mult})`
            : mult
              ? ` (${mult})`
              : "";
        rows.push({
          label: `${kindLabel} #${displaySelection}${betSuffix}`,
          amount: Number(comp.prizeAmount || 0),
        });
      });
    } else {
      rows.push({
        label: `${baseBetLabel} #${displaySelection}`,
        amount: Number(p.normalPrize ?? p.totalPrize ?? 0),
      });
      if (p.isReventado && Number(p.reventadoPrize) > 0) {
        rows.push({
          label: `+ REVENTADOS #${displaySelection}`,
          amount: Number(p.reventadoPrize || 0),
        });
      }
    }

    const pTotal = Number(p.totalPrize || 0);
    computedTotal += pTotal;
    if (isPaid) {
      paidAmount += pTotal;
    } else {
      pendingAmount += pTotal;
    }

    return {
      codigo: pCodigo,
      ticketCode: pRef,
      clientName: pClient,
      isPaid,
      statusLabel,
      selection: displaySelection,
      betTypeLabel: baseBetLabel,
      rows,
      totalPrize: pTotal,
    };
  });

  const rawReceiptLines =
    validPrizes.length === 0 &&
    singlePaymentReceipt &&
    Array.isArray(singlePaymentReceipt.lines) &&
    singlePaymentReceipt.lines.length > 0
      ? singlePaymentReceipt.lines
      : null;

  const finalTotal = Number(total || computedTotal || 0);
  const barcodeValue = isSinglePayment
    ? singlePaymentReceipt?.barcode ||
      (rawSingleId !== "" ? String(rawSingleId).padStart(3, "0") : "") ||
      ticketCode
    : "";
  const shouldPrintBarcode =
    isSinglePayment &&
    printBarCode !== false &&
    (singlePaymentReceipt
      ? singlePaymentReceipt.barcode !== null
      : Boolean(barcodeValue));

  return {
    kind: "premios",
    isSinglePayment: Boolean(isSinglePayment),
    title: ticketTitle || "",
    heading: isSinglePayment ? "PAGO DE PREMIO" : "TIQUETES PREMIADOS",
    codigo,
    ticketCode,
    sorteoNombre,
    ediciones: edicionesList,
    info,
    rawReceiptLines,
    prizeItems,
    sections: [],
    drawsCount: 1,
    totals: {
      total: finalTotal,
      paid: paidAmount,
      pending: pendingAmount,
      freePlayApplied: 0,
      cashAmount: finalTotal,
    },
    rates: [],
    reprint: false,
    footer: "",
    barcode: {
      show: Boolean(shouldPrintBarcode && barcodeValue),
      value: String(barcodeValue || ""),
    },
  };
}

