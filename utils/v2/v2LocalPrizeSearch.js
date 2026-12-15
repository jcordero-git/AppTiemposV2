/**
 * Utilidades para búsqueda y cálculo local de tiquetes premiados en PremiosV2Screen
 * cuando aún no existe un resultado oficial publicado o /prizes no devuelve resultados.
 * Soporta TIEMPOS_V2, MONAZOS y LOTTO.
 */
import {
  getReventadosExtraConfig,
  getReventadosDrumBalls,
  getDrumBallIdentifier,
  getDrumBallPayout,
  findDrumBall,
  matchColorFamily,
} from "./reventadosDrumUtils";

export { getReventadosExtraConfig };

export function extractTicketLines(ticket) {
  if (!ticket) return [];
  if (Array.isArray(ticket.lines)) return ticket.lines;
  if (Array.isArray(ticket.plays)) return ticket.plays;
  if (Array.isArray(ticket.ticket?.lines)) return ticket.ticket.lines;
  if (Array.isArray(ticket.ticket?.plays)) return ticket.ticket.plays;
  return [];
}

export function filterTicketsForDrawIds(tickets = [], targetDrawIds = []) {
  if (!Array.isArray(tickets) || tickets.length === 0) return [];
  const validSold = tickets.filter(
    (t) =>
      (!t.queueStatus || t.queueStatus === "FNS") &&
      Number(t.status) === 201,
  );
  if (!Array.isArray(targetDrawIds) || targetDrawIds.length === 0) {
    return validSold;
  }

  const targetNumSet = new Set(targetDrawIds.map((id) => Number(id)));

  return validSold.filter((ticket) => {
    if (ticket.drawId != null && targetNumSet.has(Number(ticket.drawId))) return true;
    if (ticket.draw_id != null && targetNumSet.has(Number(ticket.draw_id))) return true;
    if (ticket.draw?.id != null && targetNumSet.has(Number(ticket.draw.id))) return true;

    if (
      Array.isArray(ticket.drawIds) &&
      ticket.drawIds.some((id) => targetNumSet.has(Number(id)))
    ) {
      return true;
    }
    if (
      Array.isArray(ticket.coveredDrawIds) &&
      ticket.coveredDrawIds.some((id) => targetNumSet.has(Number(id)))
    ) {
      return true;
    }
    if (
      Array.isArray(ticket.draws) &&
      ticket.draws.some((d) => targetNumSet.has(Number(d?.id ?? d)))
    ) {
      return true;
    }
    if (
      Array.isArray(ticket.coveredDraws) &&
      ticket.coveredDraws.some((d) => targetNumSet.has(Number(d?.id ?? d)))
    ) {
      return true;
    }

    const lines = extractTicketLines(ticket);
    if (lines.length > 0) {
      return lines.some((l) => {
        const lid = l?.drawId ?? l?.draw_id ?? l?.draw?.id;
        return lid != null && targetNumSet.has(Number(lid));
      });
    }

    return false;
  });
}

export function hasReventadosSupport(sorteo) {
  if (!sorteo) return false;
  if (sorteo.gameType && sorteo.gameType !== "TIEMPOS_V2") return false;
  if (getReventadosExtraConfig(sorteo)) return true;
  if (sorteo.sellerRates?.REVENTADOS || sorteo.sellerRates?.REVENTADO) return true;
  return Boolean(sorteo.useReventado);
}

export function getAvailableRevBalls(sorteo) {
  if (!hasReventadosSupport(sorteo)) return ["BLANCA"];
  const drum = getReventadosDrumBalls(sorteo);
  if (drum.length === 0) return ["BLANCA", "ROJA"];

  const balls = [];
  let whiteId = null;

  drum.forEach((b) => {
    const id = getDrumBallIdentifier(b);
    if (!id || balls.includes(id)) return;
    const fam = matchColorFamily(b);
    if (!whiteId && (fam?.key === "BLANCA" || getDrumBallPayout(b) === 0)) {
      whiteId = id;
    } else {
      balls.push(id);
    }
  });

  if (whiteId) {
    return [whiteId, ...balls];
  }
  return ["BLANCA", ...balls];
}

