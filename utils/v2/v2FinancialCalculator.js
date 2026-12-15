/* global fetch */
import { format, addDays, subMonths, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { gamesApiRequest, getServerNow, getApkVersion } from "./gamesApiClient";
import mDraws from "../../models/mDraws";
import { formatHourStr } from "../datetimeUtils";

/**
 * Obtiene los movimientos bancarios (pagos / cobros) del vendedor.
 * Usa el mismo endpoint que el Historial V1: /api/banking/byUser/:userId/:desde/:hasta
 */
export async function fetchBankingMovements({
  backendUrl,
  userId,
  fromDateStr,
  toDateStr,
}) {
  if (!backendUrl || !userId) return [];
  const base = String(backendUrl).replace(/\/+$/, "");
  const hastaApi = format(addDays(parseISO(toDateStr), 1), "yyyy-MM-dd");
  const desdeApi = format(addDays(parseISO(fromDateStr), -1), "yyyy-MM-dd");
  const url = `${base}/api/banking/byUser/${encodeURIComponent(
    userId,
  )}/${desdeApi}/${hastaApi}`;

  const response = await fetch(url);
  if (response.status === 401 || response.status === 403) {
    const err = new Error("Sesión inválida o sin permisos.");
    err.status = response.status;
    err.isAuthError = true;
    throw err;
  }
  if (!response.ok) {
    throw new Error(`Error al obtener movimientos (HTTP ${response.status})`);
  }
  const json = await response.json();
  const list = Array.isArray(json)
    ? json
    : Array.isArray(json?.data)
    ? json.data
    : [];

  return list
    .filter((b) => b && !b.isDeleted && b.date)
    .map((b) => {
      const dateObj = new Date(b.date);
      return {
        id: b.id,
        referenceNumber: b.referenceNumber || "",
        description: b.description || "",
        date: dateObj,
        localDay: format(dateObj, "yyyy-MM-dd"),
        amount: Number(b.amount) || 0,
        cancelDebt: Boolean(b.cancelDebt),
        registeredBy: b.registeredBy,
      };
    })
    .filter(
      (b) =>
        !Number.isNaN(b.date.getTime()) &&
        b.localDay >= fromDateStr &&
        b.localDay <= toDateStr,
    );
}

export function getDefaultSellerPercent(sorteo) {
  if (!sorteo?.sellerRates) return 0;
  const rates = Object.values(sorteo.sellerRates);
  for (const r of rates) {
    if (typeof r?.sellerPercent === "number" && r.sellerPercent > 0) {
      return Number(r.sellerPercent);
    }
  }
  return 0;
}

export function hasWinningResult(drawOrResult) {
  const res =
    drawOrResult && typeof drawOrResult === "object" && "result" in drawOrResult
      ? drawOrResult.result
      : drawOrResult;
  if (!res || typeof res !== "object") return false;
  if (
    res.number !== undefined &&
    res.number !== null &&
    String(res.number).trim() !== ""
  ) {
    return true;
  }
  if (Array.isArray(res.digits) && res.digits.length > 0) return true;
  if (Array.isArray(res.numbers) && res.numbers.length > 0) return true;
  return false;
}

export function formatResultSummary(draw, gameType) {
  if (!hasWinningResult(draw)) return null;
  const res = draw?.result;
  if (gameType === "TIEMPOS_V2" || res.number !== undefined) {
    const parts = [String(res.number ?? "--").padStart(2, "0")];
    if (res.ball) parts.push(res.ball);
    if (res.megaNumber) parts.push(`⚡${res.megaNumber}`);
    if (res.multiplier) parts.push(`✖️${res.multiplier}`);
    return parts.join(" • ");
  }
  if (gameType === "MONAZOS" || Array.isArray(res.digits)) {
    return Array.isArray(res.digits) ? res.digits.join("-") : "--";
  }
  if (gameType === "LOTTO" || Array.isArray(res.numbers)) {
    const base = Array.isArray(res.numbers) ? res.numbers.join("-") : "--";
    return base;
  }
  return null;
}

export function resolveTicketClientName(obj) {
  if (!obj || typeof obj !== "object") return "";
  const direct =
    obj.clientName ||
    obj.client_name ||
    obj.customerName ||
    obj.customer_name ||
    obj.client ||
    obj.cliente ||
    obj.ticket?.clientName ||
    obj.ticket?.client_name ||
    obj.ticket?.customerName ||
    obj.ticket?.client ||
    "";
  return typeof direct === "string" ? direct.trim() : "";
}

/**
 * Consulta bajo demanda los tickets premiados de un sorteo liquidado (al abrir el modal "Premiados")
 * en GET /api/v2/games/prizes?drawId=:drawId y enriquece clientName con GET /tickets/:id si hace falta.
 */
export async function fetchPrizesForDraw({
  backendUrl,
  token,
  drawId,
  drawObj = null,
}) {
  if (!backendUrl || !token || !drawId) return [];
  const prizesRes = await gamesApiRequest({
    backendUrl,
    token,
    path: "/prizes",
    query: { drawId },
  });

  const rawPrizes = Array.isArray(prizesRes?.data?.prizes)
    ? prizesRes.data.prizes.filter((p) => !p.superseded)
    : [];

  if (rawPrizes.length === 0) return [];

  // Hidratar clientName desde GET /tickets/:id cuando GET /prizes no lo incluye
  const missingTicketIds = Array.from(
    new Set(
      rawPrizes
        .filter((p) => !resolveTicketClientName(p) && p?.ticketId != null)
        .map((p) => p.ticketId),
    ),
  );

  const ticketsById = {};
  if (missingTicketIds.length > 0 && missingTicketIds.length <= 80) {
    await Promise.all(
      missingTicketIds.map((tid) =>
        gamesApiRequest({
          backendUrl,
          token,
          path: `/tickets/${tid}`,
        })
          .then((res) => {
            const detail = res?.data?.ticket || res?.data;
            if (detail) {
              ticketsById[String(tid)] = detail;
            }
          })
          .catch(() => null),
      ),
    );
  }

  return rawPrizes.map((p) => {
    const matchedTicket =
      p?.ticketId != null ? ticketsById[String(p.ticketId)] || null : null;
    const clientName =
      resolveTicketClientName(p) || resolveTicketClientName(matchedTicket);
    const ticketCode =
      p.ticketCode || matchedTicket?.code || matchedTicket?.ticketCode || "";
    return {
      ...p,
      ...(clientName ? { clientName } : {}),
      ...(ticketCode ? { ticketCode } : {}),
      drawLabel: drawObj?.label || p.drawLabel || "",
      drawClosesAt: drawObj?.closesAt || p.drawClosesAt || null,
    };
  });
}

/**
 * Consulta los draws consolidados de V1 (legacy) usando el mismo endpoint que HistorialScreen.js:
 *  - GET /api/drawCategory/user/:userId (para hora límite)
 *  - GET /api/draw/consolidated/:desde/:hasta?userId=:userId
 */
export async function fetchLegacyConsolidatedDraws({
  backendUrl,
  userId,
  fromDateStr,
  toDateStr,
}) {
  if (!backendUrl || !userId) return [];
  const base = String(backendUrl).replace(/\/+$/, "");
  const hastaApi = format(addDays(parseISO(toDateStr), 1), "yyyy-MM-dd");

  const categoryMap = {};
  const [catRes, drawsRes] = await Promise.all([
    fetch(`${base}/api/drawCategory/user/${encodeURIComponent(userId)}`).catch(
      () => null,
    ),
    fetch(
      `${base}/api/draw/consolidated/${fromDateStr}/${hastaApi}?userId=${encodeURIComponent(
        userId,
      )}`,
    ),
  ]);

  if (catRes && catRes.ok) {
    try {
      const cats = await catRes.json();
      if (Array.isArray(cats)) {
        cats.forEach((c) => {
          if (c.id && c.limitTime) {
            categoryMap[c.id] = formatHourStr(c.limitTime);
          }
        });
      }
    } catch (_e) {
      // ignorar si falla el parseo de categorías
    }
  }

  if (drawsRes.status === 401 || drawsRes.status === 403) {
    const err = new Error("Sesión inválida o sin permisos.");
    err.status = drawsRes.status;
    err.isAuthError = true;
    throw err;
  }
  if (!drawsRes.ok) {
    throw new Error(
      `Error al obtener sorteos V1 (HTTP ${drawsRes.status})`,
    );
  }

  const dataDraws = await drawsRes.json();
  if (!Array.isArray(dataDraws)) return [];

  const rows = [];
  for (const raw of dataDraws) {
    const draw = new mDraws(raw);
    if (!draw.consolidated || draw.priceNumber == null) continue;

    const amount = Number(draw.getTotalDraw()) || 0;
    const revAmount = Number(draw.getTotalRevDraw()) || 0;
    const price = Number(draw.price) || 0;
    const revPrice = Number(draw.revPrice) || 0;
    const sellerPercent = Number(draw.sellerPercent) || 0;
    const revSellerPercent = Number(draw.revSellerPercent) || 0;

    const totalSold = amount + revAmount;
    const commission =
      amount * (sellerPercent / 100) + revAmount * (revSellerPercent / 100);
    const totalPrizes = price + revPrice;
    const netBalance = totalSold - commission - totalPrizes;

    const consolidatedDateObj = draw.consolidatedDate
      ? new Date(draw.consolidatedDate)
      : draw.date
      ? new Date(draw.date)
      : null;
    const validDate =
      consolidatedDateObj && !Number.isNaN(consolidatedDateObj.getTime())
        ? consolidatedDateObj
        : null;

    const drawDayStr = validDate
      ? format(validDate, "yyyy-MM-dd")
      : fromDateStr;

    const drawDateObj = draw.date ? new Date(draw.date) : validDate;
    const limitHour =
      categoryMap[draw.idDrawCategory] ||
      (drawDateObj && !Number.isNaN(drawDateObj.getTime())
        ? format(drawDateObj, "hh:mm a", { locale: es }).toUpperCase()
        : "");

    const paddedNum = String(parseInt(`${draw.priceNumber}`, 10)).padStart(
      2,
      "0",
    );
    const resultObj = {
      number: paddedNum,
      ...(draw.isPrizeRev ? { ball: "ROJA" } : {}),
    };

    rows.push({
      key: `v1_draw_${draw.id}`,
      rowType: "draw",
      isLegacy: true,
      drawId: draw.id,
      sorteoId: draw.idDrawCategory,
      sorteoName: draw.name || `Sorteo #${draw.idDrawCategory}`,
      gameType: "TIEMPOS_V2",
      drawDay: drawDayStr,
      eventDay: drawDayStr,
      drawAt: null,
      settledAt: draw.consolidatedDate || draw.date || null,
      closesAt: null,
      status: "SETTLED",
      label: limitHour,
      result: resultObj,
      resultSummary: draw.isPrizeRev ? `${paddedNum} • ROJA` : paddedNum,
      sellerPercent,
      ticketsCount: 0,
      totalSold,
      freePlayApplied: 0,
      cashAmount: totalSold,
      commission,
      totalPrizes,
      paidPrizes: 0,
      pendingPrizes: totalPrizes,
      prizesCount: 0,
      hasPrizes: totalPrizes > 0,
      netBalance,
      prizesList: [],
      ticketsList: [],
      sortTs: validDate ? validDate.getTime() : 0,
    });
  }

  return rows;
}

/**
 * Consulta los tickets premiados de un sorteo V1 (legacy) en /api/ticketPrize/draw/:drawId
 * y los normaliza al formato esperado por HistorialTicketsPremiadosV2Modal.
 */
export async function fetchLegacyPrizesForDraw({ backendUrl, token, drawId }) {
  if (!backendUrl || !token || !drawId) return [];
  const base = String(backendUrl).replace(/\/+$/, "");
  const response = await fetch(
    `${base}/api/ticketPrize/draw/${encodeURIComponent(
      drawId,
    )}?token=${encodeURIComponent(token)}`,
    {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "jj-apk-version": getApkVersion(),
      },
    },
  );

  if (response.status === 401 || response.status === 403) {
    const err = new Error("Sesión inválida o sin permisos.");
    err.status = response.status;
    err.isAuthError = true;
    throw err;
  }
  if (!response.ok) {
    throw new Error(`Error al obtener tickets premiados (HTTP ${response.status})`);
  }

  const data = await response.json();
  const list = Array.isArray(data?.data) ? data.data : [];
  return list
    .sort((a, b) => Number(b.ticketId || 0) - Number(a.ticketId || 0))
    .map((t) => {
      const normalPrize = Number(t.normalPrize || 0);
      const revPrize = Number(t.reventadoPrize || 0);
      const components = [];
      if (normalPrize > 0) {
        components.push({ kind: "BASE", amount: normalPrize });
      }
      if (t.isReventado && revPrize > 0) {
        components.push({ kind: "REVENTADO", amount: revPrize });
      }
      return {
        ...t,
        isLegacy: true,
        selection:
          t.winningNumber !== undefined && t.winningNumber !== null
            ? String(parseInt(`${t.winningNumber}`, 10)).padStart(2, "0")
            : "--",
        clientName: t.ticket?.clientName || t.clientName || "",
        components,
      };
    });
}

