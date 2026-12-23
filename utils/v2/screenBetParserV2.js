/**
 * Parser determinístico para detectar jugadas de Tiempos V2 (00-99, Exacto,
 * Reversible, Primero, Terminación, Reventados, Mega y Multi-X) a partir de
 * texto capturado en pantalla vía AccessibilityService u OCR (ML Kit).
 */

const UI_NOISE_EXACT = new Set([
  "hoy",
  "ayer",
  "today",
  "yesterday",
  "en línea",
  "en linea",
  "online",
  "escribiendo...",
  "typing...",
  "reenviado",
  "reenviado muchas veces",
  "forwarded",
  "editado",
  "edited",
  "mensaje",
  "message",
  "escribe un mensaje",
  "escribir mensaje",
  "mensajes no leídos",
  "mensajes no leidos",
  "cifrado de extremo a extremo",
  "whatsapp",
  "chats",
  "estados",
  "llamadas",
  "buscar",
  "foto",
  "imagen",
  "sticker",
  "audio",
  "video",
  "documento",
]);

const CONVERSATIONAL_PREFIX_REGEX =
  /^(?:(?:hola|buenas(?:\s+(?:tardes|noches|d[ií]as))?|porfa|por\s+favor|mae|compa|amigo|jefe)[,:\s]+)*(?:me\s+(?:da|das|pone|pones|apunta|apuntas|juega|juegas|hace|haces|anota|anotas|vende|vendes|manda|mandas)|dame|deme|reg[aá]leme|reg[aá]lame|ap[uú]nteme|ap[uú]ntame|apunta|an[oó]teme|an[oó]tame|anota|ju[eé]gueme|ju[eé]game|juega|juegue|p[oó]ngame|p[oó]neme|poneme|pone|quiero|necesito|v[eé]ndeme|v[eé]ndame)\s+/i;

const CONVERSATIONAL_SUFFIX_REGEX =
  /(?:[,\s]+(?:porfa|por\s+favor|gracias|pura\s+vida|mae|compa|amigo|jefe|bendiciones|saludos))+\s*[.!?]*$/i;

const TIMESTAMP_REGEX =
  /\[\s*\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s*\d{1,2}:\d{2}(?:\s?[ap]\.?\s?m\.?)?\s*\]|\b\d{1,2}:\d{2}(?:\s?[ap]\.?\s?m\.?)?(?!\w)/gi;
const DATE_REGEX =
  /\b(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])\/(?:\d{2}|\d{4})\b|\b(?:0?[1-9]|[12]\d|3[01])-(?:0?[1-9]|1[0-2])-(?:19|20)\d{2}\b/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s-]?)?\b\d{4}[-\s]\d{4}\b/g;
const TOTAL_LINE_REGEX = /^\s*(?:total|subtotal|suma|monto\s+total|son|serian|serían)\s*[:=-]?\s*[₡$]?\s*(\d+(?:[.,]\d{3})+|\d+(?:[.,]\d+)?\s*(?:k|mil)|\d{2,7})\b/i;

const AMOUNT_PATTERN_SRC = "(?:[₡$]\\s*)?(\\d+(?:[.,]\\d{3})+|\\d+(?:[.,]\\d+)?\\s*(?:k|mil)|\\d{2,6})";

function padTwoDigits(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 0 || num > 99) return null;
  return num < 10 ? `0${num}` : `${num}`;
}

function normalizeOcrLine(line) {
  // Corrige confusiones OCR frecuentes SOLO en tokens que ya contienen al menos un dígito
  return line
    .split(/(\s+)/)
    .map((tok) => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      if (!/\d/.test(tok)) return tok;
      // No tocar tokens con palabras reales como "1000mil", "2k", "1ro", "500rev"
      if (/(?:mil|k|rev|mega|ro|do|to|cu|c\/u)$/i.test(tok)) {
        return tok;
      }
      // Si el token solo tiene dígitos, separadores y letras confundibles O/o/I/l/|/S/B
      if (/^[₡$0-9OoIl|SB.,:/-]+$/.test(tok)) {
        return tok
          .replace(/[Oo]/g, "0")
          .replace(/[Il|]/g, "1")
          .replace(/S/g, "5")
          .replace(/B/g, "8");
      }
      return tok;
    })
    .join("");
}