function resolvePayoutRate(sorteo, betCode, fallback = 0) {
  const upper = String(betCode || "").trim().toUpperCase();
  const sellerRates = sorteo?.sellerRates || {};
  const rateObj = sellerRates[upper] || {};
  const betTypeObj =
    (sorteo?.betTypes || []).find(
      (b) => String(b.code || "").trim().toUpperCase() === upper,
    ) || {};

  const val =
    rateObj.payout ??
    rateObj.payoutMultiplier ??
    betTypeObj.payout ??
    betTypeObj.payoutMultiplier;
  if (typeof val === "number" && val > 0) return val;
  return fallback;
}

function resolveReventadosBallMultiplier(sorteo, revBall = "BLANCA") {
  const ballUpper = String(revBall || "BLANCA").trim().toUpperCase();
  if (!ballUpper || ballUpper === "BLANCA" || ballUpper === "WHITE") return 0;

  const extra = getReventadosExtraConfig(sorteo);
  const drum = getReventadosDrumBalls(sorteo);

  if (drum.length > 0) {
    const matched = findDrumBall(drum, revBall);
    if (matched) {
      return getDrumBallPayout(matched);
    }
  }

  if (ballUpper.includes("GRIS") || ballUpper.includes("GRAY")) {
    return 80;
  }

  return (
    Number(
      sorteo?.sellerRates?.REVENTADOS?.payout ??
        sorteo?.sellerRates?.REVENTADO?.payout ??
        extra?.payout ??
        extra?.multiplier ??
        sorteo?.userValues?.revPrizeTimes ??
        sorteo?.revPrizeTimes ??
        200,
    ) || 200
  );
}

function sortChars(str) {
  return String(str || "").split("").sort().join("");
}

function formatSelectionText(sel) {
  if (Array.isArray(sel)) {
    return sel.map((n) => String(n).padStart(2, "0")).join("-");
  }
  return String(sel ?? "").trim();
}

