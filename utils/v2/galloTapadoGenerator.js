import { formatLottoBalls, hasAllDistinctDigits } from "./v2Combinatorics.js";

/**
 * Fisher-Yates shuffle (no muta el arreglo original).
 */
export function shuffleArray(list = []) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Determina si un tiquete vendido debe contabilizarse (excluye anulados 202, rechazados RJT y pendientes).
 */
export function isValidSoldTicket(ticket) {
  if (!ticket) return false;
  const st = Number(ticket.status);
  if (st === 202 || st === 403 || st === 422) return false;
  if (ticket.queueStatus && ticket.queueStatus !== "FNS") return false;
  return st === 201 || !ticket.status;
}

/**
 * Extrae las líneas válidas de un tiquete filtrando por drawIds activos si corresponde.
 */
export function extractTicketLines(ticket, activeDrawIds = []) {
  const rawLines = Array.isArray(ticket?.lines)
    ? ticket.lines
    : Array.isArray(ticket?.plays)
      ? ticket.plays
      : Array.isArray(ticket?.ticket?.lines)
        ? ticket.ticket.lines
        : Array.isArray(ticket?.ticket?.plays)
          ? ticket.ticket.plays
          : [];

  if (!Array.isArray(activeDrawIds) || activeDrawIds.length === 0) {
    return rawLines;
  }

  const drawSet = new Set(activeDrawIds.map((id) => String(id)));
  const hasDrawIdOnLines = rawLines.some(
    (l) => (l?.drawId ?? l?.draw_id ?? l?.draw?.id) != null,
  );
  if (!hasDrawIdOnLines) return rawLines;

  return rawLines.filter((l) => {
    const lid = l?.drawId ?? l?.draw_id ?? l?.draw?.id;
    return lid == null || drawSet.has(String(lid));
  });
}

export function normalizeTiemposTwoDigit(sel) {
  if (Array.isArray(sel)) sel = sel[0];
  if (sel === null || sel === undefined) return null;
  const clean = String(sel).replace(/[^0-9]/g, "");
  if (!clean) return null;
  const num = parseInt(clean, 10);
  if (Number.isNaN(num) || num < 0 || num > 99) return null;
  return String(num).padStart(2, "0");
}

export function normalizeTiemposSingleDigit(sel) {
  if (Array.isArray(sel)) sel = sel[0];
  if (sel === null || sel === undefined) return null;
  const clean = String(sel).replace(/[^0-9]/g, "");
  if (!clean) return null;
  const num = parseInt(clean.slice(-1), 10);
  if (Number.isNaN(num) || num < 0 || num > 9) return null;
  return String(num);
}

export function normalizeMonazosSelection(sel) {
  let digits = "";
  if (Array.isArray(sel)) {
    digits = sel.map((d) => String(d).replace(/[^0-9]/g, "")).join("");
  } else if (sel !== null && sel !== undefined) {
    digits = String(sel).replace(/[^0-9]/g, "");
  }
  if (digits.length === 0 || digits.length > 3) return null;
  const padded = digits.padStart(3, "0");
  return `${padded[0]}-${padded[1]}-${padded[2]}`;
}

export function normalizeLottoBalls(sel, minBall = 0, maxBall = 40) {
  const nums = Array.isArray(sel)
    ? sel
    : String(sel || "")
        .split(/[^0-9]+/)
        .filter(Boolean);
  return formatLottoBalls(
    nums.filter((n) => {
      const val = parseInt(String(n), 10);
      return !Number.isNaN(val) && val >= minBall && val <= maxBall;
    }),
  );
}

export function normalizeSelectionForGame(
  sel,
  gameType = "TIEMPOS_V2",
  betType = "EXACTO",
) {
  if (sel === null || sel === undefined || sel === "") return "";
  const bt = String(betType || "").toUpperCase();
  if (gameType === "LOTTO" || bt === "REGULAR" || bt === "LOTTO") {
    return normalizeLottoBalls(sel).join("-");
  }
  if (gameType === "MONAZOS") {
    return normalizeMonazosSelection(sel) || String(sel).trim();
  }
  if (bt === "PRIMERO" || bt === "TERMINACION") {
    return normalizeTiemposSingleDigit(sel) || String(sel).trim();
  }
  return normalizeTiemposTwoDigit(sel) || String(sel).trim();
}

