/**
 * Utilidades compartidas para resolver configuración, colores y pagos
 * de las bolitas de la tómbola de Reventados (drum[]).
 */

const COLOR_FAMILIES = [
  {
    key: "BLANCA",
    defaultLabel: "Blanca",
    keywords: ["BLANC", "WHITE"],
    hex: "#FFFFFF",
    dotBorder: "#94A3B8",
    pillBg: "#FFFFFF",
    pillBorder: "#CBD5E1",
    textColor: "#334155",
  },
  {
    key: "ROJA",
    defaultLabel: "Roja",
    keywords: ["ROJ", "RED"],
    hex: "#DC2626",
    dotBorder: "#B91C1C",
    pillBg: "#FEF2F2",
    pillBorder: "#FCA5A5",
    textColor: "#DC2626",
  },
  {
    key: "GRIS",
    defaultLabel: "Gris",
    keywords: ["GRIS", "GRAY", "GREY"],
    hex: "#64748B",
    dotBorder: "#475569",
    pillBg: "#F1F5F9",
    pillBorder: "#94A3B8",
    textColor: "#334155",
  },
  {
    key: "AMARILLA",
    defaultLabel: "Amarilla",
    keywords: ["AMARILL", "YELLOW"],
    hex: "#EAB308",
    dotBorder: "#CA8A04",
    pillBg: "#FEFCE8",
    pillBorder: "#FDE047",
    textColor: "#A16207",
  },
  {
    key: "DORADA",
    defaultLabel: "Dorada",
    keywords: ["DORAD", "GOLD"],
    hex: "#D97706",
    dotBorder: "#B45309",
    pillBg: "#FFFBEB",
    pillBorder: "#FCD34D",
    textColor: "#B45309",
  },
  {
    key: "VERDE",
    defaultLabel: "Verde",
    keywords: ["VERD", "GREEN"],
    hex: "#16A34A",
    dotBorder: "#15803D",
    pillBg: "#F0FDF4",
    pillBorder: "#86EFAC",
    textColor: "#15803D",
  },
  {
    key: "AZUL",
    defaultLabel: "Azul",
    keywords: ["AZUL", "BLUE"],
    hex: "#2563EB",
    dotBorder: "#1D4ED8",
    pillBg: "#EFF6FF",
    pillBorder: "#93C5FD",
    textColor: "#1D4ED8",
  },
  {
    key: "NARANJA",
    defaultLabel: "Naranja",
    keywords: ["NARANJ", "ORANGE"],
    hex: "#EA580C",
    dotBorder: "#C2410C",
    pillBg: "#FFF7ED",
    pillBorder: "#FDBA74",
    textColor: "#C2410C",
  },
  {
    key: "MORADA",
    defaultLabel: "Morada",
    keywords: ["MORAD", "VIOLET", "PURP"],
    hex: "#7C3AED",
    dotBorder: "#6D28D9",
    pillBg: "#F5F3FF",
    pillBorder: "#C4B5FD",
    textColor: "#6D28D9",
  },
  {
    key: "NEGRA",
    defaultLabel: "Negra",
    keywords: ["NEGR", "BLACK"],
    hex: "#0F172A",
    dotBorder: "#0F172A",
    pillBg: "#F1F5F9",
    pillBorder: "#64748B",
    textColor: "#0F172A",
  },
];

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function normalizeHex6(hex) {
  const clean = String(hex || "").trim();
  if (!HEX_COLOR_RE.test(clean)) return null;
  if (clean.length === 4) {
    const [, r, g, b] = clean;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return clean.slice(0, 7).toUpperCase();
}

function getRelativeLuminance(hex6) {
  if (!hex6) return 0.5;
  const r = parseInt(hex6.slice(1, 3), 16) / 255;
  const g = parseInt(hex6.slice(3, 5), 16) / 255;
  const b = parseInt(hex6.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getReventadosExtraConfig(sorteo) {
  if (!sorteo) return null;
  const fromBetTypes = (sorteo.betTypes || [])
    .flatMap((bt) => bt.extras || [])
    .find((e) => e.code === "REVENTADOS");
  const fromExtras = Array.isArray(sorteo.extras)
    ? sorteo.extras.find((e) => e.code === "REVENTADOS")
    : null;
  return fromBetTypes || fromExtras || sorteo.extraConfig?.reventados || null;
}

export function getReventadosDrumBalls(sorteo) {
  const extra = getReventadosExtraConfig(sorteo);
  return Array.isArray(extra?.drum) ? extra.drum : [];
}

export function getDrumBallIdentifier(ball) {
  if (!ball) return "";
  if (typeof ball === "string") return ball.trim().toUpperCase();
  return String(ball.code || ball.ball || ball.label || ball.name || "")
    .trim()
    .toUpperCase();
}

export function getDrumBallLabel(ball) {
  if (!ball) return "";
  if (typeof ball === "string") return ball.trim();
  return String(
    ball.label || ball.name || ball.code || ball.ball || "",
  ).trim();
}

export function getDrumBallPayout(ball) {
  if (!ball || typeof ball !== "object") return 0;
  const raw = ball.payout ?? ball.multiplier ?? ball.payoutRate ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

export function matchColorFamily(ballOrText) {
  const rawText =
    typeof ballOrText === "string"
      ? ballOrText
      : `${ballOrText?.code || ""} ${ballOrText?.ball || ""} ${ballOrText?.label || ""} ${ballOrText?.name || ""}`;
  const upper = String(rawText || "").toUpperCase();
  if (!upper.trim()) return null;
  return (
    COLOR_FAMILIES.find((fam) =>
      fam.keywords.some((kw) => upper.includes(kw)),
    ) || null
  );
}

export function findDrumBall(drum = [], query) {
  if (!Array.isArray(drum) || drum.length === 0 || !query) return null;
  const qUpper = String(query).trim().toUpperCase();
  if (!qUpper) return null;

  const exact = drum.find((b) => {
    const candidates = [b.code, b.ball, b.label, b.name]
      .filter(Boolean)
      .map((v) => String(v).trim().toUpperCase());
    return candidates.includes(qUpper);
  });
  if (exact) return exact;

  const qFamily = matchColorFamily(qUpper);
  if (qFamily) {
    const byFamily = drum.find(
      (b) => matchColorFamily(b)?.key === qFamily.key,
    );
    if (byFamily) return byFamily;
  }

  return null;
}

/**
 * Resuelve los colores visuales (punto + píldora + texto) de una bolita,
 * respetando `ball.color` cuando viene del endpoint y aplicando un fallback
 * consistente por nombre/código cuando no viene.
 */
export function resolveDrumBallAppearance(ball) {
  const family = matchColorFamily(ball);
  const rawHex = normalizeHex6(ball?.color);
  const dotColor = rawHex || family?.hex || "#94A3B8";
  const lum = getRelativeLuminance(dotColor);
  const isNearWhite = lum >= 0.88;

  if (family) {
    return {
      key: family.key,
      defaultLabel: family.defaultLabel,
      dotColor,
      dotBorder: isNearWhite ? "#94A3B8" : family.dotBorder,
      pillBg: family.pillBg,
      pillBorder: family.pillBorder,
      textColor: family.textColor,
    };
  }

  if (rawHex) {
    if (isNearWhite) {
      return {
        key: "BLANCA",
        defaultLabel: "Blanca",
        dotColor: rawHex,
        dotBorder: "#94A3B8",
        pillBg: "#FFFFFF",
        pillBorder: "#CBD5E1",
        textColor: "#334155",
      };
    }

    const isBrightLight = lum >= 0.65;
    return {
      key: getDrumBallIdentifier(ball) || "CUSTOM",
      defaultLabel: getDrumBallLabel(ball) || "Bolita",
      dotColor: rawHex,
      dotBorder: isBrightLight ? "rgba(15, 23, 42, 0.28)" : rawHex,
      pillBg: `${rawHex}16`,
      pillBorder: `${rawHex}75`,
      textColor: isBrightLight ? "#334155" : rawHex,
    };
  }

  return {
    key: getDrumBallIdentifier(ball) || "CUSTOM",
    defaultLabel: getDrumBallLabel(ball) || "Bolita",
    dotColor: "#94A3B8",
    dotBorder: "#64748B",
    pillBg: "#F8FAFC",
    pillBorder: "#CBD5E1",
    textColor: "#334155",
  };
}