function evaluateTiemposLine(line, target2, sorteo, revBall) {
  const bt = String(line.betType || line.playType || "EXACTO")
    .trim()
    .toUpperCase();
  const selRaw = formatSelectionText(line.selection ?? line.numero ?? "");
  if (!selRaw) return null;

  const baseAmt = Number(line.amount ?? line.monto ?? 0);
  const revAmt = Number(
    line.reventadosAmount ??
      line.montoReventado ??
      line.extras?.reventadosAmount ??
      (bt === "REVENTADOS" || bt === "REVENTADO" ? baseAmt : 0),
  );
  const megaAmt = Number(
    line.megaAmount ??
      line.montoMega ??
      line.extras?.megaAmount ??
      (bt === "MEGA" || bt === "MEGA_REVENTADOS" ? baseAmt : 0),
  );
  const megaSelRaw = String(
    line.megaNumber ?? line.megaSelection ?? line.extras?.megaNumber ?? selRaw,
  )
    .replace(/[^0-9]/g, "")
    .padStart(2, "0");

  const exactoMult = resolvePayoutRate(
    sorteo,
    "EXACTO",
    Number(sorteo?.userValues?.prizeTimes ?? sorteo?.prizeTimes ?? 90) || 90,
  );
  const reversibleMult = resolvePayoutRate(
    sorteo,
    "REVERSIBLE",
    Math.round(exactoMult / 2),
  );
  const primeroMult = resolvePayoutRate(sorteo, "PRIMERO", 10);
  const terminacionMult = resolvePayoutRate(sorteo, "TERMINACION", 10);
  const revMult = resolveReventadosBallMultiplier(sorteo, revBall);

  const components = [];
  let displaySel = selRaw;
  let basePrize = 0;

  if (bt === "EXACTO") {
    const selPad = selRaw.replace(/[^0-9]/g, "").padStart(2, "0");
    displaySel = selPad;
    if (selPad === target2) {
      basePrize = baseAmt * exactoMult;
      components.push({
        kind: "EXACTO",
        betAmount: baseAmt,
        multiplier: exactoMult,
        prizeAmount: basePrize,
      });
      if (revAmt > 0 && revMult > 0) {
        const revPrize = revAmt * revMult;
        components.push({
          kind: "REVENTADOS",
          betAmount: revAmt,
          multiplier: revMult,
          prizeAmount: revPrize,
        });
      }
    }
    if (megaAmt > 0 && megaSelRaw === target2 && revMult > 0) {
      const megaMult = resolvePayoutRate(sorteo, "MEGA", revMult);
      const megaPrize = megaAmt * megaMult;
      if (megaPrize > 0) {
        components.push({
          kind: "MEGA",
          betAmount: megaAmt,
          multiplier: megaMult,
          prizeAmount: megaPrize,
        });
      }
    }
  } else if (bt === "REVERSIBLE") {
    const selPad = selRaw.replace(/[^0-9]/g, "").padStart(2, "0");
    const revPad = `${selPad[1] || "0"}${selPad[0] || "0"}`;
    displaySel = selPad;
    if (selPad === target2 || revPad === target2) {
      basePrize = baseAmt * reversibleMult;
      components.push({
        kind: "REVERSIBLE",
        betAmount: baseAmt,
        multiplier: reversibleMult,
        prizeAmount: basePrize,
      });
    }
  } else if (bt === "PRIMERO") {
    const digit = selRaw.replace(/[^0-9]/g, "").slice(-1);
    displaySel = digit;
    if (digit && digit === target2[0]) {
      basePrize = baseAmt * primeroMult;
      components.push({
        kind: "PRIMERO",
        betAmount: baseAmt,
        multiplier: primeroMult,
        prizeAmount: basePrize,
      });
    }
  } else if (bt === "TERMINACION") {
    const digit = selRaw.replace(/[^0-9]/g, "").slice(-1);
    displaySel = digit;
    if (digit && digit === target2[1]) {
      basePrize = baseAmt * terminacionMult;
      components.push({
        kind: "TERMINACION",
        betAmount: baseAmt,
        multiplier: terminacionMult,
        prizeAmount: basePrize,
      });
    }
  } else if (bt === "REVENTADOS" || bt === "REVENTADO") {
    const selPad = selRaw.replace(/[^0-9]/g, "").padStart(2, "0");
    displaySel = selPad;
    if (selPad === target2 && revMult > 0) {
      const revPrize = revAmt * revMult;
      components.push({
        kind: "REVENTADOS",
        betAmount: revAmt,
        multiplier: revMult,
        prizeAmount: revPrize,
      });
    }
  } else if (bt === "MEGA" || bt === "MEGA_REVENTADOS") {
    const selPad = selRaw.replace(/[^0-9]/g, "").padStart(2, "0");
    displaySel = selPad;
    if (selPad === target2 && revMult > 0) {
      const megaMult = resolvePayoutRate(sorteo, "MEGA", revMult);
      const megaPrize = megaAmt * megaMult;
      components.push({
        kind: "MEGA",
        betAmount: megaAmt,
        multiplier: megaMult,
        prizeAmount: megaPrize,
      });
    }
  }

  if (components.length === 0) return null;
  const totalPrize = components.reduce(
    (acc, c) => acc + Number(c.prizeAmount || 0),
    0,
  );
  if (totalPrize <= 0) return null;

  return {
    betType: bt,
    selection: displaySel,
    winningNumber: target2,
    normalPrize: basePrize,
    totalPrize,
    components,
  };
}