function getTwoDigitReverse(twoDigitStr) {
  if (!twoDigitStr || twoDigitStr.length !== 2) return twoDigitStr;
  return `${twoDigitStr[1]}${twoDigitStr[0]}`;
}

function getMonazosSortedKey(tripleStr) {
  return String(tripleStr || "")
    .replace(/[^0-9]/g, "")
    .split("")
    .sort()
    .join("");
}

function getDistinctPermutations3(tripleStr) {
  const digits = String(tripleStr || "").replace(/[^0-9]/g, "");
  if (digits.length !== 3) return [tripleStr];
  const [a, b, c] = digits.split("");
  const perms = [
    `${a}-${b}-${c}`,
    `${a}-${c}-${b}`,
    `${b}-${a}-${c}`,
    `${b}-${c}-${a}`,
    `${c}-${a}-${b}`,
    `${c}-${b}-${a}`,
  ];
  return Array.from(new Set(perms));
}

/**
 * Ordena candidatos priorizando los de menor venta acumulada y mezclando
 * aleatoriamente los números empatados dentro de cada nivel de venta.
 */
export function buildPrioritizedCandidateOrder(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => a[1] - b[1]);

  const result = [];
  let i = 0;
  while (i < sorted.length) {
    const tierAmt = sorted[i][1];
    const tier = [];
    while (i < sorted.length && sorted[i][1] === tierAmt) {
      tier.push(sorted[i][0]);
      i++;
    }
    result.push(...shuffleArray(tier));
  }
  return result;
}

/**
 * Verifica si un candidato cumple con las reglas de /limits/status para los sorteos activos,
 * considerando lo que ya está acumulado en el carrito actual.
 */
