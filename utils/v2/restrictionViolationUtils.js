import { normalizeSelectionForGame } from "./galloTapadoGenerator";

function parseColonesFromMessage(msg, pattern) {
  if (!msg || typeof msg !== "string") return null;
  const match = msg.match(pattern);
  if (!match || !match[1]) return null;
  const digits = match[1].replace(/[^\d]/g, "");
  if (!digits) return null;
  const num = Number(digits);
  return Number.isFinite(num) ? num : null;
}

function getTwoDigitReverse(twoDigitStr) {
  if (!twoDigitStr || twoDigitStr.length !== 2) return twoDigitStr;
  return `${twoDigitStr[1]}${twoDigitStr[0]}`;
}

function getSortedDigits(val) {
  return String(val || "")
    .replace(/[^0-9]/g, "")
    .split("")
    .sort()
    .join("");
}

const SCOPE_LABELS = {
  global: "Global",
  seller: "Vendedor",
  user: "Vendedor",
  draw: "Edición",
  sorteo: "Sorteo",
};

/**
 * Extrae y normaliza los detalles numéricos y descriptivos de una violación de límite.
 */
export function parseViolationDetails(v = {}) {
  const rawSel = v?.selection ?? v?.number ?? v?.numero ?? "";
  let selectionDisplay = "";
  if (Array.isArray(rawSel)) {
    selectionDisplay = rawSel.map((n) => String(n).padStart(2, "0")).join("-");
  } else if (rawSel !== null && rawSel !== undefined) {
    selectionDisplay = String(rawSel).trim();
  }

  const betType = String(v?.betType || v?.playType || "EXACTO").toUpperCase();
  const scopeRaw = v?.scope ? String(v.scope).trim() : "";
  const scopeKey = scopeRaw.toLowerCase();
  const scopeLabel = SCOPE_LABELS[scopeKey]
    ? SCOPE_LABELS[scopeKey]
    : scopeRaw
      ? scopeRaw.charAt(0).toUpperCase() + scopeRaw.slice(1)
      : "";

  const message = typeof v?.message === "string" ? v.message.trim() : "";

  const limitNum =
    v?.limit !== undefined &&
    v?.limit !== null &&
    !Number.isNaN(Number(v.limit))
      ? Number(v.limit)
      : parseColonesFromMessage(message, /tope\s*₡?\s*([\d\s.,]+)/i);

  const rawCurrent = v?.current ?? v?.sold;
  const currentNum =
    rawCurrent !== undefined &&
    rawCurrent !== null &&
    !Number.isNaN(Number(rawCurrent))
      ? Number(rawCurrent)
      : parseColonesFromMessage(message, /vendido\s*₡?\s*([\d\s.,]+)/i);

  const wouldBeNum =
    v?.wouldBe !== undefined &&
    v?.wouldBe !== null &&
    !Number.isNaN(Number(v.wouldBe))
      ? Number(v.wouldBe)
      : v?.requested !== undefined &&
          v?.requested !== null &&
          currentNum !== null &&
          !Number.isNaN(Number(v.requested))
        ? currentNum + Number(v.requested)
        : parseColonesFromMessage(
            message,
            /llegar[ií]a\s*a\s*₡?\s*([\d\s.,]+)/i,
          );

  const availableNum =
    v?.available !== undefined &&
    v?.available !== null &&
    !Number.isNaN(Number(v.available))
      ? Math.max(0, Number(v.available))
      : limitNum !== null && currentNum !== null
        ? Math.max(0, limitNum - currentNum)
        : 0;

  const excessNum =
    wouldBeNum !== null && limitNum !== null && wouldBeNum > limitNum
      ? wouldBeNum - limitNum
      : null;

  return {
    rawSelection: rawSel,
    selectionDisplay,
    betType,
    scopeRaw,
    scopeLabel,
    limitNum,
    currentNum,
    wouldBeNum,
    availableNum,
    excessNum,
    message,
  };
}

/**
 * Obtiene las restricciones de apuesta mínima, múltiplos y ratios de extras del sorteo activo.
 */