function evaluateMonazosLine(line, target3, sorteo) {
  const bt = String(line.betType || line.playType || "ORDEN")
    .trim()
    .toUpperCase();
  const selRaw = formatSelectionText(line.selection ?? line.numero ?? "");
  const selDigits = selRaw.replace(/[^0-9]/g, "").padStart(3, "0").slice(0, 3);
  if (selDigits.length !== 3) return null;

  const baseAmt = Number(line.amount ?? line.monto ?? 0);
  const rateObj = sorteo?.sellerRates?.[bt] || {};
  const ordenMult = Number(
    rateObj.payoutOrden ?? rateObj.ordenPayout ?? rateObj.payout ?? 600,
  );
  const desordenMult = Number(
    rateObj.payoutDesorden ?? rateObj.desordenPayout ?? rateObj.payout ?? 100,
  );
  const ult2Mult = Number(
    rateObj.payoutUltimos ?? rateObj.ult2Payout ?? 15,
  );

  const isExact = selDigits === target3;
  const isPerm = sortChars(selDigits) === sortChars(target3);
  const isLast2 = selDigits.slice(1) === target3.slice(1);

  const components = [];
  if (bt === "ORDEN" && isExact) {
    components.push({
      kind: "ORDEN",
      betAmount: baseAmt,
      multiplier: ordenMult,
      prizeAmount: baseAmt * ordenMult,
    });
  } else if (bt === "DESORDEN" && isPerm) {
    components.push({
      kind: "DESORDEN",
      betAmount: baseAmt,
      multiplier: desordenMult,
      prizeAmount: baseAmt * desordenMult,
    });
  } else if (bt === "COMBO_ORDEN_DESORDEN") {
    if (isExact) {
      components.push({
        kind: "ORDEN",
        betAmount: baseAmt,
        multiplier: ordenMult,
        prizeAmount: baseAmt * ordenMult,
      });
    } else if (isPerm) {
      components.push({
        kind: "DESORDEN",
        betAmount: baseAmt,
        multiplier: desordenMult,
        prizeAmount: baseAmt * desordenMult,
      });
    }
  } else if (
    bt === "COMBO_ORDEN_ULT2" ||
    bt === "COMBO_ORDEN_ULTIMOS2" ||
    bt === "COMBO_ORDEN_ULTIMOS_DOS"
  ) {
    if (isExact) {
      components.push({
        kind: "ORDEN",
        betAmount: baseAmt,
        multiplier: ordenMult,
        prizeAmount: baseAmt * ordenMult,
      });
    } else if (isLast2) {
      components.push({
        kind: "ÚLTIMOS 2",
        betAmount: baseAmt,
        multiplier: ult2Mult,
        prizeAmount: baseAmt * ult2Mult,
      });
    }
  }

  if (components.length === 0) return null;
  const totalPrize = components.reduce(
    (acc, c) => acc + Number(c.prizeAmount || 0),
    0,
  );
  if (totalPrize <= 0) return null;

  return {
    betType: bt,
    selection: `${selDigits[0]}-${selDigits[1]}-${selDigits[2]}`,
    winningNumber: `${target3[0]}-${target3[1]}-${target3[2]}`,
    normalPrize: totalPrize,
    totalPrize,
    components,
  };
}

function evaluateLottoLine(line, queryNums) {
  const bt = String(line.betType || line.playType || "REGULAR")
    .trim()
    .toUpperCase();
  const rawSel = line.selection ?? line.numero;
  const lineNums = Array.isArray(rawSel)
    ? rawSel.map((n) => String(parseInt(n, 10)).padStart(2, "0"))
    : String(rawSel || "")
        .match(/\d+/g)
        ?.map((n) => String(parseInt(n, 10)).padStart(2, "0")) || [];

  if (lineNums.length === 0) return null;
  const hits = queryNums.filter((qn) => lineNums.includes(qn));
  const requiredHits = queryNums.length >= 5 ? 2 : queryNums.length;
  if (hits.length < requiredHits) return null;

  const baseAmt = Number(line.amount ?? line.monto ?? 600);
  return {
    betType: bt,
    selection: lineNums.join("-"),
    winningNumber: hits.join("-"),
    normalPrize: 0,
    totalPrize: 0,
    components: [
      {
        kind: `ACIERTO (${hits.length}/${lineNums.length})`,
        betAmount: baseAmt,
        multiplier: "",
        prizeAmount: 0,
      },
    ],
  };
}