/**
 * Obtiene y calcula el reporte financiero de HistorialV2 usando:
 *  1) GET /api/v2/games/reports/charges-feed?sellerId=:id&from=:desde&to=:hasta
 *  2) GET /api/v2/games/draws?from=:desde&to=:hasta&status=SETTLED (para los chips de resultado ganador)
 *  3) GET /api/banking/byUser/:userId/:desde/:hasta (movimientos de pago/cobro y cierres con cancelDebt)
 */
export async function fetchFinancialReportForRange({
  backendUrl,
  token,
  fromDateStr,
  toDateStr,
  sorteoId = null,
  catalogSorteos = [],
  userId = null,
  includeBanking = false,
}) {
  const sorteosMap = {};
  (catalogSorteos || []).forEach((s) => {
    sorteosMap[s.id] = s;
  });

  // Igual que Historial V1 (subMonths(hoy, 2)), ampliamos la ventana de consulta hacia atrás
  // (máximo 90 días porque reports.js tiene MAX_RANGE_DAYS = 92) para que el Acumulado y el
  // TOTAL inferior (DEBO / ME DEBEN) arrastren el saldo desde el último cierre (cancelDebt).
  const hoyServer = getServerNow();
  const twoMonthsAgoStr = format(subMonths(hoyServer, 2), "yyyy-MM-dd");
  const windowFromStr =
    includeBanking && fromDateStr > twoMonthsAgoStr
      ? twoMonthsAgoStr
      : fromDateStr;
  const windowToStr = toDateStr;

  const maxDaysMs = 89 * 24 * 60 * 60 * 1000;
  const toMs = parseISO(windowToStr).getTime();
  const fromMs = parseISO(windowFromStr).getTime();
  const safeWindowFromStr =
    !Number.isNaN(toMs) && !Number.isNaN(fromMs) && toMs - fromMs > maxDaysMs
      ? format(new Date(toMs - maxDaysMs), "yyyy-MM-dd")
      : windowFromStr;

  const [chargesRes, drawsRes, bankingResult, legacyDrawsResult] =
    await Promise.all([
      gamesApiRequest({
        backendUrl,
        token,
        path: "/reports/charges-feed",
        query: {
          from: safeWindowFromStr,
          to: windowToStr,
          ...(userId ? { sellerId: userId } : {}),
        },
      }),
      gamesApiRequest({
        backendUrl,
        token,
        path: "/draws",
        query: {
          from: safeWindowFromStr,
          to: windowToStr,
          status: "SETTLED",
          limit: 2000,
          ...(sorteoId ? { sorteoId } : {}),
        },
      }).catch((err) => {
        if (err?.isAuthError || err?.status === 403 || err?.status === 401)
          throw err;
        return { data: { draws: [] } };
      }),
      includeBanking && userId
        ? fetchBankingMovements({
            backendUrl,
            userId,
            fromDateStr: safeWindowFromStr,
            toDateStr: windowToStr,
          })
            .then((movements) => ({ movements, error: null }))
            .catch((err) => {
              console.warn(
                "[v2FinancialCalculator] Error obteniendo banking:",
                err,
              );
              return { movements: [], error: err };
            })
        : Promise.resolve({ movements: [], error: null }),
      includeBanking && userId && !sorteoId
        ? fetchLegacyConsolidatedDraws({
            backendUrl,
            userId,
            fromDateStr: safeWindowFromStr,
            toDateStr: windowToStr,
          })
            .then((rows) => ({ rows, error: null }))
            .catch((err) => {
              if (err?.isAuthError || err?.status === 403 || err?.status === 401)
                throw err;
              console.warn(
                "[v2FinancialCalculator] Error obteniendo draws V1:",
                err,
              );
              return { rows: [], error: err };
            })
        : Promise.resolve({ rows: [], error: null }),
    ]);

  const rawItems = Array.isArray(chargesRes?.data?.items)
    ? chargesRes.data.items
    : [];

  const rawDraws = Array.isArray(drawsRes?.data?.draws)
    ? drawsRes.data.draws
    : [];
  const settledDraws = rawDraws.filter((d) => hasWinningResult(d));
  const drawsById = new Map();
  settledDraws.forEach((d) => {
    if (d?.id != null) drawsById.set(Number(d.id), d);
  });

  // Si algún draw del feed tiene drawDay fuera de la ventana pero fue liquidado en ella,
  // consultamos su resultado puntual con GET /draws/:id.
  if (rawItems.length > 0) {
    const missingDrawIds = Array.from(
      new Set(
        rawItems
          .map((it) => Number(it?.drawId))
          .filter((id) => id > 0 && !drawsById.has(id)),
      ),
    );
    if (missingDrawIds.length > 0 && missingDrawIds.length <= 40) {
      await Promise.all(
        missingDrawIds.map((dId) =>
          gamesApiRequest({
            backendUrl,
            token,
            path: `/draws/${dId}`,
          })
            .then((r) => {
              const d = r?.data?.draw || r?.data;
              if (d && d.id != null && hasWinningResult(d)) {
                drawsById.set(Number(d.id), d);
              }
            })
            .catch(() => null),
        ),
      );
    }
  }

  const allDrawRows = rawItems
    .filter((item) => {
      if (!item) return false;
      if (
        userId &&
        item.sellerId != null &&
        Number(item.sellerId) !== Number(userId)
      ) {
        return false;
      }
      if (
        sorteoId &&
        item.sorteoId != null &&
        Number(item.sorteoId) !== Number(sorteoId)
      ) {
        return false;
      }
      const dId = Number(item.drawId);
      const drawObj = drawsById.get(dId);
      if (drawObj && !hasWinningResult(drawObj)) return false;
      return true;
    })
    .map((item) => {
      const dId = Number(item.drawId);
      const drawObj = drawsById.get(dId) || null;
      const sId = Number(item.sorteoId ?? drawObj?.sorteoId);
      const catSorteo = sorteosMap[sId] || {};

      const sold = Number(item.sold ?? item.totalSold ?? 0) || 0;
      const commission = Number(item.commission ?? 0) || 0;
      const prizesAmt =
        Number(item.prize ?? item.prizes ?? item.totalPrizes ?? 0) || 0;
      const net =
        item.net !== undefined && item.net !== null
          ? Number(item.net) || 0
          : sold - commission - prizesAmt;

      const consolidatedIso =
        item.consolidatedAt ||
        item.settledAt ||
        item.date ||
        drawObj?.settledAt ||
        item.drawAt ||
        drawObj?.drawAt ||
        null;
      const consolidatedDateObj = consolidatedIso
        ? new Date(consolidatedIso)
        : null;
      const validConsolidatedDate =
        consolidatedDateObj && !Number.isNaN(consolidatedDateObj.getTime())
          ? consolidatedDateObj
          : null;

      const drawDayStr =
        item.drawDay ||
        drawObj?.drawDay ||
        (validConsolidatedDate
          ? format(validConsolidatedDate, "yyyy-MM-dd")
          : fromDateStr);
      const eventDayStr = validConsolidatedDate
        ? format(validConsolidatedDate, "yyyy-MM-dd")
        : drawDayStr;

      const sortTs = validConsolidatedDate
        ? validConsolidatedDate.getTime()
        : parseISO(`${drawDayStr}T23:59:59`).getTime();

      return {
        key: `draw_${dId || `${sId}_${drawDayStr}`}`,
        rowType: "draw",
        drawId: dId || null,
        sorteoId: sId,
        sorteoName:
          catSorteo.name ||
          item.sorteoName ||
          drawObj?.label ||
          `Sorteo #${sId}`,
        gameType: catSorteo.gameType || "TIEMPOS_V2",
        drawDay: drawDayStr,
        eventDay: eventDayStr,
        drawAt: item.drawAt || drawObj?.drawAt || null,
        consolidatedAt: item.consolidatedAt || null,
        settledAt: item.settledAt || drawObj?.settledAt || consolidatedIso,
        closesAt: drawObj?.closesAt || null,
        status: drawObj?.status || "SETTLED",
        label: drawObj?.label || item.edition || item.drawLabel || "",
        result: drawObj?.result || null,
        resultSummary: formatResultSummary(drawObj, catSorteo.gameType),
        sellerPercent: getDefaultSellerPercent(catSorteo),
        ticketsCount: Number(item.ticketsCount || 0) || 0,
        totalSold: sold,
        freePlayApplied: 0,
        cashAmount: sold,
        commission,
        totalPrizes: prizesAmt,
        paidPrizes: 0,
        pendingPrizes: prizesAmt,
        prizesCount: prizesAmt > 0 ? Number(item.prizesCount || 0) : 0,
        hasPrizes: prizesAmt > 0,
        netBalance: net,
        prizesList: [],
        ticketsList: [],
        sortTs: Number.isNaN(sortTs) ? 0 : sortTs,
      };
    });

  // Movimientos bancarios y draws consolidados V1 de toda la ventana histórica
  const allLegacyDrawRows = legacyDrawsResult?.rows || [];
  const allMovements = bankingResult?.movements || [];
  const allMovementRows = allMovements.map((m) => ({
    key: `bank_${m.id}`,
    rowType: "movement",
    id: m.id,
    description: m.description,
    referenceNumber: m.referenceNumber,
    date: m.date,
    drawDay: m.localDay,
    eventDay: m.localDay,
    amount: m.amount,
    cancelDebt: m.cancelDebt,
    netBalance: m.cancelDebt ? 0 : Number(m.amount) || 0,
    sortTs: m.date.getTime(),
  }));

  // 1) Ordenar cronológicamente (asc) TODA la ventana histórica y calcular `acumulado` y `totalGlobal`
  //    exactamente igual que HistorialScreen.js (V1):
  //    cuando un movimiento tiene `cancelDebt: true`, el acumulado y el total se reinician en 0.
  const chronologicalAll = [
    ...allDrawRows,
    ...allLegacyDrawRows,
    ...allMovementRows,
  ].sort((a, b) => a.sortTs - b.sortTs);

  let runningAcumulado = 0;
  chronologicalAll.forEach((r) => {
    if (r.rowType === "movement" && r.cancelDebt) {
      r.netBalance = 0;
      runningAcumulado = 0;
      r.acumulado = 0;
    } else {
      runningAcumulado += Number(r.netBalance || 0);
      r.acumulado = Math.round(runningAcumulado);
    }
  });

  const totalAcumuladoGlobal = Math.round(runningAcumulado);

  // 2) Filtrar los elementos que pertenecen al rango de fechas seleccionado por el usuario en la UI
  //    (Hoy / Esta Semana / Mes Actual / Personalizado), manteniendo su `acumulado` arrastrado.
  const isRowInSelectedRange = (r) => {
    if (r.rowType === "movement") {
      return r.drawDay >= fromDateStr && r.drawDay <= toDateStr;
    }
    const dayToCheck = r.drawDay || r.eventDay;
    const eventDay = r.eventDay || r.drawDay;
    return (
      (dayToCheck >= fromDateStr && dayToCheck <= toDateStr) ||
      (eventDay >= fromDateStr && eventDay <= toDateStr)
    );
  };

  const visibleChronological = chronologicalAll.filter(isRowInSelectedRange);
  const rows = [...visibleChronological].reverse();

  // 3) Calcular los 4 KPIs superiores (Venta, Comisión, Premios, Balance) únicamente sobre
  //    los sorteos del periodo filtrado en pantalla (idéntico a Historial V1).
  let grandTotalSold = 0;
  let grandTotalCommission = 0;
  let grandTotalPrizes = 0;
  let grandTotalFreePlays = 0;
  let grandTotalMovements = 0;

  visibleChronological.forEach((r) => {
    if (r.rowType === "draw") {
      grandTotalSold += Number(r.totalSold || 0);
      grandTotalCommission += Number(r.commission || 0);
      grandTotalPrizes += Number(r.totalPrizes || 0);
      grandTotalFreePlays += Number(r.freePlayApplied || 0);
    } else if (r.rowType === "movement" && !r.cancelDebt) {
      grandTotalMovements += Number(r.amount || 0);
    }
  });

  const balanceSorteos = Math.round(
    grandTotalSold - grandTotalCommission - grandTotalPrizes,
  );

  return {
    rows,
    tickets: [],
    prizes: [],
    draws: settledDraws,
    movements: allMovements.filter(
      (m) => m.localDay >= fromDateStr && m.localDay <= toDateStr,
    ),
    bankingError: bankingResult?.error || null,
    totals: {
      ventaTotal: Math.round(grandTotalSold),
      comisionTotal: Math.round(grandTotalCommission),
      premiosTotal: Math.round(grandTotalPrizes),
      freePlayTotal: Math.round(grandTotalFreePlays),
      movimientosTotal: Math.round(grandTotalMovements),
      balanceSorteos,
      balanceNeto: totalAcumuladoGlobal,
    },
  };
}