export function parseAmountToken(raw) {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(/^[₡$]\s*/, "");
  if (!text) return null;

  const suffixMatch = text.match(/^(\d+(?:[.,]\d+)?)\s*(k|mil)$/i);
  if (suffixMatch) {
    const val = parseFloat(suffixMatch[1].replace(",", "."));
    if (!Number.isFinite(val)) return null;
    const result = Math.round(val * 1000);
    return result >= 50 && result <= 500000 ? result : null;
  }

  // Formato con separador de miles: 1.000, 1,500, 10.000
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(text)) {
    const result = parseInt(text.replace(/[.,]/g, ""), 10);
    return Number.isFinite(result) && result >= 50 && result <= 500000 ? result : null;
  }

  // Entero simple
  if (/^\d{2,6}$/.test(text)) {
    const result = parseInt(text, 10);
    return Number.isFinite(result) && result >= 50 && result <= 500000 ? result : null;
  }

  return null;
}

function isLikelyAmount(value, minCandidate = 100) {
  return (
    Number.isFinite(value) &&
    value >= minCandidate &&
    value <= 500000 &&
    value % 50 === 0
  );
}

function cleanLine(rawLine, isOcr) {
  let line = String(rawLine || "")
    .replace(/\u200e|\u200f|\u202a|\u202c/g, "") // marcas bidi de WhatsApp
    .replace(/[•·▪▫►▶➤✓✔☑✅]/g, " ")
    .replace(/[–—]/g, "-")
    .trim();

  if (!line) return "";
  if (isOcr) {
    line = normalizeOcrLine(line);
  }

  // Remover teléfonos, fechas y timestamps embebidos
  line = line
    .replace(PHONE_REGEX, " ")
    .replace(DATE_REGEX, " ")
    .replace(TIMESTAMP_REGEX, " ")
    .replace(CONVERSATIONAL_PREFIX_REGEX, "")
    .replace(CONVERSATIONAL_SUFFIX_REGEX, "")
    .replace(/\s+/g, " ")
    .trim();

  return line;
}

