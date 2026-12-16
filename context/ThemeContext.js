// context/ThemeContext.js
import React, { createContext, useState, useContext, useEffect, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar, Platform, StyleSheet } from "react-native";
import { MD3LightTheme, MD3DarkTheme } from "react-native-paper";

const ASYNC_KEY = "appTheme";

export const LIGHT_COLORS = {
  background: "#F8FAFC",
  surface: "#FFFFFF",
  surfaceSubtle: "#F1F5F9",
  surfaceMuted: "#E2E8F0",
  rowAlt: "#F8FAFC",
  inputBg: "#FFFFFF",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  divider: "#F1F5F9",
  text: "#0F172A",
  textSecondary: "#475569",
  textMuted: "#64748B",
  placeholder: "#94A3B8",
  icon: "#64748B",
  backdrop: "rgba(0, 0, 0, 0.5)",
  chipBg: "#F1F5F9",
  chipText: "#334155",
  headerBorder: "rgba(255, 255, 255, 0.12)",
};

export const DARK_COLORS = {
  background: "#0B0B0D",
  surface: "#141418",
  surfaceSubtle: "#1C1C22",
  surfaceMuted: "#26262E",
  rowAlt: "#18181D",
  inputBg: "#1A1A20",
  border: "#27272F",
  borderStrong: "#383844",
  divider: "#23232B",
  text: "#F4F4F5",
  textSecondary: "#A1A1AA",
  textMuted: "#71717A",
  placeholder: "#71717A",
  icon: "#A1A1AA",
  backdrop: "rgba(0, 0, 0, 0.72)",
  chipBg: "#222229",
  chipText: "#E4E4E7",
  headerBorder: "#32323D",
};

const BASE_THEMES = {
  // Temas claros (fondo suave)
  menta: {
    key: "menta",
    name: "Menta",
    primary: "#1B8755",   // header / selectores: verde esmeralda
    secondary: "#E6F4EA", // background: verde menta suave
    isDarkSecondary: false,
  },
  rojo: {
    key: "rojo",
    name: "Rojo",
    primary: "#DC2626",   // header / selectores: rojo clásico
    secondary: "#FEF2F2", // background: rojo pastel muy suave
    isDarkSecondary: false,
  },
  rosa: {
    key: "rosa",
    name: "Rosa",
    primary: "#DB2777",   // header / selectores: rosa vivo
    secondary: "#FDF2F8", // background: rosa pastel suave
    isDarkSecondary: false,
  },
  pizarra: {
    key: "pizarra",
    name: "Pizarra",
    primary: "#334155",   // header / selectores: gris pizarra
    secondary: "#F1F5F9", // background: gris humo claro
    isDarkSecondary: false,
  },

  // Temas oscuros (fondo profundo)
  negro: {
    key: "negro",
    name: "Negro",
    primary: "#121212",   // header / selectores: negro
    secondary: "#2A2A2E", // background: gris carbón oscuro
    isDarkSecondary: true,
  },
  azul: {
    key: "azul",
    name: "Azul Noche",
    primary: "#1D4ED8",   // header / selectores: azul vibrante
    secondary: "#0F172A", // background: azul marino oscuro
    isDarkSecondary: true,
  },
  teal: {
    key: "teal",
    name: "Teal Oscuro",
    primary: "#0D9488",   // header / selectores: teal
    secondary: "#0B2522", // background: verde azulado oscuro
    isDarkSecondary: true,
  },
  morado: {
    key: "morado",
    name: "Morado Oscuro",
    primary: "#7C3AED",   // header / selectores: violeta vibrante
    secondary: "#1E1238", // background: morado oscuro
    isDarkSecondary: true,
  },
  vino: {
    key: "vino",
    name: "Vino Oscuro",
    primary: "#BE123C",   // header / selectores: vino / borgoña
    secondary: "#280D16", // background: vino oscuro
    isDarkSecondary: true,
  },
  dark: {
    key: "dark",
    name: "Dark",
    primary: "#25252D",   // header / selectores / tablas: gris carbón elevado estilo Windows Dark
    secondary: "#0E0E11", // sidebar / fondo: casi negro
    isDarkSecondary: true,
    isDarkMode: true,
  },
  bosque: {
    key: "bosque",
    name: "Bosque Oscuro",
    primary: "#15803D",   // header / selectores: verde bosque
    secondary: "#0D1F15", // background: verde noche oscuro
    isDarkSecondary: true,
  },
  ambar: {
    key: "ambar",
    name: "Ámbar Oscuro",
    primary: "#B45309",   // header / selectores: ámbar / dorado
    secondary: "#1F160C", // background: marrón ámbar oscuro
    isDarkSecondary: true,
  },
};