export function isCandidateAllowedByLimits({
  selection,
  betType,
  amount = 0,
  reventadosAmount = 0,
  megaAmount = 0,
  megaSelection = null,
  currentCartItems = [],
  limitRulesByDraw = [],
  gameType = "TIEMPOS_V2",
}) {
  if (!Array.isArray(limitRulesByDraw) || limitRulesByDraw.length === 0) {
    return true;
  }

  const bt = String(betType || "EXACTO").toUpperCase();
  const normSel = normalizeSelectionForGame(selection, gameType, bt);
  const normMegaSel = megaSelection
    ? normalizeSelectionForGame(megaSelection, gameType, bt)
    : normSel;
  const revNormSel =
    gameType === "TIEMPOS_V2" && bt === "REVERSIBLE"
      ? getTwoDigitReverse(normSel)
      : null;

  for (const rules of limitRulesByDraw) {
    if (!Array.isArray(rules) || rules.length === 0) continue;

    for (const rule of rules) {
      const limit = Number(rule?.limit || 0);
      if (limit <= 0) continue;

      const available =
        rule.available !== undefined
          ? Number(rule.available)
          : Math.max(0, limit - Number(rule.sold || 0));

      const ruleBt = String(rule.betType || "ALL").toUpperCase();
      const ruleNumRaw = String(rule.number ?? rule.selection ?? "").trim();
      const isRuleAllNum = ruleNumRaw.toUpperCase() === "ALL";
      const ruleNormNum = isRuleAllNum
        ? "ALL"
        : normalizeSelectionForGame(
            ruleNumRaw,
            gameType,
            ruleBt === "ALL" ? bt : ruleBt,
          );

      // 1. Validar jugada base
      const matchesBaseBt =
        ruleBt === "ALL" ||
        ruleBt === bt ||
        (bt === "REVERSIBLE" && ruleBt === "EXACTO");

      if (matchesBaseBt && Number(amount) > 0) {
        if (isRuleAllNum) {
          const cartSum = currentCartItems
            .filter(
              (it) =>
                it.selection &&
                (ruleBt === "ALL" ||
                  String(it.betType || "").toUpperCase() === ruleBt),
            )
            .reduce((acc, it) => acc + Number(it.amount || 0), 0);
          if (cartSum + Number(amount) > available) return false;
        } else if (
          ruleNormNum === normSel ||
          (revNormSel && ruleNormNum === revNormSel)
        ) {
          const cartSum = currentCartItems
            .filter((it) => {
              if (!it.selection) return false;
              const itNorm = normalizeSelectionForGame(
                it.selection,
                gameType,
                it.betType,
              );
              const itBt = String(it.betType || "").toUpperCase();
              const btMatch =
                ruleBt === "ALL" ||
                itBt === ruleBt ||
                (itBt === "REVERSIBLE" && ruleBt === "EXACTO");
              return btMatch && itNorm === ruleNormNum;
            })
            .reduce((acc, it) => acc + Number(it.amount || 0), 0);
          if (cartSum + Number(amount) > available) return false;
        }
      }

      // 2. Validar extra Reventados
      if (
        Number(reventadosAmount) > 0 &&
        (ruleBt === "REVENTADOS" || ruleBt === "REVENTADO")
      ) {
        if (isRuleAllNum) {
          const cartRevSum = currentCartItems.reduce(
            (acc, it) => acc + Number(it.reventadosAmount || 0),
            0,
          );
          if (cartRevSum + Number(reventadosAmount) > available) return false;
        } else if (ruleNormNum === normSel) {
          const cartRevSum = currentCartItems
            .filter(
              (it) =>
                it.selection &&
                normalizeSelectionForGame(
                  it.selection,
                  gameType,
                  it.betType,
                ) === ruleNormNum,
            )
            .reduce((acc, it) => acc + Number(it.reventadosAmount || 0), 0);
          if (cartRevSum + Number(reventadosAmount) > available) return false;
        }
      }

      // 3. Validar extra Mega
      if (
        Number(megaAmount) > 0 &&
        (ruleBt === "MEGA" || ruleBt === "MEGA_REVENTADOS")
      ) {
        if (isRuleAllNum) {
          const cartMegaSum = currentCartItems.reduce(
            (acc, it) => acc + Number(it.megaAmount || 0),
            0,
          );
          if (cartMegaSum + Number(megaAmount) > available) return false;
        } else if (ruleNormNum === normMegaSel) {
          const cartMegaSum = currentCartItems
            .filter((it) => {
              const mSel = it.megaSelection || it.selection;
              return (
                mSel &&
                normalizeSelectionForGame(mSel, gameType, it.betType) ===
                  ruleNormNum
              );
            })
            .reduce((acc, it) => acc + Number(it.megaAmount || 0), 0);
          if (cartMegaSum + Number(megaAmount) > available) return false;
        }
      }
    }
  }

  return true;
}

/**
 * Construye el mapa de ventas acumuladas por número para TIEMPOS_V2 (00-99 o 0-9).
 */