export function getSorteoAdjustmentConstraints(sorteo) {
  const gameType = sorteo?.gameType || "TIEMPOS_V2";
  const limits = sorteo?.limits || {};
  const minBet = Number(limits.minBet) || 100;
  const step = Number(limits.step) || 100;

  const extrasList = [];
  if (Array.isArray(sorteo?.extras) && sorteo.extras.length > 0) {
    extrasList.push(...sorteo.extras);
  } else {
    (sorteo?.betTypes || []).forEach((bt) => {
      (bt?.extras || []).forEach((ex) => {
        if (!extrasList.some((e) => e.code === ex.code)) {
          extrasList.push(ex);
        }
      });
    });
  }

  const revExtra = extrasList.find((e) => e.code === "REVENTADOS") || null;
  const megaExtra = extrasList.find((e) => e.code === "MEGA") || null;
  const multiExtra = extrasList.find((e) => e.code === "MULTIPLIER") || null;

  const revRatio = Number(
    revExtra?.amountRule?.ratio ?? revExtra?.maxRatioToExacto ?? 1,
  );
  const megaRatio = Number(
    megaExtra?.amountRule?.ratio ?? megaExtra?.maxRatioToReventados ?? 1,
  );
  const multiPriceRatio = multiExtra
    ? Number(multiExtra.priceRatio) || 1
    : null;

  return {
    gameType,
    minBet,
    step,
    revRatio: Number.isFinite(revRatio) && revRatio > 0 ? revRatio : 1,
    megaRatio: Number.isFinite(megaRatio) && megaRatio > 0 ? megaRatio : 1,
    multiPriceRatio,
  };
}

function resolveViolationTargetKind(v) {
  const vBt = String(v?.betType || v?.playType || "").toUpperCase();
  const vKey = String(v?.key || "").toLowerCase();

  if (vBt === "REVENTADOS" || vBt === "REVENTADO" || vKey.includes("rev")) {
    return "REVENTADOS";
  }
  if (vBt === "MEGA" || vBt === "MEGA_REVENTADOS" || vKey.includes("mega")) {
    return "MEGA";
  }
  return "BASE";
}

/**
 * Determina si una jugada del carrito corresponde a una violación reportada por el servidor.
 */
export function doesCartItemMatchViolation(item, v, gameType = "TIEMPOS_V2") {
  if (!item || !v) return false;
  const targetKind = resolveViolationTargetKind(v);
  const vBt = String(v?.betType || v?.playType || "").toUpperCase();
  const itemBt = String(item?.betType || "").toUpperCase();

  if (targetKind === "REVENTADOS") {
    if (!(Number(item.reventadosAmount) > 0)) return false;
  } else if (targetKind === "MEGA") {
    if (!(Number(item.megaAmount) > 0)) return false;
  } else if (vBt && vBt !== "ALL") {
    const isLottoEquiv =
      (vBt === "LOTTO" || vBt === "REGULAR") &&
      (itemBt === "LOTTO" || itemBt === "REGULAR");
    if (!isLottoEquiv && itemBt !== vBt) {
      return false;
    }
  }

  const rawVSel = v?.selection ?? v?.number ?? v?.numero ?? "";
  const rawVSelStr = Array.isArray(rawVSel)
    ? rawVSel.join("-")
    : String(rawVSel ?? "").trim();

  if (!rawVSelStr || rawVSelStr.toUpperCase() === "ALL") {
    return true;
  }

  const itemSelSource =
    targetKind === "MEGA"
      ? item.megaSelection || item.selection || item.generatedSelection
      : item.selection || item.generatedSelection;

  const btForNorm =
    targetKind === "REVENTADOS" || targetKind === "MEGA"
      ? itemBt || "EXACTO"
      : vBt && vBt !== "ALL"
        ? vBt
        : itemBt || "EXACTO";

  const itemNorm = normalizeSelectionForGame(
    itemSelSource,
    gameType,
    itemBt || btForNorm,
  );
  const vNorm = normalizeSelectionForGame(rawVSel, gameType, btForNorm);

  if (!itemNorm || !vNorm) return false;
  if (itemNorm === vNorm) return true;

  if (vBt === "REVERSIBLE" && getTwoDigitReverse(itemNorm) === vNorm) {
    return true;
  }

  if (
    gameType === "MONAZOS" &&
    (vBt === "DESORDEN" || vBt === "COMBO_ORDEN_DESORDEN") &&
    getSortedDigits(itemNorm) === getSortedDigits(vNorm)
  ) {
    return true;
  }

  return false;
}