function parseNumberList(segment, allowSingleDigitOnly = false) {
  if (!segment) return [];
  const cleaned = segment
    .replace(/\b(?:los|las|el|la|al|a|del|de|numeros|números|num|#|no\.?)\b/gi, " ")
    .replace(/\by\b/gi, ",")
    .trim();

  if (!cleaned) return [];

  // Verificar que no haya palabras largas extrañas (ej. una oración conversacional)
  const strayWords = cleaned
    .split(/[\s,;/-]+/)
    .filter((t) => t && !/^\d{1,2}$/.test(t));
  if (strayWords.length > 0) return [];

  const tokens = cleaned.match(/\d{1,2}/g) || [];
  const nums = [];
  for (const t of tokens) {
    const n = parseInt(t, 10);
    if (allowSingleDigitOnly) {
      if (n >= 0 && n <= 9) nums.push(String(n));
    } else {
      const padded = padTwoDigits(n);
      if (padded !== null) nums.push(padded);
    }
  }
  return nums;
}

function extractInlineExtras(text) {
  let rest = text;
  let reventadosAmount = 0;
  let megaAmount = 0;
  let megaSelection = null;
  let multiplier = false;
  let explicitReversible = false;
  let ambiguousRevKeyword = false;
  let implicitReventadoFlag = false;
  const warnings = [];

  // 1. Multi-X
  if (/\b(?:multi[-\s]?x|multix)\b/i.test(rest)) {
    multiplier = true;
    rest = rest.replace(/\b(?:multi[-\s]?x|multix)\b/gi, " ");
  }

  // 2. Mega con número específico y monto: "mega 500 #12" o "mega #12 500"
  const megaNumAmtRegex = new RegExp(
    `\\bmega\\s*(?:#|num\\.?|al)?\\s*(\\d{1,2})\\s*(?:con|de|x|-|:)?\\s*${AMOUNT_PATTERN_SRC}`,
    "i",
  );
  const megaAmtNumRegex = new RegExp(
    `\\bmega\\s*(?:de|con|:)?\\s*${AMOUNT_PATTERN_SRC}(?:\\s*(?:#|num\\.?|al|en)\\s*(\\d{1,2}))?`,
    "i",
  );
  const megaAmtBeforeRegex = new RegExp(
    `${AMOUNT_PATTERN_SRC}\\s*(?:de\\s+|en\\s+)?\\bmega\\b(?:\\s*(?:#|num\\.?|al)?\\s*(\\d{1,2}))?`,
    "i",
  );

  let m = rest.match(megaAmtNumRegex);
  if (m) {
    const amt = parseAmountToken(m[1]);
    if (amt) {
      megaAmount = amt;
      if (m[2]) megaSelection = padTwoDigits(m[2]);
      rest = rest.replace(m[0], " ");
    }
  } else {
    m = rest.match(megaNumAmtRegex);
    if (m) {
      const amt = parseAmountToken(m[2]);
      if (amt) {
        megaAmount = amt;
        megaSelection = padTwoDigits(m[1]);
        rest = rest.replace(m[0], " ");
      }
    } else {
      m = rest.match(megaAmtBeforeRegex);
      if (m) {
        const amt = parseAmountToken(m[1]);
        if (amt) {
          megaAmount = amt;
          if (m[2]) megaSelection = padTwoDigits(m[2]);
          rest = rest.replace(m[0], " ");
        }
      }
    }
  }

  // 3. Reversible explícito (palabras no ambiguas)
  const explicitRevRegex = /\b(?:reversible|reversibles|volteado|volteados|al\s+rev[eé]s|ida\s+y\s+vuelta)\b|<->|↔/i;
  if (explicitRevRegex.test(rest)) {
    explicitReversible = true;
    rest = rest.replace(explicitRevRegex, " ");
  }

  // 4. Reventados explícito con monto después: "rev 500", "reventado 500", "y rev 500", "+ rev 500"
  const revAfterRegex = new RegExp(
    `(?:(?:y|con|\\+)\\s*)?\\b(?:reventados?|rev\\.?)\\b\\s*(?:de|con|:|=)?\\s*${AMOUNT_PATTERN_SRC}`,
    "i",
  );
  // Reventados con monto antes: "y 500 rev", "+ 500 reventado", "con 500 rev"
  const revBeforeRegex = new RegExp(
    `(?:y|con|\\+)\\s*${AMOUNT_PATTERN_SRC}\\s*(?:de\\s+|en\\s+)?\\b(?:reventados?|rev\\.?)\\b`,
    "i",
  );
  // Sin conector pero con 2 montos: "45 1000 500 rev"
  const revTrailingAmountRegex = new RegExp(
    `${AMOUNT_PATTERN_SRC}\\s*\\b(?:reventados?|rev\\.?)\\b\\s*$`,
    "i",
  );

  let rm = rest.match(revBeforeRegex);
  if (rm) {
    const amt = parseAmountToken(rm[1]);
    if (amt) {
      reventadosAmount = amt;
      rest = rest.replace(rm[0], " ");
    }
  } else {
    rm = rest.match(revAfterRegex);
    if (rm) {
      // Cuidado: si NO hay otro monto en la línea, "45 rev 1000" es ambiguo (Reversible vs Reventado)
      const remainingCandidate = rest.replace(rm[0], " ");
      const hasOtherAmount = /\b\d{3,6}\b|\d+[.,]\d{3}|\d+(?:[.,]\d+)?\s*(?:k|mil)\b/i.test(
        remainingCandidate,
      );
      const isFullWordReventado = /\breventados?\b/i.test(rm[0]);
      const amt = parseAmountToken(rm[1]);
      if (amt && (hasOtherAmount || isFullWordReventado)) {
        reventadosAmount = amt;
        rest = remainingCandidate;
      } else if (amt && !hasOtherAmount && !isFullWordReventado) {
        // Caso ambiguo "45 rev 1000": dejamos el monto en `rest` para que sea el monto base
        // y marcamos `ambiguousRevKeyword`
        ambiguousRevKeyword = true;
        rest = rest.replace(/\brev\.?\b/i, " ");
      }
    } else {
      rm = rest.match(revTrailingAmountRegex);
      if (rm) {
        const remainingCandidate = rest.replace(rm[0], " ");
        const hasOtherAmount = /\b\d{3,6}\b|\d+[.,]\d{3}|\d+(?:[.,]\d+)?\s*(?:k|mil)\b/i.test(
          remainingCandidate,
        );
        const amt = parseAmountToken(rm[1]);
        if (amt && hasOtherAmount) {
          reventadosAmount = amt;
          rest = remainingCandidate;
        }
      }
    }
  }

  // 5. "con reventado" / "y rev" sin monto especificado -> igualar al monto base después con warning
  if (reventadosAmount === 0 && /\b(?:con|y|\+)\s*(?:reventados?|rev\.?)\b/i.test(rest)) {
    implicitReventadoFlag = true;
    warnings.push("Confirmar monto de Reventados");
    rest = rest.replace(/\b(?:con|y|\+)\s*(?:reventados?|rev\.?)\b/gi, " ");
  }

  rest = rest.replace(/\s+/g, " ").trim();

  return {
    rest,
    reventadosAmount,
    megaAmount,
    megaSelection,
    multiplier,
    explicitReversible,
    ambiguousRevKeyword,
    implicitReventadoFlag,
    warnings,
  };
}

function buildPlayObject({
  id,
  betType,
  selection,
  amount,
  reventadosAmount = 0,
  megaAmount = 0,
  megaSelection = null,
  multiplier = false,
  multiplierAmount = 0,
  sourceLine,
  confidence = "high",
  warnings = [],
  limits = {},
}) {
  const minBet = Number(limits.minBet ?? 100);
  const maxBet = Number(limits.maxBet ?? 50000);
  const step = Number(limits.step ?? 50);

  const finalWarnings = [...warnings];
  let finalConfidence = confidence;

  if (amount < minBet) {
    finalWarnings.push(`Monto menor al mínimo (₡${minBet})`);
    finalConfidence = "low";
  } else if (amount > maxBet) {
    finalWarnings.push(`Monto mayor al máximo (₡${maxBet})`);
    finalConfidence = "low";
  }
  if (step > 0 && amount % step !== 0) {
    finalWarnings.push(`Monto no es múltiplo de ₡${step}`);
    if (finalConfidence === "high") finalConfidence = "medium";
  }
  if (reventadosAmount > 0 && step > 0 && reventadosAmount % step !== 0) {
    finalWarnings.push(`Reventado no es múltiplo de ₡${step}`);
    if (finalConfidence === "high") finalConfidence = "medium";
  }

  // En Tiempos V2, si Mega está activo, Reventados suele acompañarlo
  if (megaAmount > 0 && reventadosAmount === 0) {
    finalWarnings.push("Mega requiere Reventados activo");
    if (finalConfidence === "high") finalConfidence = "medium";
  }

  return {
    id,
    selected: true,
    betType,
    selection,
    amount,
    reventadosAmount,
    megaAmount,
    megaSelection,
    multiplier,
    multiplierAmount,
    confidence: finalConfidence,
    warnings: finalWarnings,
    sourceLine,
  };
}

/**
 * Parsea texto capturado en pantalla en un arreglo de jugadas Tiempos V2.
 * @param {string|{rawText?:string, blocks?:string[], source?:string, contactHint?:string}} input
 * @param {object} options
 */
export function parseScreenTextToTiemposV2(input, options = {}) {
  const isObj = input && typeof input === "object";
  const source = isObj ? input.source || "accessibility" : "accessibility";
  const contactHint = isObj ? input.contactHint || null : null;
  const isOcr = source === "ocr";

  const rawText = isObj
    ? input.rawText || (Array.isArray(input.blocks) ? input.blocks.join("\n") : "")
    : String(input || "");

  const limits = {
    minBet: options.minBet ?? 100,
    maxBet: options.maxBet ?? 50000,
    step: options.step ?? 50,
  };

  const rawLines = rawText
    .split(/\r?\n/)
    .flatMap((l) => l.split(/\s*[;|]\s*/))
    .map((l) => l.trim())
    .filter(Boolean);

  const plays = [];
  const unparsedLines = [];
  let detectedTotalHint = null;
  let activeHeaderAmount = null;
  let activeHeaderRevAmount = 0;
  let seq = 1;

  const nextId = () => `cap_${seq++}`;

  const headerRegex = new RegExp(
    `^(?:de|a|con|todos\\s+de|todos\\s+a|montos?\\s+de|jugadas?\\s+de)\\s*${AMOUNT_PATTERN_SRC}(?:\\s*(?:y|con|\\+)\\s*${AMOUNT_PATTERN_SRC}\\s*(?:reventados?|rev\\.?))?\\s*(?:c\\/u|cada\\s+uno)?\\s*:?\\s*$`,
    "i",
  );
  const headerTrailingCuRegex = new RegExp(
    `^${AMOUNT_PATTERN_SRC}\\s*(?:c\\/u|cada\\s+uno)\\s*:?\\s*$`,
    "i",
  );

  for (const originalLine of rawLines) {
    const cleaned = cleanLine(originalLine, isOcr);
    if (!cleaned) continue;

    const lower = cleaned.toLowerCase();
    if (UI_NOISE_EXACT.has(lower)) continue;

    // 1. Detectar línea de total declarado
    const totalMatch = cleaned.match(TOTAL_LINE_REGEX);
    if (totalMatch) {
      const totalVal = parseAmountToken(totalMatch[1]);
      if (totalVal !== null) {
        detectedTotalHint = totalVal;
      }
      activeHeaderAmount = null;
      activeHeaderRevAmount = 0;
      continue;
    }

    // 2. Detectar encabezado de monto para bloque ("De 500:", "A 1000 y 500 rev:")
    const hMatch = cleaned.match(headerRegex) || cleaned.match(headerTrailingCuRegex);
    if (hMatch) {
      const headerAmt = parseAmountToken(hMatch[1]);
      if (isLikelyAmount(headerAmt, 50)) {
        activeHeaderAmount = headerAmt;
        activeHeaderRevAmount = hMatch[2] ? parseAmountToken(hMatch[2]) || 0 : 0;
        continue;
      }
    }

    // 3. Si hay un encabezado de bloque activo y la línea contiene solo números (ej. "05" o "12, 34, 89")
    if (activeHeaderAmount !== null) {
      const blockNums = parseNumberList(cleaned, false);
      if (blockNums.length > 0) {
        for (const num of blockNums) {
          plays.push(
            buildPlayObject({
              id: nextId(),
              betType: "EXACTO",
              selection: num,
              amount: activeHeaderAmount,
              reventadosAmount: activeHeaderRevAmount,
              sourceLine: originalLine,
              confidence: "high",
              limits,
            }),
          );
        }
        continue;
      }
    }

    // 4. Extraer extras inline (Multi-X, Mega, Reventados, Reversible)
    const extras = extractInlineExtras(cleaned);
    let core = extras.rest;

    // 5. Detectar PRIMERO / TERMINACION (1 dígito 0-9)
    const primeroRegex = new RegExp(
      `^(?:primero|1ro|1°|primer)\\s*(?:#|el)?\\s*(\\d)\\s*(?:[-:=x]|de|con|a)?\\s*${AMOUNT_PATTERN_SRC}$`,
      "i",
    );
    const primeroPostRegex = new RegExp(
      `^(\\d)\\s+(?:primero|1ro|1°|primer)\\s*(?:[-:=x]|de|con|a)?\\s*${AMOUNT_PATTERN_SRC}$`,
      "i",
    );
    const termRegex = new RegExp(
      `^(?:terminaci[oó]n|term\\.?|[uú]ltimo|ult\\.?)\\s*(?:#|el)?\\s*(\\d)\\s*(?:[-:=x]|de|con|a)?\\s*${AMOUNT_PATTERN_SRC}$`,
      "i",
    );
    const termPostRegex = new RegExp(
      `^(\\d)\\s+(?:terminaci[oó]n|term\\.?|[uú]ltimo|ult\\.?)\\s*(?:[-:=x]|de|con|a)?\\s*${AMOUNT_PATTERN_SRC}$`,
      "i",
    );

    const pMatch = core.match(primeroRegex) || core.match(primeroPostRegex);
    if (pMatch) {
      const amt = parseAmountToken(pMatch[2]);
      if (isLikelyAmount(amt, 50)) {
        plays.push(
          buildPlayObject({
            id: nextId(),
            betType: "PRIMERO",
            selection: String(parseInt(pMatch[1], 10)),
            amount: amt,
            sourceLine: originalLine,
            confidence: "high",
            warnings: extras.warnings,
            limits,
          }),
        );
        continue;
      }
    }

    const tMatch = core.match(termRegex) || core.match(termPostRegex);
    if (tMatch) {
      const amt = parseAmountToken(tMatch[2]);
      if (isLikelyAmount(amt, 50)) {
        plays.push(
          buildPlayObject({
            id: nextId(),
            betType: "TERMINACION",
            selection: String(parseInt(tMatch[1], 10)),
            amount: amt,
            sourceLine: originalLine,
            confidence: "high",
            warnings: extras.warnings,
            limits,
          }),
        );
        continue;
      }
    }

    // 6. Formato abreviado CR con barra para reventado: "45 1000/500" o "45 - 500/500"
    const slashRevRegex = new RegExp(
      `^([0-9,\\sy-]+?)\\s*(?:[-:=x]|de|con)?\\s*${AMOUNT_PATTERN_SRC}\\s*/\\s*${AMOUNT_PATTERN_SRC}\\s*$`,
      "i",
    );
    const slashMatch = core.match(slashRevRegex);
    if (slashMatch) {
      const baseAmt = parseAmountToken(slashMatch[2]);
      const revAmt = parseAmountToken(slashMatch[3]);
      const nums = parseNumberList(slashMatch[1], false);
      if (nums.length > 0 && isLikelyAmount(baseAmt, 50) && isLikelyAmount(revAmt, 50)) {
        for (const num of nums) {
          plays.push(
            buildPlayObject({
              id: nextId(),
              betType: "EXACTO",
              selection: num,
              amount: baseAmt,
              reventadosAmount: revAmt,
              megaAmount: extras.megaAmount,
              megaSelection: extras.megaSelection,
              multiplier: extras.multiplier,
              sourceLine: originalLine,
              confidence: "high",
              warnings: extras.warnings,
              limits,
            }),
          );
        }
        continue;
      }
    }

    // 7. Formato Monto-Primero: "1000 al 45", "1000 del 67 y 45", "₡500 a los 12, 34 y 56", "500 para el 08"
    const amountFirstRegex = new RegExp(
      `^${AMOUNT_PATTERN_SRC}\\s*(?:c\\/u\\s*)?(?:al|a\\s+los|a\\s+las|a\\s+el|a|del|de\\s+los|de\\s+las|de\\s+el|de|para\\s+el|para\\s+los|para\\s+las|para|en\\s+el|en\\s+los|en)\\s+(.+)$`,
      "i",
    );
    const afMatch = core.match(amountFirstRegex);
    if (afMatch) {
      const amt = parseAmountToken(afMatch[1]);
      const nums = parseNumberList(afMatch[2], false);
      if (nums.length > 0 && isLikelyAmount(amt, 50)) {
        const revAmt =
          extras.reventadosAmount > 0
            ? extras.reventadosAmount
            : extras.implicitReventadoFlag
              ? amt
              : 0;
        const betType =
          extras.explicitReversible || (extras.ambiguousRevKeyword && revAmt === 0)
            ? "REVERSIBLE"
            : "EXACTO";
        const warns = [...extras.warnings];
        let conf = "high";
        if (extras.ambiguousRevKeyword && revAmt === 0) {
          warns.push("'rev' con un solo monto: verifica Reversible vs Reventado");
          conf = "medium";
        }
        for (const num of nums) {
          plays.push(
            buildPlayObject({
              id: nextId(),
              betType,
              selection: num,
              amount: amt,
              reventadosAmount: revAmt,
              megaAmount: extras.megaAmount,
              megaSelection: extras.megaSelection,
              multiplier: extras.multiplier,
              sourceLine: originalLine,
              confidence: conf,
              warnings: warns,
              limits,
            }),
          );
        }
        continue;
      }
    }

    // 8. Formato Número(s)-Primero: "45 - 1000", "45 1000", "12, 34, 56 de 500 c/u"
    const cleanCore = core.replace(/\b(?:c\/u|cada\s+uno|pesos|colones)\b/gi, "").trim();
    const numFirstRegex = new RegExp(
      `^(.+?)\\s*(?:[-:=x×]|\\bde\\b|\\bcon\\b|\\ba\\b|\\s)\\s*${AMOUNT_PATTERN_SRC}\\s*$`,
      "i",
    );
    const nfMatch = cleanCore.match(numFirstRegex);
    if (nfMatch) {
      const amt = parseAmountToken(nfMatch[2]);
      const nums = parseNumberList(nfMatch[1], false);
      if (nums.length > 0 && isLikelyAmount(amt, 50)) {
        const revAmt =
          extras.reventadosAmount > 0
            ? extras.reventadosAmount
            : extras.implicitReventadoFlag
              ? amt
              : 0;
        const betType =
          extras.explicitReversible || (extras.ambiguousRevKeyword && revAmt === 0)
            ? "REVERSIBLE"
            : "EXACTO";
        const warns = [...extras.warnings];
        let conf = extras.implicitReventadoFlag ? "medium" : "high";
        if (extras.ambiguousRevKeyword && revAmt === 0) {
          warns.push("'rev' con un solo monto: verifica Reversible vs Reventado");
          conf = "medium";
        }
        for (const num of nums) {
          plays.push(
            buildPlayObject({
              id: nextId(),
              betType,
              selection: num,
              amount: amt,
              reventadosAmount: revAmt,
              megaAmount: extras.megaAmount,
              megaSelection: extras.megaSelection,
              multiplier: extras.multiplier,
              sourceLine: originalLine,
              confidence: conf,
              warnings: warns,
              limits,
            }),
          );
        }
        continue;
      }
    }

    // Línea no parseable: si contenía letras relevantes, reiniciar encabezado de bloque
    if (/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/.test(cleaned)) {
      activeHeaderAmount = null;
      activeHeaderRevAmount = 0;
    }
    unparsedLines.push(originalLine);
  }

  const computedTotal = plays.reduce(
    (sum, p) =>
      sum +
      Number(p.amount || 0) +
      Number(p.reventadosAmount || 0) +
      Number(p.megaAmount || 0) +
      (p.multiplier ? Number(p.multiplierAmount || 0) : 0),
    0,
  );

  return {
    plays,
    unparsedLines,
    detectedTotalHint,
    computedTotal,
    source,
    contactHint,
    rawText,
  };
}
