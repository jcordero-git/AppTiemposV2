/* global setTimeout, clearTimeout, setInterval, clearInterval */
import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTour } from "../../context/TourContext";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import ShowcaseSpotlight from "../showcase/ShowcaseSpotlight";
import { navigateToDrawerScreen } from "../../navigation/mainNavigator";

export function getKeypadKeyHeight(windowHeight = 768, isWeb = false) {
  if (!isWeb) return 40;
  return Math.round(Math.min(54, Math.max(40, windowHeight * 0.054)));
}

export function getKeypadHeight(windowHeight = 768, isWeb = false, hasCloseBar = true) {
  const keyH = getKeypadKeyHeight(windowHeight, isWeb);
  const gap = isWeb ? 6 : 5;
  const padV = isWeb ? 14 : 12;
  return 4 * keyH + 3 * gap + padV + (hasCloseBar ? 24 : 0);
}

/**
 * Teclado Digital V2 (Numérico y Alfanumérico estilo Android Gboard).
 *
 * Modos soportados:
 * - "numeric": Teclado numérico grande 4x4 (1-9, 0, punto, enter, backspace).
 * - "alphanumeric": Teclado completo QWERTY siempre en MAYÚSCULAS en 4 filas
 *   con exactamente la misma altura y submodo "?123" para números y símbolos.
 */

const QWERTY_ROW_1 = ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"];
const QWERTY_ROW_2 = ["A", "S", "D", "F", "G", "H", "J", "K", "L"];
const QWERTY_ROW_3 = ["Z", "X", "C", "V", "B", "N", "M"];

const SYMBOLS_ROW_1 = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const SYMBOLS_ROW_2 = ["@", "#", "$", "₡", "%", "&", "-", "+", "*"];
const SYMBOLS_ROW_3 = ["(", ")", "/", "!", "?", '"', ":"];

const QUICK_AMOUNT_SLOTS = [50, 100, 200, 300, 400, 500, 1000, 2000, 3000, 5000];

function isAmountAllowedForLimits(amount, amountLimits) {
  const minBet = Number(amountLimits?.minBet) > 0 ? Number(amountLimits.minBet) : 100;
  const maxBet = Number(amountLimits?.maxBet) > 0 ? Number(amountLimits.maxBet) : 50000;
  const step = Number(amountLimits?.step) > 0 ? Number(amountLimits.step) : 100;
  return amount >= minBet && amount <= maxBet && amount % step === 0;
}