function buildTiemposSalesMap(
  soldTickets,
  activeDrawIds,
  isSingleDigit,
  targetBetType,
) {
  const salesMap = {};
  if (isSingleDigit) {
    for (let i = 0; i <= 9; i++) {
      salesMap[String(i)] = 0;
    }
  } else {
    for (let i = 0; i <= 99; i++) {
      salesMap[String(i).padStart(2, "0")] = 0;
    }
  }

  const targetBt = String(targetBetType || "EXACTO").toUpperCase();

  soldTickets.filter(isValidSoldTicket).forEach((ticket) => {
    const lines = extractTicketLines(ticket, activeDrawIds);
    lines.forEach((line) => {
      const bt = String(
        line.betType || line.playType || "EXACTO",
      ).toUpperCase();
      const baseAmt = Number(line.amount ?? line.monto ?? 0);
      const revAmt = Number(
        line.reventadosAmount ??
          line.montoReventado ??
          line.extras?.reventadosAmount ??
          0,
      );
      const megaAmt = Number(
        line.megaAmount ?? line.montoMega ?? line.extras?.megaAmount ?? 0,
      );
      const multiAmt = Number(
        line.multiplierAmount ?? line.extras?.multiplierAmount ?? 0,
      );

      if (isSingleDigit) {
        if (bt !== targetBt) return;
        const digit = normalizeTiemposSingleDigit(
          line.selection ?? line.numero,
        );
        if (digit !== null && salesMap[digit] !== undefined) {
          salesMap[digit] += baseAmt;
        }
        return;
      }

      // 2 dígitos (00-99)
      if (bt === "PRIMERO" || bt === "TERMINACION") return;

      const num = normalizeTiemposTwoDigit(line.selection ?? line.numero);
      if (num === null || salesMap[num] === undefined) return;

      if (bt === "REVERSIBLE") {
        const rev = getTwoDigitReverse(num);
        salesMap[num] += baseAmt;
        if (rev !== num && salesMap[rev] !== undefined) {
          salesMap[rev] += baseAmt;
        }
      } else {
        const isStandaloneMega = bt === "MEGA" || bt === "MEGA_REVENTADOS";
        if (isStandaloneMega) {
          salesMap[num] += baseAmt;
        } else {
          salesMap[num] += baseAmt + revAmt + multiAmt;
          if (megaAmt > 0) {
            const megaNum = normalizeTiemposTwoDigit(
              line.megaNumber || line.megaSelection || num,
            );
            if (megaNum && salesMap[megaNum] !== undefined) {
              salesMap[megaNum] += megaAmt;
            }
          }
        }
      }
    });
  });

  return salesMap;
}

/**
 * Construye el mapa de ventas acumuladas por triple para MONAZOS (0-0-0 .. 9-9-9).
 */
function buildMonazosSalesMap(
  soldTickets,
  activeDrawIds,
  requiresDistinct = false,
) {
  const salesMap = {};
  for (let i = 0; i <= 999; i++) {
    const p = String(i).padStart(3, "0");
    if (requiresDistinct && !hasAllDistinctDigits(p)) continue;
    salesMap[`${p[0]}-${p[1]}-${p[2]}`] = 0;
  }

  soldTickets.filter(isValidSoldTicket).forEach((ticket) => {
    const lines = extractTicketLines(ticket, activeDrawIds);
    lines.forEach((line) => {
      const bt = String(line.betType || line.playType || "ORDEN").toUpperCase();
      const amt = Number(line.amount ?? line.monto ?? 0);
      const norm = normalizeMonazosSelection(line.selection ?? line.numero);
      if (!norm) return;

      if (bt === "DESORDEN" || bt === "COMBO_ORDEN_DESORDEN") {
        const perms = getDistinctPermutations3(norm);
        const share = perms.length > 0 ? amt / perms.length : amt;
        perms.forEach((p) => {
          if (salesMap[p] !== undefined) salesMap[p] += share;
        });
      } else if (salesMap[norm] !== undefined) {
        salesMap[norm] += amt;
      }
    });
  });

  return salesMap;
}

/**
 * Construye el mapa de frecuencia/monto por bolita para LOTTO (00..40).
 */
function buildLottoBallCounts(
  soldTickets,
  activeDrawIds,
  currentCartItems,
  minBall = 0,
  maxBall = 40,
) {
  const ballCounts = {};
  for (let b = minBall; b <= maxBall; b++) {
    ballCounts[String(b).padStart(2, "0")] = 0;
  }

  soldTickets.filter(isValidSoldTicket).forEach((ticket) => {
    const lines = extractTicketLines(ticket, activeDrawIds);
    lines.forEach((line) => {
      const balls = normalizeLottoBalls(
        line.selection ?? line.numero,
        minBall,
        maxBall,
      );
      balls.forEach((b) => {
        if (ballCounts[b] !== undefined) {
          ballCounts[b] += 1;
        }
      });
    });
  });

  // Considerar también las bolitas ya presentes en el carrito actual para diversificar
  currentCartItems.forEach((it) => {
    if (!it?.selection) return;
    const balls = normalizeLottoBalls(it.selection, minBall, maxBall);
    balls.forEach((b) => {
      if (ballCounts[b] !== undefined) {
        ballCounts[b] += 1;
      }
    });
  });

  return ballCounts;
}