/**
 * Busca y calcula premios localmente sobre los tiquetes vendidos de la edición activa
 * cuando el usuario digita un número en el buscador.
 */
export function findLocalPrizesForQuery({
  tickets = [],
  query = "",
  sorteo = null,
  targetDrawIds = [],
  revBall = "BLANCA",
}) {
  const raw = String(query || "").trim();
  if (!raw || !Array.isArray(tickets) || tickets.length === 0) return [];

  const gameType = sorteo?.gameType || "TIEMPOS_V2";
  const editionTickets = filterTicketsForDrawIds(tickets, targetDrawIds);
  if (editionTickets.length === 0) return [];

  const targetNumSet = new Set(
    (targetDrawIds || []).map((id) => Number(id)),
  );

  let mode = null;
  let targetValue = null;

  if (gameType === "TIEMPOS_V2") {
    const cleaned = raw.replace(/^#/, "").trim();
    if (/^\d{2}$/.test(cleaned)) {
      mode = "TIEMPOS_V2";
      targetValue = cleaned;
    }
  } else if (gameType === "MONAZOS") {
    const cleaned = raw.replace(/[\s-]+/g, "");
    if (/^\d{3}$/.test(cleaned)) {
      mode = "MONAZOS";
      targetValue = cleaned;
    }
  } else if (gameType === "LOTTO") {
    const nums = (raw.match(/\d+/g) || [])
      .map((n) => parseInt(n, 10))
      .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 40)
      .map((n) => String(n).padStart(2, "0"));
    if (nums.length > 0) {
      mode = "LOTTO";
      targetValue = Array.from(new Set(nums));
    }
  }

  if (!mode || !targetValue) return [];

  const results = [];

  editionTickets.forEach((ticket) => {
    const lines = extractTicketLines(ticket);
    lines.forEach((line, lineIdx) => {
      const lineDrawId = line?.drawId ?? line?.draw_id ?? line?.draw?.id;
      if (lineDrawId != null && targetNumSet.size > 0) {
        if (!targetNumSet.has(Number(lineDrawId))) return;
      }

      let evalRes = null;
      if (mode === "TIEMPOS_V2") {
        evalRes = evaluateTiemposLine(line, targetValue, sorteo, revBall);
      } else if (mode === "MONAZOS") {
        evalRes = evaluateMonazosLine(line, targetValue, sorteo);
      } else if (mode === "LOTTO") {
        evalRes = evaluateLottoLine(line, targetValue);
      }

      if (!evalRes) return;

      results.push({
        id: `local-${ticket.id}-${lineIdx}`,
        ticketId: ticket.id,
        ticketCode: ticket.code || ticket.ticketCode || "",
        drawId:
          lineDrawId ??
          ticket.drawId ??
          ticket.draw_id ??
          ticket.draw?.id ??
          ticket.drawIds?.[0] ??
          null,
        clientName:
          ticket.clientName || ticket.ticket?.clientName || "Sin nombre",
        betType: evalRes.betType,
        selection: evalRes.selection,
        winningNumber: evalRes.winningNumber,
        normalPrize: evalRes.normalPrize,
        totalPrize: evalRes.totalPrize,
        components: evalRes.components,
        isPaid: false,
        superseded: false,
        isLocalMatch: true,
        createdAt: ticket.createdAt,
      });
    });
  });

  return results.sort((a, b) => Number(b.ticketId || 0) - Number(a.ticketId || 0));
}