const FastKey = React.memo(function FastKey({
  disabled = false,
  onTrigger,
  fireOnPressIn = true,
  repeatOnHold = false,
  style,
  children,
  hitSlop,
  accessibilityLabel,
}) {
  const styles = useThemedStyles(baseStyles);
  const onTriggerRef = useRef(onTrigger);
  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  const repeatTimeoutRef = useRef(null);
  const repeatIntervalRef = useRef(null);

  const stopRepeat = useCallback(() => {
    if (repeatTimeoutRef.current) {
      clearTimeout(repeatTimeoutRef.current);
      repeatTimeoutRef.current = null;
    }
    if (repeatIntervalRef.current) {
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (disabled) {
      stopRepeat();
    }
    return () => {
      stopRepeat();
    };
  }, [disabled, stopRepeat]);

  const handlePressIn = useCallback(() => {
    if (disabled) return;
    if (fireOnPressIn) {
      onTriggerRef.current?.();
    }
    if (repeatOnHold) {
      stopRepeat();
      repeatTimeoutRef.current = setTimeout(() => {
        repeatTimeoutRef.current = null;
        repeatIntervalRef.current = setInterval(() => {
          onTriggerRef.current?.();
        }, 70);
      }, 360);
    }
  }, [disabled, fireOnPressIn, repeatOnHold, stopRepeat]);

  const handlePressOut = useCallback(() => {
    if (repeatOnHold) {
      stopRepeat();
    }
  }, [repeatOnHold, stopRepeat]);

  const handleMouseDownWeb = useCallback((e) => {
    if (Platform.OS === "web" && e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
  }, []);

  return (
    <Pressable
      disabled={disabled}
      focusable={false}
      tabIndex={-1}
      onMouseDown={Platform.OS === "web" ? handleMouseDownWeb : undefined}
      unstable_pressDelay={0}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
      onPressIn={fireOnPressIn || repeatOnHold ? handlePressIn : undefined}
      onPressOut={repeatOnHold ? handlePressOut : undefined}
      onPress={!fireOnPressIn && !disabled ? onTrigger : undefined}
      style={({ pressed }) => [
        ...(Array.isArray(style) ? style : [style]),
        pressed && !disabled && styles.keyPressed,
      ]}
    >
      {children}
    </Pressable>
  );
});

function NumericKeypadV2({
  mode = "numeric", // "numeric" | "alphanumeric" | "amounts"
  activeFieldId = null,
  onPressKey,
  onPressDigit,
  onPressDot,
  onPressBackspace,
  onPressEnter,
  onPressAmount,
  onClose,
  allowModeToggle = true,
  allowAmountsMode = false,
  amountLimits = null,
  quickAmountSlots = QUICK_AMOUNT_SLOTS,
  primaryColor = "#1B8755",
  disabled = false,
  style,
}) {
  const { width, height } = useWindowDimensions();
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const isWeb = width > 710;
  const keyHeight = getKeypadKeyHeight(height, isWeb);
  const keyHeightStyle = { height: keyHeight, minHeight: keyHeight };
  const rowStyle = [styles.row, !isWeb && styles.rowMobile];
  const activePrimaryBg = theme.isDarkMode ? "#383846" : primaryColor;
  const activePrimaryBorder = theme.isDarkMode
    ? { borderWidth: 1, borderColor: "#525262" }
    : null;
  const disabledPrimaryBg = theme.isDarkMode ? "#26262E" : "#475569";

  const [currentMode, setCurrentMode] = useState(mode);
  const [isSymbolsMode, setIsSymbolsMode] = useState(false);

  const { isStepPending, markStepCompleted } = useTour();
  const amountsToggleRef = useRef(null);
  const [amountsSpotlightVisible, setAmountsSpotlightVisible] = useState(false);
  const canShowAmountsToggle =
    allowAmountsMode && currentMode !== "alphanumeric" && !disabled;
  const isAmountsTourPending = isStepPending("keypad_v2_amounts_button");
  const isOtherVentaTourPending =
    isStepPending("gallo_tapado_v2_tour") ||
    isStepPending("venta_v2_print_button");

  useEffect(() => {
    if (
      !canShowAmountsToggle ||
      !isAmountsTourPending ||
      isOtherVentaTourPending
    ) {
      setAmountsSpotlightVisible(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setAmountsSpotlightVisible(true);
    }, 420);
    return () => clearTimeout(timer);
  }, [canShowAmountsToggle, isAmountsTourPending, isOtherVentaTourPending]);

  const handleFinishAmountsShowcase = useCallback(() => {
    setAmountsSpotlightVisible(false);
    markStepCompleted("keypad_v2_amounts_button");
  }, [markStepCompleted]);

  const handleTargetAmountsShowcase = useCallback(() => {
    setAmountsSpotlightVisible(false);
    markStepCompleted("keypad_v2_amounts_button");
    setCurrentMode((prev) => (prev === "amounts" ? "numeric" : "amounts"));
  }, [markStepCompleted]);

  const handleGoToConfigFromShowcase = useCallback(() => {
    setAmountsSpotlightVisible(false);
    markStepCompleted("keypad_v2_amounts_button");
    onClose?.();
    navigateToDrawerScreen("Configuracion");
  }, [markStepCompleted, onClose]);

  // Sincronizar si cambia la prop mode externa o el campo activo
  React.useEffect(() => {
    setCurrentMode(mode);
  }, [mode, activeFieldId]);

  // Si cambia a un campo que no es monto, salir de montos rápidos automáticamente
  React.useEffect(() => {
    if (!allowAmountsMode && currentMode === "amounts") {
      setCurrentMode("numeric");
    }
  }, [allowAmountsMode, currentMode]);

  const handleCharPress = useCallback(
    (char) => {
      if (disabled) return;
      const normalizedChar =
        typeof char === "string" ? char.toUpperCase() : String(char);
      if (onPressKey) {
        onPressKey(normalizedChar);
      } else if (onPressDigit && /^\d$/.test(normalizedChar)) {
        onPressDigit(Number(normalizedChar));
      } else if (onPressDot && normalizedChar === ".") {
        onPressDot();
      }
    },
    [disabled, onPressKey, onPressDigit, onPressDot],
  );

  const handleDigitPress = useCallback(
    (d) => {
      if (disabled) return;
      if (onPressDigit) onPressDigit(d);
      else if (onPressKey) onPressKey(String(d));
    },
    [disabled, onPressDigit, onPressKey],
  );

  const handleDotPress = useCallback(() => {
    if (disabled) return;
    if (onPressDot) onPressDot();
    else if (onPressKey) onPressKey(".");
  }, [disabled, onPressDot, onPressKey]);

  const handleAmountPress = useCallback(
    (amount) => {
      if (disabled) return;
      onPressAmount?.(amount);
    },
    [disabled, onPressAmount],
  );

  const renderGridSlotCell = (slotIndex, isAmountsMode) => {
    if (!isAmountsMode) {
      const digit = slotIndex === 9 ? 0 : slotIndex + 1;
      return (
        <FastKey
          key={`digit-${digit}`}
          disabled={disabled}
          onTrigger={() => handleDigitPress(digit)}
          style={[
            styles.keyBtn,
            keyHeightStyle,
            styles.digitBtn,
            disabled && styles.disabledBtn,
          ]}
        >
          <Text style={styles.digitText}>{digit}</Text>
        </FastKey>
      );
    }

    const resolvedSlots =
      Array.isArray(quickAmountSlots) && quickAmountSlots.length === 10
        ? quickAmountSlots
        : QUICK_AMOUNT_SLOTS;
    const rawSlot = parseInt(resolvedSlots[slotIndex], 10);
    const amount =
      Number.isFinite(rawSlot) && rawSlot > 0
        ? rawSlot
        : QUICK_AMOUNT_SLOTS[slotIndex];
    if (!isAmountAllowedForLimits(amount, amountLimits)) {
      return (
        <View
          key={`amt-empty-${amount}`}
          style={[styles.keyBtn, keyHeightStyle, styles.fillerBtn]}
          pointerEvents="none"
        />
      );
    }

    return (
      <FastKey
        key={`amt-${amount}`}
        disabled={disabled}
        onTrigger={() => handleAmountPress(amount)}
        style={[
          styles.keyBtn,
          keyHeightStyle,
          styles.digitBtn,
          disabled && styles.disabledBtn,
        ]}
        accessibilityLabel={`Sumar ${amount} colones`}
      >
        <Text
          style={[styles.digitText, styles.amountLabelFit]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          +₡{amount}
        </Text>
      </FastKey>
    );
  };

  // --- RENDER GRILLA 4x4 COMPARTIDA (NUMÉRICO Y MONTOS RÁPIDOS) ---
  const renderFourByFourGrid = (isAmountsMode) => (
    <>
      {/* Fila 1: [1/50, 2/100, 3/200], Backspace */}
      <View style={rowStyle}>
        {[0, 1, 2].map((idx) => renderGridSlotCell(idx, isAmountsMode))}
        <FastKey
          disabled={disabled}
          repeatOnHold={true}
          onTrigger={onPressBackspace}
          style={[styles.keyBtn, keyHeightStyle, styles.actionBtn, disabled && styles.disabledBtn]}
        >
          <MaterialIcons name="backspace" size={20} color="#FFFFFF" />
        </FastKey>
      </View>

      {/* Fila 2: [4/300, 5/400, 6/500], Done / ENTER */}
      <View style={rowStyle}>
        {[3, 4, 5].map((idx) => renderGridSlotCell(idx, isAmountsMode))}
        <FastKey
          disabled={disabled}
          fireOnPressIn={false}
          onTrigger={onPressEnter}
          style={[
            styles.keyBtn,
            keyHeightStyle,
            styles.enterBtn,
            { backgroundColor: disabled ? disabledPrimaryBg : activePrimaryBg },
            !disabled && activePrimaryBorder,
          ]}
        >
          <MaterialIcons name="keyboard-return" size={18} color="#FFFFFF" />
          <Text
            style={styles.enterText}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            Enter
          </Text>
        </FastKey>
      </View>

      {/* Fila 3: [7/1000, 8/2000, 9/3000], Relleno ".-" */}
      <View style={rowStyle}>
        {[6, 7, 8].map((idx) => renderGridSlotCell(idx, isAmountsMode))}
        <View style={[styles.keyBtn, keyHeightStyle, styles.fillerBtn]} pointerEvents="none">
          <Text style={styles.fillerText}>.-</Text>
        </View>
      </View>

      {/* Fila 4: ABC (debajo del 7), [0/5000], Botón ₡ (debajo del 9, solo montos), Punto (.) */}
      <View style={rowStyle}>
        {allowModeToggle ? (
          <FastKey
            disabled={disabled}
            onTrigger={() => {
              setCurrentMode("alphanumeric");
              setIsSymbolsMode(false);
            }}
            style={[styles.keyBtn, keyHeightStyle, styles.modeSwitchBtn, disabled && styles.disabledBtn]}
          >
            <Text style={styles.modeSwitchText}>ABC</Text>
          </FastKey>
        ) : (
          <View style={[styles.keyBtn, keyHeightStyle, styles.fillerBtn]} pointerEvents="none" />
        )}

        {renderGridSlotCell(9, isAmountsMode)}

        {allowAmountsMode ? (
          <View
            ref={amountsToggleRef}
            collapsable={false}
            style={styles.amountsToggleSlotWrap}
          >
            <FastKey
              disabled={disabled}
              onTrigger={() =>
                setCurrentMode((prev) =>
                  prev === "amounts" ? "numeric" : "amounts",
                )
              }
              style={[
                styles.keyBtn,
                keyHeightStyle,
                styles.modeSwitchBtn,
                isAmountsMode && {
                  backgroundColor: disabled ? disabledPrimaryBg : activePrimaryBg,
                  borderColor: disabled
                    ? disabledPrimaryBg
                    : theme.isDarkMode
                      ? "#525262"
                      : primaryColor,
                },
                disabled && styles.disabledBtn,
              ]}
              accessibilityLabel={
                isAmountsMode
                  ? "Volver a teclado numérico"
                  : "Activar accesos directos de montos"
              }
            >
              <Text
                style={[
                  styles.colonToggleText,
                  isAmountsMode && { color: "#FFFFFF" },
                ]}
              >
                ₡
              </Text>
            </FastKey>
          </View>
        ) : (
          <View style={[styles.keyBtn, keyHeightStyle, styles.fillerBtn]} pointerEvents="none" />
        )}

        <FastKey
          disabled={disabled}
          onTrigger={handleDotPress}
          style={[styles.keyBtn, keyHeightStyle, styles.dotBtn, disabled && styles.disabledBtn]}
        >
          <Text style={styles.dotText}>.</Text>
        </FastKey>
      </View>
    </>
  );

  // --- RENDER TECLADO ALFANUMÉRICO ESTILO ANDROID (4 Filas, MAYÚSCULAS FIJAS) ---
  const renderAlphanumericKeypad = () => {
    const row1 = isSymbolsMode ? SYMBOLS_ROW_1 : QWERTY_ROW_1;
    const row2 = isSymbolsMode ? SYMBOLS_ROW_2 : QWERTY_ROW_2;
    const row3 = isSymbolsMode ? SYMBOLS_ROW_3 : QWERTY_ROW_3;

    return (
      <>
        {/* Fila 1 (10 teclas) */}
        <View style={rowStyle}>
          {row1.map((item) => (
            <FastKey
              key={item}
              disabled={disabled}
              onTrigger={() => handleCharPress(item)}
              style={[styles.keyBtn, keyHeightStyle, styles.alphaBtn, disabled && styles.disabledBtn]}
            >
              <Text style={styles.alphaText}>{item}</Text>
            </FastKey>
          ))}
        </View>

        {/* Fila 2 (9 teclas) */}
        <View style={[rowStyle, { paddingHorizontal: isWeb ? 10 : 12 }]}>
          {row2.map((item) => (
            <FastKey
              key={item}
              disabled={disabled}
              onTrigger={() => handleCharPress(item)}
              style={[styles.keyBtn, keyHeightStyle, styles.alphaBtn, disabled && styles.disabledBtn]}
            >
              <Text style={styles.alphaText}>{item}</Text>
            </FastKey>
          ))}
        </View>

        {/* Fila 3: Mayúsculas bloqueadas / Símbolos, 7 teclas, Backspace */}
        <View style={rowStyle}>
          {!isSymbolsMode ? (
            <View
              style={[
                styles.keyBtn,
                keyHeightStyle,
                styles.specialKey,
                styles.capsLockedBtn,
                { backgroundColor: disabled ? disabledPrimaryBg : activePrimaryBg },
                !disabled && activePrimaryBorder,
              ]}
              accessibilityLabel="Mayúsculas bloqueadas"
            >
              <MaterialIcons
                name="keyboard-capslock"
                size={19}
                color="#FFFFFF"
              />
            </View>
          ) : (
            <FastKey
              disabled={disabled}
              onTrigger={() => handleCharPress("=")}
              style={[styles.keyBtn, keyHeightStyle, styles.alphaBtn, styles.specialKey, disabled && styles.disabledBtn]}
            >
              <Text style={styles.alphaText}>=</Text>
            </FastKey>
          )}

          {row3.map((item) => (
            <FastKey
              key={item}
              disabled={disabled}
              onTrigger={() => handleCharPress(item)}
              style={[styles.keyBtn, keyHeightStyle, styles.alphaBtn, disabled && styles.disabledBtn]}
            >
              <Text style={styles.alphaText}>{item}</Text>
            </FastKey>
          ))}

          <FastKey
            disabled={disabled}
            repeatOnHold={true}
            onTrigger={onPressBackspace}
            style={[styles.keyBtn, keyHeightStyle, styles.actionBtn, styles.specialKey, disabled && styles.disabledBtn]}
          >
            <MaterialIcons name="backspace" size={18} color="#FFFFFF" />
          </FastKey>
        </View>

        {/* Fila 4: Numérico (123), ?123 / ABC, Espacio, Punto, Enter */}
        <View style={rowStyle}>
          {allowModeToggle && (
            <FastKey
              disabled={disabled}
              onTrigger={() => setCurrentMode("numeric")}
              style={[styles.keyBtn, keyHeightStyle, styles.modeSwitchBtn, { flex: 1.2 }, disabled && styles.disabledBtn]}
            >
              <MaterialIcons name="dialpad" size={14} color="#CBD5E1" />
              <Text style={[styles.modeSwitchText, { fontSize: 10, marginLeft: 2 }]}>123</Text>
            </FastKey>
          )}

          <FastKey
            disabled={disabled}
            onTrigger={() => setIsSymbolsMode((prev) => !prev)}
            style={[styles.keyBtn, keyHeightStyle, styles.modeSwitchBtn, { flex: 1.2 }, disabled && styles.disabledBtn]}
          >
            <Text style={styles.modeSwitchText}>{isSymbolsMode ? "ABC" : "?123"}</Text>
          </FastKey>

          <FastKey
            disabled={disabled}
            onTrigger={() => handleCharPress(" ")}
            style={[styles.keyBtn, keyHeightStyle, styles.spaceBtn, { flex: 3.1 }, disabled && styles.disabledBtn]}
          >
            <Text style={styles.spaceText}>espacio</Text>
          </FastKey>

          <FastKey
            disabled={disabled}
            onTrigger={() => handleCharPress(".")}
            style={[styles.keyBtn, keyHeightStyle, styles.alphaBtn, { flex: 0.85 }, disabled && styles.disabledBtn]}
          >
            <Text style={styles.alphaText}>.</Text>
          </FastKey>

          <FastKey
            disabled={disabled}
            fireOnPressIn={false}
            onTrigger={onPressEnter}
            style={[
              styles.keyBtn,
              keyHeightStyle,
              styles.enterBtn,
              {
                flex: 2.0,
                paddingHorizontal: 4,
                backgroundColor: disabled ? disabledPrimaryBg : activePrimaryBg,
              },
              !disabled && activePrimaryBorder,
            ]}
          >
            <MaterialIcons name="keyboard-return" size={16} color="#FFFFFF" />
            <Text
              style={styles.enterText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              Enter
            </Text>
          </FastKey>
        </View>
      </>
    );
  };

  return (
    <View style={[styles.container, !isWeb && styles.containerMobile, style]}>
      {/* Barra superior con indicador y botón para ocultar teclado */}
      {onClose && (
        <View style={styles.topBar}>
          <View style={styles.topBarLeft}>
            <View style={styles.topBarIndicator} />
            <Text style={styles.topBarModeLabel}>
              {currentMode === "numeric"
                ? "NUMÉRICO"
                : currentMode === "amounts"
                  ? "MONTOS"
                  : isSymbolsMode
                    ? "SÍMBOLOS"
                    : "MAYÚSCULAS"}
            </Text>
          </View>
          <FastKey
            fireOnPressIn={false}
            onTrigger={onClose}
            style={styles.closeBtn}
            hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}
            accessibilityLabel="Ocultar teclado"
          >
            <MaterialIcons
              name="keyboard-hide"
              size={18}
              color={theme.isDarkMode ? theme.colors.icon : "#94A3B8"}
            />
          </FastKey>
        </View>
      )}

      {currentMode === "alphanumeric"
        ? renderAlphanumericKeypad()
        : renderFourByFourGrid(currentMode === "amounts")}

      <ShowcaseSpotlight
        visible={
          amountsSpotlightVisible &&
          canShowAmountsToggle &&
          isAmountsTourPending
        }
        targetRef={amountsToggleRef}
        usePortal={true}
        theme={theme}
        badgeText="TECLADO DE MONTOS"
        title="¡Nuevo botón de Montos (₡)!"
        description="Toca ₡ para alternar entre dígitos (0-9) y accesos directos de montos permitidos (+₡50, +₡100, +₡500...). También puedes elegir en Configuración qué teclado abrir por defecto."
        primaryButtonText="¡Entendido!"
        secondaryButtonText="Ir a Configuración"
        onPrimaryAction={handleFinishAmountsShowcase}
        onSecondaryAction={handleGoToConfigFromShowcase}
        onTargetPress={handleTargetAmountsShowcase}
        onDismiss={handleFinishAmountsShowcase}
      />
    </View>
  );
}

export default React.memo(NumericKeypadV2);

const baseStyles = StyleSheet.create({
  container: {
    width: "100%",
    gap: 6,
    backgroundColor: "#1F2023",
    borderRadius: 12,
    padding: 6,
    borderWidth: 1,
    borderColor: "#2E3035",
  },
  containerMobile: {
    borderRadius: 0,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 5,
    gap: 5,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: -2,
  },
  topBarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  topBarIndicator: {
    width: 26,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#475569",
  },
  topBarModeLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 2,
    ...(Platform.OS === "web" ? { cursor: "pointer", touchAction: "manipulation" } : {}),
  },
  row: {
    flexDirection: "row",
    gap: 6,
    width: "100%",
    alignItems: "center",
  },
  rowMobile: {
    gap: 4,
  },
  keyBtn: {
    flex: 1,
    height: 40,
    minHeight: 40,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? { cursor: "pointer", userSelect: "none", touchAction: "manipulation" }
      : {}),
  },
  keyPressed: {
    opacity: 0.55,
    transform: [{ scale: 0.96 }],
  },
  digitBtn: {
    backgroundColor: "#2C2D32",
    borderWidth: 1,
    borderColor: "#3A3B40",
  },
  digitText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  amountLabelFit: {
    paddingHorizontal: 2,
  },
  colonToggleText: {
    fontSize: 18,
    fontWeight: "800",
    color: "#CBD5E1",
  },
  amountsToggleSlotWrap: {
    flex: 1,
    flexDirection: "row",
  },
  alphaBtn: {
    backgroundColor: "#2C2D32",
    borderWidth: 1,
    borderColor: "#3A3B40",
    minWidth: 0,
  },
  alphaText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  specialKey: {
    flex: 1.3,
  },
  capsLockedBtn: {
    opacity: 0.92,
    borderWidth: 0,
    ...(Platform.OS === "web" ? { cursor: "default" } : {}),
  },
  spaceBtn: {
    flex: 3.8,
    backgroundColor: "#2C2D32",
    borderWidth: 1,
    borderColor: "#3A3B40",
  },
  spaceText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#94A3B8",
    letterSpacing: 0.5,
  },
  actionBtn: {
    backgroundColor: "#25262A",
    borderWidth: 1,
    borderColor: "#35363B",
  },
  modeSwitchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#25262A",
    borderWidth: 1,
    borderColor: "#35363B",
  },
  modeSwitchText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#CBD5E1",
    letterSpacing: 0.3,
  },
  enterBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderWidth: 0,
  },
  enterText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },
  dotBtn: {
    backgroundColor: "#2C2D32",
    borderWidth: 1,
    borderColor: "#3A3B40",
  },
  dotText: {
    fontSize: 22,
    fontWeight: "900",
    color: "#FFFFFF",
    lineHeight: 24,
  },
  fillerBtn: {
    backgroundColor: "#222327",
    borderWidth: 1,
    borderColor: "#2B2C30",
    opacity: 0.4,
    ...(Platform.OS === "web" ? { cursor: "default" } : {}),
  },
  fillerText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#94A3B8",
  },
  disabledBtn: {
    opacity: 0.45,
  },
});