export const THEMES = Object.fromEntries(
  Object.entries(BASE_THEMES).map(([k, t]) => [
    k,
    {
      ...t,
      isDarkMode: Boolean(t.isDarkMode),
      colors: t.isDarkMode ? DARK_COLORS : LIGHT_COLORS,
      accentText: t.isDarkMode ? "#E4E4E7" : t.primary,
      accentTint: t.isDarkMode ? "rgba(255, 255, 255, 0.09)" : `${t.primary}18`,
    },
  ]),
);

const THEME_ALIASES = {
  oscuro: "negro",
  verdeazul: "teal",
  azulclaro: "azul",
  naranja: "ambar",
  grafito: "dark",
};

const DEFAULT_THEME = THEMES.menta;

export const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState(DEFAULT_THEME);
  const [desktopDrawerOffset, setDesktopDrawerOffset] = useState(0);

  const paperTheme = useMemo(() => {
    const base = theme.isDarkMode ? MD3DarkTheme : MD3LightTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.primary,
        background: theme.colors.background,
        surface: theme.colors.surface,
        surfaceVariant: theme.colors.surfaceSubtle,
        onSurface: theme.colors.text,
        onSurfaceVariant: theme.colors.textSecondary,
        outline: theme.colors.border,
        backdrop: theme.colors.backdrop,
      },
    };
  }, [theme]);

  // Cargar tema guardado al iniciar
  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedKey = await AsyncStorage.getItem(ASYNC_KEY);
        const resolvedKey = THEME_ALIASES[savedKey] || savedKey;
        if (resolvedKey && THEMES[resolvedKey]) {
          setThemeState(THEMES[resolvedKey]);
        }
      } catch (err) {
        console.error("Error cargando tema:", err);
      }
    };
    loadTheme();
  }, []);

  const updateAndroidStatusBar = (color) => {
    if (Platform.OS === "android") {
      try {
        StatusBar.setBackgroundColor(color, false);
        StatusBar.setBarStyle("light-content", false);
      } catch (err) {
        console.error("Error sincronizando StatusBar:", err);
      }
    }
  };

  // Sincronizar StatusBar de Android con el color primario del tema
  useEffect(() => {
    updateAndroidStatusBar(theme.primary);
  }, [theme.primary]);

  const setTheme = async (themeKey) => {
    const resolvedKey = THEME_ALIASES[themeKey] || themeKey;
    if (!THEMES[resolvedKey]) return;
    const nextTheme = THEMES[resolvedKey];
    setThemeState(nextTheme);
    updateAndroidStatusBar(nextTheme.primary);
    try {
      await AsyncStorage.setItem(ASYNC_KEY, resolvedKey);
    } catch (err) {
      console.error("Error guardando tema:", err);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        THEMES,
        paperTheme,
        desktopDrawerOffset,
        setDesktopDrawerOffset,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);

// --- Adaptador automático de StyleSheet para modo oscuro (tema "Dark") ---
const DARK_BG_MAP = {
  "#FFFFFF": DARK_COLORS.surface,
  "#FFF": DARK_COLORS.surface,
  WHITE: DARK_COLORS.surface,
  "#F8FAFC": DARK_COLORS.background,
  "#F9FAFB": DARK_COLORS.background,
  "#FAFAFA": DARK_COLORS.background,
  "#EEF2F6": DARK_COLORS.background,
  "#F4F3F4": DARK_COLORS.background,
  "#F5F7FA": DARK_COLORS.background,
  "#F1F5F9": DARK_COLORS.surfaceSubtle,
  "#F3F4F6": DARK_COLORS.surfaceSubtle,
  "#E2E8F0": DARK_COLORS.surfaceMuted,
  "#E5E7EB": DARK_COLORS.surfaceMuted,
  "#CBD5E1": DARK_COLORS.borderStrong,
  "#0F172A": "#2B2B34",
  "#1E293B": "#2B2B34",
  "#FEF3C7": "rgba(245, 158, 11, 0.16)",
  "#FFFBEB": "rgba(245, 158, 11, 0.14)",
  "#FEF2F2": "rgba(239, 68, 68, 0.15)",
  "#FEE2E2": "rgba(239, 68, 68, 0.18)",
  "#DCFCE7": "rgba(34, 197, 94, 0.16)",
  "#ECFDF5": "rgba(34, 197, 94, 0.14)",
  "#F0FDF4": "rgba(34, 197, 94, 0.14)",
  "#EFF6FF": "rgba(59, 130, 246, 0.16)",
  "#E7F0FD": "rgba(59, 130, 246, 0.16)",
  "#DBEAFE": "rgba(59, 130, 246, 0.18)",
  "#F3E8FF": "rgba(168, 85, 247, 0.16)",
  "#F5F3FF": "rgba(168, 85, 247, 0.14)",
  "#FDF2F8": "rgba(236, 72, 153, 0.15)",
};

const DARK_BORDER_MAP = {
  "#E2E8F0": DARK_COLORS.border,
  "#E5E7EB": DARK_COLORS.border,
  "#F1F5F9": DARK_COLORS.divider,
  "#EEF2F6": DARK_COLORS.border,
  "#CBD5E1": DARK_COLORS.borderStrong,
  "#D1D5DB": DARK_COLORS.borderStrong,
  "#FFFFFF": DARK_COLORS.surface,
  "#FFF": DARK_COLORS.surface,
  "#FDE68A": "rgba(245, 158, 11, 0.35)",
  "#FCD34D": "rgba(245, 158, 11, 0.4)",
  "#FECACA": "rgba(239, 68, 68, 0.35)",
  "#FCA5A5": "rgba(239, 68, 68, 0.4)",
  "#A7F3D0": "rgba(34, 197, 94, 0.35)",
  "#86EFAC": "rgba(34, 197, 94, 0.38)",
  "#BBF7D0": "rgba(34, 197, 94, 0.35)",
  "#BFDBFE": "rgba(59, 130, 246, 0.35)",
};

const DARK_TEXT_MAP = {
  "#0F172A": DARK_COLORS.text,
  "#1E293B": DARK_COLORS.text,
  "#111827": DARK_COLORS.text,
  "#000000": DARK_COLORS.text,
  "#000": DARK_COLORS.text,
  "#121212": DARK_COLORS.text,
  "#334155": "#E4E4E7",
  "#374151": "#E4E4E7",
  "#475569": DARK_COLORS.textSecondary,
  "#4B5563": DARK_COLORS.textSecondary,
  "#64748B": DARK_COLORS.textSecondary,
  "#6B7280": DARK_COLORS.textSecondary,
  "#94A3B8": DARK_COLORS.textMuted,
  "#9CA3AF": DARK_COLORS.textMuted,
  "#B45309": "#FBBF24",
  "#92400E": "#FBBF24",
  "#D97706": "#FBBF24",
  "#DC2626": "#F87171",
  "#B91C1C": "#F87171",
  "#EF4444": "#F87171",
  "#16A34A": "#4ADE80",
  "#15803D": "#4ADE80",
  "#059669": "#34D399",
  "#047857": "#34D399",
  "#065F46": "#34D399",
  "#1B8755": "#4ADE80",
  "#2563EB": "#60A5FA",
  "#1D4ED8": "#60A5FA",
  "#7C3AED": "#C084FC",
  "#6D28D9": "#C084FC",
  "#7E22CE": "#C084FC",
};

const BORDER_COLOR_KEYS = [
  "borderColor",
  "borderTopColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderRightColor",
];

const darkStylesCache = new WeakMap();

const normalizeColorKey = (val) =>
  typeof val === "string" ? val.trim().toUpperCase() : null;

const isRowAltKey = (styleKey) => /alt|zebra/i.test(styleKey);
const isSubtleCardKey = (styleKey) =>
  /input|chip|pill|badge|box|bar|footer|summary|banner|strip|section|tile|item|cell|btn|button|tab|toggle|search/i.test(
    styleKey,
  );
const isTicketPaperKey = (styleKey) => /paper|receipt/i.test(styleKey);

const transformStyleObjectForDark = (styleKey, rawStyle) => {
  const flat = StyleSheet.flatten(rawStyle);
  if (!flat || typeof flat !== "object") return rawStyle;
  if (isTicketPaperKey(styleKey)) return flat;

  let changed = false;
  const next = { ...flat };

  if (typeof next.backgroundColor === "string") {
    const key = normalizeColorKey(next.backgroundColor);
    if (key && DARK_BG_MAP[key]) {
      if (key === "#F8FAFC" && isRowAltKey(styleKey)) {
        next.backgroundColor = DARK_COLORS.rowAlt;
      } else if (key === "#F8FAFC" && isSubtleCardKey(styleKey)) {
        next.backgroundColor = DARK_COLORS.surfaceSubtle;
      } else {
        next.backgroundColor = DARK_BG_MAP[key];
      }
      changed = true;
    } else if (next.backgroundColor === "rgba(0, 0, 0, 0.5)") {
      next.backgroundColor = DARK_COLORS.backdrop;
      changed = true;
    }
  }

  for (const bKey of BORDER_COLOR_KEYS) {
    if (typeof next[bKey] === "string") {
      const key = normalizeColorKey(next[bKey]);
      if (key && DARK_BORDER_MAP[key]) {
        next[bKey] = DARK_BORDER_MAP[key];
        changed = true;
      }
    }
  }

  if (typeof next.color === "string") {
    const key = normalizeColorKey(next.color);
    if (key && DARK_TEXT_MAP[key]) {
      next.color = DARK_TEXT_MAP[key];
      changed = true;
    }
  }

  return changed ? next : flat;
};

export const useThemedStyles = (baseStyles, preserveKeys) => {
  const { theme } = useTheme();
  const isDarkMode = Boolean(theme?.isDarkMode);

  return useMemo(() => {
    if (!isDarkMode || !baseStyles) return baseStyles;

    const hasPreserve = Array.isArray(preserveKeys) && preserveKeys.length > 0;
    if (!hasPreserve && darkStylesCache.has(baseStyles)) {
      return darkStylesCache.get(baseStyles);
    }

    const preserveSet = hasPreserve ? new Set(preserveKeys) : null;
    const adapted = {};
    for (const styleKey of Object.keys(baseStyles)) {
      if (preserveSet && preserveSet.has(styleKey)) {
        adapted[styleKey] = baseStyles[styleKey];
      } else {
        adapted[styleKey] = transformStyleObjectForDark(
          styleKey,
          baseStyles[styleKey],
        );
      }
    }

    const compiled = StyleSheet.create(adapted);
    if (!hasPreserve) {
      darkStylesCache.set(baseStyles, compiled);
    }
    return compiled;
  }, [baseStyles, isDarkMode, preserveKeys]);
};
