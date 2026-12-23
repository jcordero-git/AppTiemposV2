/* global setTimeout, clearTimeout, document */
import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  useMemo,
  useEffect,
} from "react";
import {
  View,
  StyleSheet,
  Platform,
  AppState,
  Keyboard,
  TextInput,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NumericKeypadV2 from "../components/v2/NumericKeypadV2";
import { useTheme } from "./ThemeContext";

const DEFAULT_AMOUNT_KEYPAD_ASYNC_KEY = "defaultAmountKeypadMode";
const QUICK_AMOUNTS_ASYNC_KEY = "customQuickAmountSlots";

export const DEFAULT_QUICK_AMOUNT_SLOTS = [
  50, 100, 200, 300, 400, 500, 1000, 2000, 3000, 5000,
];

export function normalizeQuickAmountSlots(slots) {
  if (!Array.isArray(slots)) return [...DEFAULT_QUICK_AMOUNT_SLOTS];
  return DEFAULT_QUICK_AMOUNT_SLOTS.map((fallback, idx) => {
    const parsed = parseInt(slots[idx], 10);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 999999
      ? parsed
      : fallback;
  });
}

let ReactDOM = null;
if (Platform.OS === "web") {
  try {
    ReactDOM = require("react-dom");
  } catch (_e) {
    ReactDOM = null;
  }
}

const MODAL_HOSTED_PREFIXES = [
  "cat_",
  "precargar_",
  "historial_",
  "freeplay_",
  "restringidos_",
  "custom_amt_",
];

function isModalHostedField(fieldId) {
  if (!fieldId) return false;
  return MODAL_HOSTED_PREFIXES.some((p) => fieldId.startsWith(p));
}

const KeypadContext = createContext({
  isKeypadVisible: false,
  keypadMode: "numeric",
  activeFieldId: null,
  dockRect: null,
  allowAmountsMode: false,
  amountLimits: null,
  defaultAmountKeypadMode: "amounts",
  setDefaultAmountKeypadMode: () => {},
  quickAmountSlots: DEFAULT_QUICK_AMOUNT_SLOTS,
  setQuickAmountSlots: async () => {},
  resetQuickAmountSlots: async () => {},
  openKeypad: () => {},
  closeKeypad: () => {},
  toggleKeypad: () => {},
  updateValue: () => {},
  setDockRect: () => {},
  setAmountLimits: () => {},
  renderKeypadElement: () => null,
});

export function KeypadProvider({ children }) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isWeb = width > 710;

  const [isKeypadVisible, setIsKeypadVisible] = useState(false);
  const [keypadMode, setKeypadMode] = useState("numeric");
  const [activeFieldId, setActiveFieldId] = useState(null);
  const [dockRect, setDockRect] = useState(null);
  const [allowAmountsMode, setAllowAmountsMode] = useState(false);
  const [amountLimits, setAmountLimits] = useState(null);
  const [defaultAmountKeypadMode, setDefaultAmountKeypadModeState] =
    useState("amounts");
  const defaultAmountKeypadModeRef = useRef("amounts");
  defaultAmountKeypadModeRef.current = defaultAmountKeypadMode;
  const [quickAmountSlots, setQuickAmountSlotsState] = useState(
    DEFAULT_QUICK_AMOUNT_SLOTS,
  );

  useEffect(() => {
    const loadKeypadPreferences = async () => {
      try {
        const [savedMode, savedSlotsJson] = await Promise.all([
          AsyncStorage.getItem(DEFAULT_AMOUNT_KEYPAD_ASYNC_KEY),
          AsyncStorage.getItem(QUICK_AMOUNTS_ASYNC_KEY),
        ]);
        if (savedMode === "numeric" || savedMode === "amounts") {
          defaultAmountKeypadModeRef.current = savedMode;
          setDefaultAmountKeypadModeState(savedMode);
        }
        if (savedSlotsJson) {
          const parsedSlots = JSON.parse(savedSlotsJson);
          setQuickAmountSlotsState(normalizeQuickAmountSlots(parsedSlots));
        }
      } catch (err) {
        console.error(
          "Error cargando preferencias de teclado:",
          err,
        );
      }
    };
    loadKeypadPreferences();
  }, []);

  const setQuickAmountSlots = useCallback(async (nextSlots) => {
    const normalized = normalizeQuickAmountSlots(nextSlots);
    setQuickAmountSlotsState(normalized);
    try {
      await AsyncStorage.setItem(
        QUICK_AMOUNTS_ASYNC_KEY,
        JSON.stringify(normalized),
      );
    } catch (err) {
      console.error("Error guardando montos rápidos personalizados:", err);
    }
  }, []);

  const resetQuickAmountSlots = useCallback(async () => {
    const defaults = [...DEFAULT_QUICK_AMOUNT_SLOTS];
    setQuickAmountSlotsState(defaults);
    try {
      await AsyncStorage.removeItem(QUICK_AMOUNTS_ASYNC_KEY);
    } catch (err) {
      console.error("Error restaurando montos rápidos por defecto:", err);
    }
  }, []);

  const setDefaultAmountKeypadMode = useCallback(async (nextMode) => {
    const resolved = nextMode === "numeric" ? "numeric" : "amounts";
    defaultAmountKeypadModeRef.current = resolved;
    setDefaultAmountKeypadModeState(resolved);
    try {
      await AsyncStorage.setItem(DEFAULT_AMOUNT_KEYPAD_ASYNC_KEY, resolved);
    } catch (err) {
      console.error(
        "Error guardando modo de teclado por defecto para montos:",
        err,
      );
    }
  }, []);

  // Referencia mutable al campo activo para evitar re-renders innecesarios durante el tipeo
  const targetRef = useRef({
    fieldId: null,
    value: "",
    onChangeText: null,
    onEnter: null,
    onPressAmount: null,
    mode: "numeric",
    allowModeToggle: true,
    allowAmountsMode: false,
  });

  const openKeypad = useCallback(
    ({
      fieldId,
      value = "",
      onChangeText,
      onEnter,
      onPressKey,
      onPressDigit,
      onPressDot,
      onPressBackspace,
      onPressEnter,
      onPressAmount,
      onClose,
      mode = "numeric",
      allowModeToggle = true,
      allowAmountsMode: allowAmt = false,
      amountLimits: limitsCfg = null,
    }) => {
      const resolvedMode =
        Boolean(allowAmt) && mode === "numeric"
          ? defaultAmountKeypadModeRef.current
          : mode;
      targetRef.current = {
        fieldId,
        value: String(value ?? ""),
        onChangeText,
        onEnter,
        onPressKey,
        onPressDigit,
        onPressDot,
        onPressBackspace,
        onPressEnter,
        onPressAmount,
        onClose,
        mode: resolvedMode,
        allowModeToggle,
        allowAmountsMode: Boolean(allowAmt),
      };
      setActiveFieldId(fieldId);
      setKeypadMode(resolvedMode);
      setAllowAmountsMode(Boolean(allowAmt));
      setAmountLimits(limitsCfg || null);
      setIsKeypadVisible(true);
    },
    [],
  );

  const closeKeypad = useCallback(() => {
    const onCloseCb = targetRef.current.onClose;
    targetRef.current = {
      fieldId: null,
      value: "",
      onChangeText: null,
      onEnter: null,
      onPressKey: null,
      onPressDigit: null,
      onPressDot: null,
      onPressBackspace: null,
      onPressEnter: null,
      onPressAmount: null,
      onClose: null,
      mode: "numeric",
      allowModeToggle: true,
      allowAmountsMode: false,
    };
    setIsKeypadVisible(false);
    setActiveFieldId(null);
    setAllowAmountsMode(false);
    setAmountLimits(null);
    try {
      if (Platform.OS === "web") {
        if (typeof document !== "undefined") {
          const el = document.activeElement;
          const tag = el?.tagName?.toUpperCase?.();
          if (
            el &&
            typeof el.blur === "function" &&
            (tag === "INPUT" || tag === "TEXTAREA")
          ) {
            el.blur();
          }
        }
      } else {
        const focused = TextInput?.State?.currentlyFocusedInput?.();
        if (focused) {
          TextInput.State.blurTextInput?.(focused);
        }
      }
    } catch (_e) {
      // Ignorar errores al limpiar foco al cerrar teclado
    }
    if (onCloseCb) {
      onCloseCb();
    }
  }, []);

  const toggleKeypad = useCallback(
    (config) => {
      if (isKeypadVisible && activeFieldId === config.fieldId) {
        closeKeypad();
      } else {
        openKeypad(config);
      }
    },
    [isKeypadVisible, activeFieldId, closeKeypad, openKeypad],
  );

  const updateValue = useCallback((fieldId, newValue) => {
    if (targetRef.current.fieldId === fieldId) {
      targetRef.current.value = String(newValue ?? "");
    }
  }, []);

  // Manejadores de pulsaciones del teclado digital
  const handlePressKey = useCallback((char) => {
    const target = targetRef.current;
    if (target.onPressKey) {
      target.onPressKey(char);
      return;
    }
    if (/^\d$/.test(char) && target.onPressDigit) {
      target.onPressDigit(Number(char));
      return;
    }
    if (char === "." && target.onPressDot) {
      target.onPressDot();
      return;
    }
    if (target.onChangeText) {
      const curr = target.value || "";
      const next = curr + char;
      target.value = next;
      target.onChangeText(next);
    }
  }, []);

  const handlePressDigit = useCallback((d) => {
    const target = targetRef.current;
    if (target.onPressDigit) {
      target.onPressDigit(d);
      return;
    }
    if (target.onPressKey) {
      target.onPressKey(String(d));
      return;
    }
    if (target.onChangeText) {
      const curr = target.value || "";
      const next = curr + String(d);
      target.value = next;
      target.onChangeText(next);
    }
  }, []);

  const handlePressDot = useCallback(() => {
    const target = targetRef.current;
    if (target.onPressDot) {
      target.onPressDot();
      return;
    }
    if (target.onPressKey) {
      target.onPressKey(".");
      return;
    }
    if (target.onChangeText) {
      const curr = target.value || "";
      if (!curr.includes(".")) {
        const next = curr ? curr + "." : "0.";
        target.value = next;
        target.onChangeText(next);
      }
    }
  }, []);

  const handlePressBackspace = useCallback(() => {
    const target = targetRef.current;
    if (target.onPressBackspace) {
      target.onPressBackspace();
      return;
    }
    if (target.onChangeText) {
      const curr = target.value || "";
      if (curr.length > 0) {
        const next = curr.slice(0, -1);
        target.value = next;
        target.onChangeText(next);
      }
    }
  }, []);

  const handlePressEnter = useCallback(() => {
    const target = targetRef.current;
    if (target.onEnter) {
      target.onEnter(target.value);
    } else if (target.onPressEnter) {
      target.onPressEnter();
    }
  }, []);

  const handlePressAmount = useCallback((amount) => {
    const target = targetRef.current;
    if (target.onPressAmount) {
      target.onPressAmount(amount);
      return;
    }
    if (target.onChangeText) {
      const currNum = Number(target.value || 0);
      const base = Number.isFinite(currNum) ? currNum : 0;
      const nextNum = base + Number(amount || 0);
      const next = String(nextNum);
      target.value = next;
      target.onChangeText(next);
    }
  }, []);

  const renderKeypadElement = useCallback(
    (extraStyle) => (
      <NumericKeypadV2
        mode={keypadMode}
        activeFieldId={activeFieldId}
        onPressKey={handlePressKey}
        onPressDigit={handlePressDigit}
        onPressDot={handlePressDot}
        onPressBackspace={handlePressBackspace}
        onPressEnter={handlePressEnter}
        onPressAmount={handlePressAmount}
        onClose={closeKeypad}
        primaryColor={theme?.primary || "#1B8755"}
        allowModeToggle={targetRef.current.allowModeToggle}
        allowAmountsMode={allowAmountsMode}
        amountLimits={amountLimits}
        quickAmountSlots={quickAmountSlots}
        style={[styles.keypadShadow, extraStyle]}
      />
    ),
    [
      keypadMode,
      activeFieldId,
      handlePressKey,
      handlePressDigit,
      handlePressDot,
      handlePressBackspace,
      handlePressEnter,
      handlePressAmount,
      closeKeypad,
      allowAmountsMode,
      amountLimits,
      quickAmountSlots,
      theme?.primary,
    ],
  );

  const isKeypadVisibleRef = useRef(isKeypadVisible);
  isKeypadVisibleRef.current = isKeypadVisible;

  const suppressDeviceKeyboard = useCallback(() => {
    try {
      if (Platform.OS === "web") {
        // En Web, inputMode="none" ya evita que el navegador móvil abra el teclado del sistema.
        // No se debe hacer el.blur() aquí para permitir el menú nativo de Copiar/Pegar al mantener presionado.
        return;
      }

      Keyboard.dismiss();
    } catch (_e) {
      // Ignorar errores al suprimir el teclado del sistema
    }
  }, []);

  // Evitar que el teclado del dispositivo aparezca tras entrar en reposo/background o al resumir
  useEffect(() => {
    let resumeTimers = [];
    const clearResumeTimers = () => {
      resumeTimers.forEach((t) => clearTimeout(t));
      resumeTimers = [];
    };

    if (Platform.OS === "web") {
      if (typeof document === "undefined" || typeof window === "undefined") {
        return undefined;
      }
      const handleVisibilityOrFocus = () => {
        suppressDeviceKeyboard();
        if (!document.hidden) {
          clearResumeTimers();
          resumeTimers.push(setTimeout(suppressDeviceKeyboard, 80));
        }
      };
      document.addEventListener("visibilitychange", handleVisibilityOrFocus);
      window.addEventListener("focus", handleVisibilityOrFocus);
      window.addEventListener("blur", suppressDeviceKeyboard);
      window.addEventListener("pageshow", handleVisibilityOrFocus);
      return () => {
        clearResumeTimers();
        document.removeEventListener(
          "visibilitychange",
          handleVisibilityOrFocus,
        );
        window.removeEventListener("focus", handleVisibilityOrFocus);
        window.removeEventListener("blur", suppressDeviceKeyboard);
        window.removeEventListener("pageshow", handleVisibilityOrFocus);
      };
    }

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        clearResumeTimers();
        suppressDeviceKeyboard();
      } else {
        suppressDeviceKeyboard();
        clearResumeTimers();
        resumeTimers.push(setTimeout(suppressDeviceKeyboard, 80));
        resumeTimers.push(setTimeout(suppressDeviceKeyboard, 250));
      }
    });

    const handleSystemKeyboardShow = () => {
      const focused = TextInput?.State?.currentlyFocusedInput?.();
      if (
        isKeypadVisibleRef.current ||
        focused?.currentProps?.showSoftInputOnFocus === false
      ) {
        suppressDeviceKeyboard();
      }
    };

    const willShowSub = Keyboard.addListener(
      "keyboardWillShow",
      handleSystemKeyboardShow,
    );
    const didShowSub = Keyboard.addListener(
      "keyboardDidShow",
      handleSystemKeyboardShow,
    );

    return () => {
      clearResumeTimers();
      appStateSub?.remove?.();
      willShowSub?.remove?.();
      didShowSub?.remove?.();
    };
  }, [suppressDeviceKeyboard]);

  const contextValue = useMemo(
    () => ({
      isKeypadVisible,
      keypadMode,
      activeFieldId,
      dockRect,
      allowAmountsMode,
      amountLimits,
      defaultAmountKeypadMode,
      setDefaultAmountKeypadMode,
      quickAmountSlots,
      setQuickAmountSlots,
      resetQuickAmountSlots,
      openKeypad,
      closeKeypad,
      toggleKeypad,
      updateValue,
      setDockRect,
      setAmountLimits,
      renderKeypadElement,
    }),
    [
      isKeypadVisible,
      keypadMode,
      activeFieldId,
      dockRect,
      allowAmountsMode,
      amountLimits,
      defaultAmountKeypadMode,
      setDefaultAmountKeypadMode,
      quickAmountSlots,
      setQuickAmountSlots,
      resetQuickAmountSlots,
      openKeypad,
      closeKeypad,
      toggleKeypad,
      updateValue,
      renderKeypadElement,
    ],
  );

  // Render del teclado flotante global
  const renderKeypadOverlay = () => {
    if (!isKeypadVisible) return null;
    // En modo móvil (!isWeb) o en app nativa (tablet/móvil instalada), cuando el campo pertenece a un Modal abierto,
    // el teclado se renderiza dentro del propio <Modal> vía <KeypadModalDock /> para quedar arriba del backdrop nativo.
    if ((Platform.OS !== "web" || !isWeb) && isModalHostedField(activeFieldId))
      return null;

    let overlayStyle;
    if (!isWeb) {
      if (Platform.OS === "web" && dockRect && dockRect.width > 0) {
        overlayStyle = {
          position: "fixed",
          left: 0,
          right: 0,
          top: dockRect.top,
          width: "100%",
          zIndex: 99999999,
        };
      } else {
        overlayStyle = {
          position: Platform.OS === "web" ? "fixed" : "absolute",
          bottom: 66,
          left: 0,
          right: 0,
          zIndex: 99999999,
        };
      }
    } else if (Platform.OS === "web" && dockRect && dockRect.width > 0) {
      overlayStyle = {
        position: "fixed",
        left: dockRect.left,
        top: dockRect.top,
        width: dockRect.width,
        zIndex: 99999999,
      };
    } else {
      overlayStyle = {
        position: Platform.OS === "web" ? "fixed" : "absolute",
        bottom: 78,
        right: 14,
        width: Math.max(320, width - 424),
        maxWidth: "92%",
        zIndex: 99999999,
      };
    }

    const keypadComponent = (
      <View style={overlayStyle} pointerEvents="box-none">
        {renderKeypadElement()}
      </View>
    );

    // En plataforma web (tanto escritorio como móvil responsive), montar en portal hacia document.body para quedar arriba de todo backdrop
    if (
      Platform.OS === "web" &&
      ReactDOM &&
      typeof document !== "undefined" &&
      document.body
    ) {
      return ReactDOM.createPortal(keypadComponent, document.body);
    }

    return keypadComponent;
  };

  return (
    <KeypadContext.Provider value={contextValue}>
      {children}
      {renderKeypadOverlay()}
    </KeypadContext.Provider>
  );
}