/**
 * Calcula cómo resolver las violaciones activas sobre las jugadas actuales del carrito:
 * - applyRemove(): elimina las jugadas que violan la regla.
 * - applyAcceptAvailable(): ajusta las jugadas con saldo disponible (>= minBet) y elimina las que no tienen cupo.
 */
export function computeViolationResolutionPlan({
  violations = [],
  cartItems = [],
  sorteo = null,
  fallbackAddedKeys = [],
}) {
  const list = Array.isArray(violations) ? violations : [];
  const items = Array.isArray(cartItems) ? cartItems : [];
  const addedSet = new Set(
    Array.isArray(fallbackAddedKeys) ? fallbackAddedKeys : [],
  );

  const { gameType, minBet, step, revRatio, megaRatio, multiPriceRatio } =
    getSorteoAdjustmentConstraints(sorteo);

  const perViolation = list.map((v) => {
    const details = parseViolationDetails(v);
    const targetKind = resolveViolationTargetKind(v);
    const rawSel = v?.selection ?? v?.number ?? v?.numero ?? "";
    const rawSelStr = Array.isArray(rawSel)
      ? rawSel.join("-")
      : String(rawSel ?? "").trim();
    const isAllSelection = !rawSelStr || rawSelStr.toUpperCase() === "ALL";

    let matchedItems = items.filter((it) =>
      doesCartItemMatchViolation(it, v, gameType),
    );
    if (matchedItems.length === 0 && isAllSelection && addedSet.size > 0) {
      matchedItems = items.filter((it) => addedSet.has(it.key));
    }

    const snappedAvailable =
      step > 0
        ? Math.floor(details.availableNum / step) * step
        : details.availableNum;

    let adjustTargets = matchedItems;
    if (isAllSelection && adjustTargets.length > 1 && addedSet.size > 0) {
      const narrowed = adjustTargets.filter((it) => addedSet.has(it.key));
      if (narrowed.length > 0) {
        adjustTargets = narrowed;
      }
    }

    const canAdjust =
      gameType !== "LOTTO" &&
      Number.isFinite(snappedAvailable) &&
      snappedAvailable >= minBet &&
      adjustTargets.length === 1;

    return {
      violation: v,
      details,
      targetKind,
      matchedItems,
      adjustTargets,
      snappedAvailable,
      canAdjust,
    };
  });

  const adjustableItems = perViolation.filter((p) => p.canAdjust);
  const canAcceptAvailable = adjustableItems.length > 0;
  const hasZeroAvailableInMixed =
    canAcceptAvailable && perViolation.some((p) => !p.canAdjust);

  let availableActionLabel = "";
  if (list.length === 1 && adjustableItems.length === 1) {
    availableActionLabel = `ACEPTAR ₡${adjustableItems[0].snappedAvailable.toLocaleString()}`;
  } else if (canAcceptAvailable) {
    availableActionLabel = "ACEPTAR DISPONIBLE";
  }

  const applyRemove = () => {
    const keysToRemove = new Set();
    let matchedAnyByRule = false;

    perViolation.forEach((p) => {
      if (p.matchedItems.length > 0) {
        matchedAnyByRule = true;
        p.matchedItems.forEach((it) => keysToRemove.add(it.key));
      }
    });

    if (!matchedAnyByRule && addedSet.size > 0) {
      addedSet.forEach((k) => keysToRemove.add(k));
    }

    const nextItems = items
      .filter((it) => !keysToRemove.has(it.key))
      .map((it) => ({ ...it, isValidating: false }));

    return {
      nextItems,
      removedCount: items.length - nextItems.length,
    };
  };

  const applyAcceptAvailable = () => {
    const updatedByKey = new Map(
      items.map((it) => [it.key, { ...it, isValidating: false }]),
    );
    const keysToRemove = new Set();
    const adjustedKeys = new Set();

    // 1. Aplicar ajustes válidos primero
    perViolation.forEach((p) => {
      if (!p.canAdjust) return;
      const target = updatedByKey.get(p.adjustTargets[0].key);
      if (!target) return;

      const nextVal = p.snappedAvailable;

      if (p.targetKind === "BASE") {
        const oldAmount = Number(target.amount || 0);
        target.amount = nextVal;

        if (Number(target.reventadosAmount) > 0) {
          const maxRev =
            step > 0
              ? Math.floor((nextVal * revRatio) / step) * step
              : nextVal * revRatio;
          let nextRev = Math.min(Number(target.reventadosAmount), maxRev);
          if (nextRev < minBet) nextRev = 0;
          target.reventadosAmount = nextRev;
        }

        if (Number(target.megaAmount) > 0) {
          const effectiveRev = Number(target.reventadosAmount || 0);
          const maxMega =
            step > 0
              ? Math.floor((effectiveRev * megaRatio) / step) * step
              : effectiveRev * megaRatio;
          let nextMega = Math.min(Number(target.megaAmount), maxMega);
          if (nextMega < minBet) nextMega = 0;
          target.megaAmount = nextMega;
          if (nextMega === 0) target.megaSelection = null;
        }

        if (target.multiplier) {
          const ratio =
            multiPriceRatio !== null
              ? multiPriceRatio
              : oldAmount > 0
                ? Number(target.multiplierAmount || 0) / oldAmount
                : 1;
          target.multiplierAmount = Math.round(nextVal * ratio);
        }
      } else if (p.targetKind === "REVENTADOS") {
        target.reventadosAmount = nextVal;
        if (Number(target.megaAmount) > 0) {
          const maxMega =
            step > 0
              ? Math.floor((nextVal * megaRatio) / step) * step
              : nextVal * megaRatio;
          let nextMega = Math.min(Number(target.megaAmount), maxMega);
          if (nextMega < minBet) nextMega = 0;
          target.megaAmount = nextMega;
          if (nextMega === 0) target.megaSelection = null;
        }
      } else if (p.targetKind === "MEGA") {
        target.megaAmount = nextVal;
      }

      adjustedKeys.add(target.key);
    });

    // 2. Resolver violaciones sin cupo disponible en escenarios mixtos
    perViolation.forEach((p) => {
      if (p.canAdjust) return;
      p.matchedItems.forEach((it) => {
        const currentItem = updatedByKey.get(it.key);
        if (!currentItem) return;

        if (p.targetKind === "REVENTADOS") {
          // Si solo el extra Reventados no tiene cupo pero la jugada base sigue válida, quitar el extra
          const baseStillBlocked = perViolation.some(
            (other) =>
              other.targetKind === "BASE" &&
              !other.canAdjust &&
              other.matchedItems.some((m) => m.key === it.key),
          );
          if (!baseStillBlocked && Number(currentItem.amount) >= minBet) {
            currentItem.reventadosAmount = 0;
            currentItem.megaAmount = 0;
            currentItem.megaSelection = null;
            adjustedKeys.add(it.key);
            return;
          }
        } else if (p.targetKind === "MEGA") {
          const baseStillBlocked = perViolation.some(
            (other) =>
              other.targetKind !== "MEGA" &&
              !other.canAdjust &&
              other.matchedItems.some((m) => m.key === it.key),
          );
          if (!baseStillBlocked && Number(currentItem.amount) >= minBet) {
            currentItem.megaAmount = 0;
            currentItem.megaSelection = null;
            adjustedKeys.add(it.key);
            return;
          }
        }

        keysToRemove.add(it.key);
      });
    });

    const nextItems = [];
    items.forEach((orig) => {
      if (keysToRemove.has(orig.key)) return;
      const item = updatedByKey.get(orig.key) || orig;
      nextItems.push(
        adjustedKeys.has(item.key) ? { ...item, isValidating: true } : item,
      );
    });

    return {
      nextItems,
      adjustedCount: adjustedKeys.size,
      removedCount: keysToRemove.size,
    };
  };

  return {
    perViolation,
    canAcceptAvailable,
    hasZeroAvailableInMixed,
    availableActionLabel,
    applyRemove,
    applyAcceptAvailable,
  };
}
