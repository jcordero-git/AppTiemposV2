/**
 * Utilidades combinatorias y generadores de jugadas rápidas para Sorteos v2
 * (TIEMPOS_V2, MONAZOS y LOTTO).
 */

export function combinationsCount(n, k) {
  if (k < 0 || n < k) return 0;
  if (k === 0 || k === n) return 1;
  const effK = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= effK; i++) {
    result = Math.round((result * (n - effK + i)) / i);
  }
  return result;
}

/**
 * Verifica si todos los caracteres/dígitos de una cadena son distintos
 */
export function hasAllDistinctDigits(str) {
  const clean = String(str || "").replace(/[^0-9]/g, "");
  if (!clean) return false;
  return new Set(clean.split("")).size === clean.length;
}

/**
 * Formatea una entrada de 3 dígitos "123" al formato canónico de Monazos "1-2-3"
 */
export function formatMonazosSelection(rawDigits) {
  const clean = String(rawDigits || "").replace(/[^0-9]/g, "").slice(0, 3);
  if (clean.length !== 3) return clean;
  return `${clean[0]}-${clean[1]}-${clean[2]}`;
}

/**
 * Formatea un arreglo de números de Lotto [5, 12, 23, 31, 40] a ["05","12","23","31","40"] ordenados
 */
export function formatLottoBalls(numbers = []) {
  const unique = Array.from(
    new Set(
      numbers
        .map((n) => parseInt(String(n), 10))
        .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 40),
    ),
  ).sort((a, b) => a - b);
  return unique.map((n) => String(n).padStart(2, "0"));
}

/**
 * Genera N números aleatorios únicos en [min, max] para Lotto
 */
export function pickRandomLottoBalls(count = 5, min = 0, max = 40) {
  const pool = [];
  for (let i = min; i <= max; i++) pool.push(i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return formatLottoBalls(pool.slice(0, count));
}

/**
 * Generadores rápidos para TIEMPOS_V2 (00-99)
 */
export function generateTiemposParejitas() {
  return ["00", "11", "22", "33", "44", "55", "66", "77", "88", "99"];
}

export function generateTiemposTerminanEn(digit) {
  const d = String(digit).replace(/[^0-9]/g, "").slice(0, 1);
  if (d === "") return [];
  return Array.from({ length: 10 }, (_, i) => `${i}${d}`);
}

export function generateTiemposInicianCon(digit) {
  const d = String(digit).replace(/[^0-9]/g, "").slice(0, 1);
  if (d === "") return [];
  return Array.from({ length: 10 }, (_, i) => `${d}${i}`);
}

export function generateTiemposRango(desde, hasta) {
  const start = Math.max(0, Math.min(99, parseInt(desde, 10) || 0));
  const end = Math.max(0, Math.min(99, parseInt(hasta, 10) || 0));
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  const res = [];
  for (let i = lo; i <= hi; i++) {
    res.push(String(i).padStart(2, "0"));
  }
  return res;
}

/**
 * Generadores rápidos para MONAZOS (000-999)
 */
export function generateMonazosTriples() {
  return Array.from({ length: 10 }, (_, i) => `${i}-${i}-${i}`);
}

export function generateMonazosTerminanEn(suffix) {
  const clean = String(suffix || "").replace(/[^0-9]/g, "");
  if (clean.length === 2) {
    return Array.from({ length: 10 }, (_, i) => `${i}-${clean[0]}-${clean[1]}`);
  }
  if (clean.length === 1) {
    const list = [];
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 10; j++) {
        list.push(`${i}-${j}-${clean}`);
      }
    }
    return list;
  }
  return [];
}

export function generateMonazosInicianCon(prefix) {
  const clean = String(prefix || "").replace(/[^0-9]/g, "");
  if (clean.length === 2) {
    return Array.from({ length: 10 }, (_, i) => `${clean[0]}-${clean[1]}-${i}`);
  }
  if (clean.length === 1) {
    const list = [];
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 10; j++) {
        list.push(`${clean}-${i}-${j}`);
      }
    }
    return list;
  }
  return [];
}

/**
 * Parser de texto libre (WhatsApp) para TIEMPOS_V2 o MONAZOS
 * Ejemplo: "1000 al 25, 45, 88" o "25 45 88 con 1000" o "500 al 123, 456"
 */
export function parseFreeTextPlays(rawText, gameType = "TIEMPOS_V2", defaultAmount = 100) {
  if (!rawText || typeof rawText !== "string") return [];
  const lines = rawText
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedPlays = [];

  lines.forEach((line) => {
    const tokens = line.match(/\d+/g) || [];
    if (tokens.length === 0) return;

    // Detectar qué token parece un monto (>= 100 y múltiplo de 50/100)
    let amount = Number(defaultAmount) || 100;
    let selectionTokens = [...tokens];

    const firstNum = Number(tokens[0]);
    const lastNum = Number(tokens[tokens.length - 1]);

    if (
      tokens.length >= 2 &&
      firstNum >= 100 &&
      firstNum % 50 === 0 &&
      (gameType === "TIEMPOS_V2" ? tokens[0].length >= 3 : tokens[0].length >= 4 || line.toLowerCase().startsWith(tokens[0]))
    ) {
      amount = firstNum;
      selectionTokens = tokens.slice(1);
    } else if (
      tokens.length >= 2 &&
      lastNum >= 100 &&
      lastNum % 50 === 0 &&
      (gameType === "TIEMPOS_V2" ? tokens[tokens.length - 1].length >= 3 : tokens[tokens.length - 1].length >= 4)
    ) {
      amount = lastNum;
      selectionTokens = tokens.slice(0, -1);
    }

    selectionTokens.forEach((tok) => {
      if (gameType === "MONAZOS") {
        if (tok.length <= 3) {
          const padded = tok.padStart(3, "0");
          parsedPlays.push({
            selection: `${padded[0]}-${padded[1]}-${padded[2]}`,
            amount,
          });
        }
      } else {
        if (tok.length <= 2) {
          parsedPlays.push({
            selection: tok.padStart(2, "0"),
            amount,
          });
        }
      }
    });
  });

  return parsedPlays;
}