/**
 * Contenedor para renderizar el teclado digital DENTRO de un <Modal> en móvil (!isWeb)
 * y en tablets con la app instalada (Platform.OS !== "web"),
 * garantizando que quede por encima del backdrop oscuro tanto en Android/iOS nativo como en Web móvil.
 */
export function KeypadModalDock({ fieldPrefix, style }) {
  const { width } = useWindowDimensions();
  const isWeb = width > 710;
  const isNative = Platform.OS !== "web";
  const { isKeypadVisible, activeFieldId, renderKeypadElement } = useKeypad();

  if ((!isNative && isWeb) || !isKeypadVisible || !activeFieldId) return null;
  if (fieldPrefix && !activeFieldId.startsWith(fieldPrefix)) return null;

  const dockStyle =
    isWeb && isNative
      ? [
          styles.modalHostedDockTablet,
          { width: Math.max(320, width - 424) },
          style,
        ]
      : [styles.modalHostedDock, style];

  return (
    <View style={dockStyle} pointerEvents="box-none">
      {renderKeypadElement()}
    </View>
  );
}

export function useKeypad() {
  const context = useContext(KeypadContext);
  if (!context) {
    throw new Error("useKeypad debe usarse dentro de un KeypadProvider");
  }
  return context;
}

const styles = StyleSheet.create({
  // En Web / Tablets: Anclado fijo a la esquina inferior derecha
  webFloatingContainer: {
    position: "fixed",
    bottom: 12,
    right: 16,
    width: 420,
    maxWidth: "92vw",
    zIndex: 99999999, // Supera cualquier Dialog o Modal de React Native
  },
  // En Móvil: Anclado abajo en la pantalla
  mobileFloatingContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 8,
    paddingBottom: 8,
    backgroundColor: "transparent",
    zIndex: 99999999,
  },
  modalHostedDock: {
    position: Platform.OS === "web" ? "fixed" : "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 999999,
    elevation: 32,
  },
  modalHostedDockTablet: {
    position: "absolute",
    bottom: 14,
    right: 14,
    maxWidth: "92%",
    zIndex: 999999,
    elevation: 32,
  },
  keypadShadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 32,
  },
});