/**
 * Genera selecciones de Gallo Tapado para un lote de jugadas pendientes,
 * priorizando los números/combinaciones/bolitas con menos jugadas y respetando
 * restricciones y duplicados en el carrito actual.
 */
export function generateGalloTapadoSelections({
  sorteo,
  galloItems = [],
  currentCartItems = [],
  soldTickets = [],
  activeDrawIds = [],
  limitRulesByDraw = [],
  excludedByKey = {},
  globalExcluded = new Set(),
}) {
  const resolvedMap = {};
  const failedKeys = [];
  let reason = "";

  if (!sorteo || galloItems.length === 0) {
    return { resolvedMap, failedKeys, reason };
  }

  const gameType = sorteo.gameType || "TIEMPOS_V2";
  const betTypes = Array.isArray(sorteo.betTypes) ? sorteo.betTypes : [];

  // Copia local del carrito incluyendo jugadas ya resueltas para validar acumulados y duplicados
  const workingCart = currentCartItems.filter((it) => Boolean(it?.selection));

  if (gameType === "LOTTO") {
    const lottoBet =
      betTypes.find((b) => b.code === "REGULAR" || b.code === "LOTTO") ||
      betTypes[0] ||
      null;
    const minBall = Number(lottoBet?.selection?.min ?? 0);
    const maxBall = Number(lottoBet?.selection?.max ?? 40);
    const requiredCount = Number(lottoBet?.selection?.count ?? 5);

    const ballCounts = buildLottoBallCounts(
      soldTickets,
      activeDrawIds,
      workingCart,
      minBall,
      maxBall,
    );

    const usedCombos = new Set(
      workingCart
        .map((it) =>
          normalizeLottoBalls(it.selection, minBall, maxBall).join("-"),
        )
        .filter(Boolean),
    );

    galloItems.forEach((item) => {
      const itemExcluded = new Set([
        ...(globalExcluded || []),
        ...(excludedByKey[item.key] || []),
      ]);

      let chosenCombo = null;

      for (let attempt = 0; attempt < 30; attempt++) {
        // Ordenar bolitas por menor cantidad de jugadas (con mezcla aleatoria dentro de cada nivel)
        const orderedBalls = buildPrioritizedCandidateOrder(
          Object.entries(ballCounts),
        );

        // Si en los primeros intentos se repitió el combo exacto, ampliar ligeramente el pool de mezcla
        const poolSize =
          attempt < 10
            ? requiredCount
            : Math.min(orderedBalls.length, requiredCount + (attempt - 8));
        const pool = shuffleArray(orderedBalls.slice(0, poolSize));
        const pickedBalls = formatLottoBalls(pool.slice(0, requiredCount));

        if (pickedBalls.length !== requiredCount) continue;
        const comboStr = pickedBalls.join("-");
        if (usedCombos.has(comboStr) || itemExcluded.has(comboStr)) continue;

        const allowed = isCandidateAllowedByLimits({
          selection: comboStr,
          betType: item.betType || lottoBet?.code || "REGULAR",
          amount: item.amount,
          currentCartItems: workingCart,
          limitRulesByDraw,
          gameType: "LOTTO",
        });

        if (allowed) {
          chosenCombo = comboStr;
          break;
        }
      }

      if (!chosenCombo) {
        failedKeys.push(item.key);
        reason = "No hay combinaciones disponibles para Gallo Tapado.";
      } else {
        resolvedMap[item.key] = chosenCombo;
        usedCombos.add(chosenCombo);
        chosenCombo.split("-").forEach((b) => {
          if (ballCounts[b] !== undefined) ballCounts[b] += 1;
        });
        workingCart.push({ ...item, selection: chosenCombo });
      }
    });

    return { resolvedMap, failedKeys, reason };
  }

  // TIEMPOS_V2 y MONAZOS: agrupar o iterar secuencialmente por ítem
  galloItems.forEach((item) => {
    const bt = String(
      item.betType || (gameType === "MONAZOS" ? "ORDEN" : "EXACTO"),
    ).toUpperCase();
    const betObj = betTypes.find((b) => b.code === bt) || null;
    const itemExcluded = new Set([
      ...(globalExcluded || []),
      ...(excludedByKey[item.key] || []),
    ]);

    if (gameType === "MONAZOS") {
      const requiresDistinct =
        betObj?.selection?.distinct === true ||
        betObj?.selection?.distinctDigits === true ||
        bt === "DESORDEN" ||
        bt === "COMBO_ORDEN_DESORDEN";

      const salesMap = buildMonazosSalesMap(
        soldTickets,
        activeDrawIds,
        requiresDistinct,
      );

      const usedInCart = new Set(
        workingCart
          .filter((it) => String(it.betType || "").toUpperCase() === bt)
          .map((it) => normalizeMonazosSelection(it.selection))
          .filter(Boolean),
      );
      const usedSortedDesorden =
        bt === "DESORDEN" || bt === "COMBO_ORDEN_DESORDEN"
          ? new Set(Array.from(usedInCart).map(getMonazosSortedKey))
          : null;

      const availableEntries = Object.entries(salesMap).filter(([sel]) => {
        if (usedInCart.has(sel) || itemExcluded.has(sel)) return false;
        if (
          usedSortedDesorden &&
          usedSortedDesorden.has(getMonazosSortedKey(sel))
        ) {
          return false;
        }
        return true;
      });

      if (availableEntries.length === 0) {
        failedKeys.push(item.key);
        reason = "No hay números disponibles para Gallo Tapado.";
        return;
      }

      const ordered = buildPrioritizedCandidateOrder(availableEntries);

      let chosen = null;
      for (const candidate of ordered) {
        const allowed = isCandidateAllowedByLimits({
          selection: candidate,
          betType: bt,
          amount: item.amount,
          currentCartItems: workingCart,
          limitRulesByDraw,
          gameType: "MONAZOS",
        });
        if (allowed) {
          chosen = candidate;
          break;
        }
      }

      if (!chosen) {
        failedKeys.push(item.key);
        reason = "Todos los candidatos están restringidos. Intente más tarde.";
      } else {
        resolvedMap[item.key] = chosen;
        workingCart.push({ ...item, selection: chosen });
      }
      return;
    }

    // TIEMPOS_V2
    const isSingleDigit =
      betObj?.selection?.kind === "DIGIT_0_9" ||
      bt === "PRIMERO" ||
      bt === "TERMINACION";
    const requiresDistinctDigits =
      !isSingleDigit &&
      (betObj?.selection?.distinctDigits === true || bt === "REVERSIBLE");

    const salesMap = buildTiemposSalesMap(
      soldTickets,
      activeDrawIds,
      isSingleDigit,
      bt,
    );

    const usedInCart = new Set(
      workingCart
        .filter((it) => String(it.betType || "").toUpperCase() === bt)
        .map((it) =>
          isSingleDigit
            ? normalizeTiemposSingleDigit(it.selection)
            : normalizeTiemposTwoDigit(it.selection),
        )
        .filter(Boolean),
    );

    const availableEntries = Object.entries(salesMap).filter(([num]) => {
      if (requiresDistinctDigits && !hasAllDistinctDigits(num)) return false;
      if (usedInCart.has(num) || itemExcluded.has(num)) return false;
      if (bt === "REVERSIBLE" && usedInCart.has(getTwoDigitReverse(num))) {
        return false;
      }
      return true;
    });

    if (availableEntries.length === 0) {
      failedKeys.push(item.key);
      reason = "No hay números disponibles para Gallo Tapado.";
      return;
    }

    const ordered = buildPrioritizedCandidateOrder(availableEntries);

    let chosen = null;
    for (const candidate of ordered) {
      const allowed = isCandidateAllowedByLimits({
        selection: candidate,
        betType: bt,
        amount: item.amount,
        reventadosAmount: item.reventadosAmount,
        megaAmount: item.megaAmount,
        megaSelection: item.megaSelection || candidate,
        currentCartItems: workingCart,
        limitRulesByDraw,
        gameType: "TIEMPOS_V2",
      });
      if (allowed) {
        chosen = candidate;
        break;
      }
    }

    if (!chosen) {
      failedKeys.push(item.key);
      reason = "Todos los candidatos están restringidos. Intente más tarde.";
    } else {
      resolvedMap[item.key] = chosen;
      workingCart.push({ ...item, selection: chosen });
    }
  });

  return { resolvedMap, failedKeys, reason };
}

/**
 * Hidrata los tiquetes vendidos que no traen lines[]/plays[] desde GET /tickets/:id,
 * reutilizando el caché local para no repetir llamadas.
 */
export async function hydrateTicketsForGallo({
  tickets = [],
  apiCall,
  cacheMap = null,
  onHydrateTickets = null,
  maxToHydrate = 300,
}) {
  if (!apiCall || !Array.isArray(tickets) || tickets.length === 0) {
    return tickets;
  }

  const valid = tickets.filter(isValidSoldTicket);
  const toHydrate = [];
  const mergedFromCache = {};

  for (const t of valid) {
    if (!t?.id) continue;
    const hasLines =
      Array.isArray(t.lines) ||
      Array.isArray(t.plays) ||
      Array.isArray(t.ticket?.lines) ||
      Array.isArray(t.ticket?.plays);
    if (hasLines) continue;

    const cached = cacheMap?.get(t.id);
    if (
      cached &&
      (Array.isArray(cached.lines) || Array.isArray(cached.plays))
    ) {
      mergedFromCache[t.id] = cached;
    } else {
      toHydrate.push(t.id);
    }
  }

  const newlyHydrated = { ...mergedFromCache };
  const sliceIds = toHydrate.slice(0, maxToHydrate);

  const CHUNK_SIZE = 15;
  for (let i = 0; i < sliceIds.length; i += CHUNK_SIZE) {
    const chunk = sliceIds.slice(i, i + CHUNK_SIZE);
    const results = await Promise.all(
      chunk.map((id) =>
        apiCall({ path: `/tickets/${id}`, silent: true })
          .then((res) => {
            const fetched = res?.data?.ticket || res?.data;
            if (
              fetched &&
              (Array.isArray(fetched.lines) || Array.isArray(fetched.plays))
            ) {
              return { id, data: fetched };
            }
            return null;
          })
          .catch(() => null),
      ),
    );

    results.forEach((r) => {
      if (r && r.id && r.data) {
        newlyHydrated[r.id] = r.data;
        if (cacheMap) cacheMap.set(r.id, r.data);
      }
    });
  }

  if (Object.keys(newlyHydrated).length > 0 && onHydrateTickets) {
    onHydrateTickets(newlyHydrated);
  }

  return tickets.map((t) =>
    t?.id && newlyHydrated[t.id] ? { ...t, ...newlyHydrated[t.id] } : t,
  );
}

/**
 * Consulta /limits/status para los drawIds activos.
 */
export async function fetchLimitsForDraws({ drawIds = [], apiCall }) {
  if (!apiCall || !Array.isArray(drawIds) || drawIds.length === 0) {
    return [];
  }
  const uniqueIds = Array.from(new Set(drawIds.map((id) => String(id))));
  const results = await Promise.all(
    uniqueIds.map((drawId) =>
      apiCall({
        path: "/limits/status",
        query: { drawId },
        silent: true,
      })
        .then((res) => (Array.isArray(res?.data?.rules) ? res.data.rules : []))
        .catch(() => []),
    ),
  );
  return results;
}
