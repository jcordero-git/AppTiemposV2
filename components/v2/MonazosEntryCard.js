import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useSnackbar } from "../../context/SnackbarContext";
import {
  hasAllDistinctDigits,
  formatMonazosSelection,
} from "../../utils/v2/v2Combinatorics";
import NumericKeypadV2 from "./NumericKeypadV2";

const MONAZOS_SHORT_LABELS = {
  ORDEN: "Orden",
  DESORDEN: "Desorden",
  COMBO_ORDEN_DESORDEN: "Combo O+D",
  COMBO_ORDEN_ULT2: "O+Últ 2",
  COMBO_ORDEN_ULTIMOS2: "O+Últ 2",
  COMBO_ORDEN_ULTIMOS_DOS: "O+Últ 2",
};

/**
 * Tarjeta de captura para MONAZOS (Opción A: Campo corrido de 3 dígitos 000–999).
 * Reutiliza la estética exacta de entryCard de VentaScreen.js.
 */
const MonazosEntryCard = forwardRef(function MonazosEntryCard(
  {
    selectedSorteo,
    onAddPlay,
    primaryColor = "#1B8755",
    disabled = false,
    isDrawClosed = false,
    onFocusChange,
    isWeb: isWebProp,
    keypadVisible = false,
    onToggleKeypad,
  },
  ref,
) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { showSnackbar } = useSnackbar();
  const { width } = useWindowDimensions();
  const isWeb = isWebProp !== undefined ? isWebProp : width > 710;
  const isInputDisabled = Boolean(disabled || isDrawClosed);

  const betTypes = useMemo(
    () =>
      Array.isArray(selectedSorteo?.betTypes) ? selectedSorteo.betTypes : [],
    [selectedSorteo],
  );
  const sellerRates = selectedSorteo?.sellerRates || {};
  const limits = selectedSorteo?.limits || {
    minBet: 100,
    maxBet: 50000,
    step: 100,
  };

  const [activeBetCode, setActiveBetCode] = useState(
    betTypes[0]?.code || "ORDEN",
  );
  const [monto, setMonto] = useState("");
  const [isMontoLocked, setIsMontoLocked] = useState(false);
  const [digitsRaw, setDigitsRaw] = useState("");
  const [distinctError, setDistinctError] = useState(false);
  const [activeField, setActiveField] = useState(null);

  const montoRef = useRef(null);
  const digitsRef = useRef(null);

  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;

  useEffect(() => {
    onFocusChangeRef.current?.(Boolean(activeField), activeField);
  }, [activeField]);

  useEffect(() => {
    if (isDrawClosed) {
      setDigitsRaw("");
      setDistinctError(false);
      if (!isMontoLocked) setMonto("");
      setActiveField(null);
      montoRef.current?.blur?.();
      digitsRef.current?.blur?.();
    }
  }, [isDrawClosed, isMontoLocked]);

  const handleToggleMontoLock = () => {
    if (isInputDisabled) return;
    if (isMontoLocked) {
      setIsMontoLocked(false);
      setMonto("");
      setActiveField("monto");
      setTimeout(() => montoRef.current?.focus(), 60);
    } else {
      const val = Number(monto);
      const min = Number(limits.minBet || 100);
      if (val >= min) {
        setIsMontoLocked(true);
        setActiveField("digits");
        setTimeout(() => digitsRef.current?.focus(), 60);
      } else {
        showSnackbar(`Ingrese un monto válido (mínimo ₡${min.toLocaleString()})`, 2);
        setActiveField("monto");
        montoRef.current?.focus();
      }
    }
  };

  const handleToggleKeypadMonto = () => {
    if (isInputDisabled) return;
    setActiveField("monto");
    montoRef.current?.focus();
    onToggleKeypad?.("monto");
  };

  const handleToggleKeypadDigits = () => {
    if (isInputDisabled) return;
    setActiveField("digits");
    digitsRef.current?.focus();
    onToggleKeypad?.("digits");
  };

  useEffect(() => {
    if (betTypes.length > 0 && !betTypes.some((b) => b.code === activeBetCode)) {
      setActiveBetCode(betTypes[0].code);
    }
  }, [betTypes, activeBetCode]);

  const activeBetObj = useMemo(
    () => betTypes.find((b) => b.code === activeBetCode) || betTypes[0] || null,
    [betTypes, activeBetCode],
  );

  const formatRatePayout = (code) => {
    const r = sellerRates[code];
    if (!r) return "";
    if (typeof r.payout === "number" && r.payout > 0) return `${r.payout}x`;
    const pOrden = r.payoutOrden ?? r.ordenPayout;
    const pDesorden = r.payoutDesorden ?? r.desordenPayout;
    const pUltimos = r.payoutUltimos ?? r.ult2Payout;
    if (pOrden && pDesorden) {
      return `${pOrden}/${pDesorden}x`;
    }
    if (pOrden && pUltimos) {
      return `${pOrden}/${pUltimos}x`;
    }
    return "";
  };

  const validateMonto = () => {
    const numMonto = Number(monto) || 0;
    const step = Number(limits.step) || 100;
    const minBet = Number(limits.minBet) || 100;
    const maxBet = Number(limits.maxBet) || 50000;

    if (!numMonto || numMonto < minBet) {
      showSnackbar(`El monto mínimo es ₡${minBet.toLocaleString()}`, 3);
      montoRef.current?.focus();
      return null;
    }
    if (numMonto > maxBet) {
      showSnackbar(`El monto máximo es ₡${maxBet.toLocaleString()}`, 3);
      montoRef.current?.focus();
      return null;
    }
    if (Number.isInteger(numMonto) && numMonto % step !== 0) {
      showSnackbar(`El monto debe ser múltiplo de ₡${step}`, 3);
      montoRef.current?.focus();
      return null;
    }
    return numMonto;
  };

  const handleDigitsChange = (text) => {
    if (isInputDisabled) return;
    const clean = text.replace(/[^0-9]/g, "").slice(0, 3);
    setDistinctError(false);
    setDigitsRaw(clean);

    if (clean.length === 3) {
      const requiresDistinct =
        activeBetObj?.selection?.distinct === true ||
        activeBetCode === "DESORDEN" ||
        activeBetCode === "COMBO_ORDEN_DESORDEN";

      if (requiresDistinct && !hasAllDistinctDigits(clean)) {
        setDistinctError(true);
        showSnackbar(
          `${MONAZOS_SHORT_LABELS[activeBetCode] || activeBetCode} exige 3 dígitos distintos`,
          3,
        );
        setTimeout(() => setDigitsRaw(""), 380);
        return;
      }

      const validAmount = validateMonto();
      if (!validAmount) {
        setDigitsRaw("");
        return;
      }

      const formattedSelection = formatMonazosSelection(clean);
      setDigitsRaw("");
      if (!isMontoLocked) {
        setMonto("");
        setActiveField("monto");
        montoRef.current?.focus();
      } else {
        setActiveField("digits");
        digitsRef.current?.focus();
      }

      if (onAddPlay) {
        onAddPlay({
          betType: activeBetCode,
          selection: formattedSelection,
          amount: validAmount,
          galloTapado: false,
        });
      }
    }
  };

  // Handlers para la Grilla Numérica V2 en pantalla
  const handleKeypadDigit = (d) => {
    if (isInputDisabled) return;
    const dStr = String(d);
    let targetField = isMontoLocked && activeField === "monto" ? "digits" : activeField;

    if (targetField === "monto") {
      const next = (monto + dStr).slice(0, 9);
      setMonto(next);
      return;
    }

    // Default: digits
    const next = digitsRaw.length >= 3 ? dStr : digitsRaw + dStr;
    handleDigitsChange(next);
  };

  const handleKeypadDot = () => {
    if (isInputDisabled) return;
    let targetField = isMontoLocked && activeField === "monto" ? "digits" : activeField;
    if (targetField === "monto") {
      if (!monto.includes(".")) {
        setMonto((prev) => (prev ? prev + "." : "0."));
      }
    }
  };

  const handleKeypadBackspace = () => {
    if (isInputDisabled) return;
    let targetField = isMontoLocked && activeField === "monto" ? "digits" : activeField;
    if (targetField === "monto") {
      setMonto((prev) => prev.slice(0, -1));
      return;
    }
    setDigitsRaw((prev) => prev.slice(0, -1));
  };

  const handleKeypadEnter = () => {
    if (isInputDisabled) return;
    let targetField = isMontoLocked && activeField === "monto" ? "digits" : activeField;
    if (targetField === "monto") {
      const valid = validateMonto();
      if (valid) {
        setActiveField("digits");
        digitsRef.current?.focus();
      }
      return;
    }

    // targetField === "digits"
    if (digitsRaw.length === 3) {
      handleDigitsChange(digitsRaw);
    }
  };

  const handleKeypadAmount = (amount) => {
    if (isInputDisabled || isMontoLocked || activeField !== "monto") return;
    const addAmt = Number(amount) || 0;
    if (addAmt <= 0) return;
    const next = String((Number(monto) || 0) + addAmt).slice(0, 9);
    setMonto(next);
    setActiveField("digits");
    digitsRef.current?.focus();
  };

  useImperativeHandle(ref, () => ({
    onPressDigit: (d) => handleKeypadDigit(d),
    onPressDot: () => handleKeypadDot(),
    onPressBackspace: () => handleKeypadBackspace(),
    onPressEnter: () => handleKeypadEnter(),
    onPressAmount: (amt) => handleKeypadAmount(amt),
    blur: () => {
      setActiveField(null);
      montoRef.current?.blur?.();
      digitsRef.current?.blur?.();
    },
    focusMonto: () => {
      if (isInputDisabled) return;
      setActiveField("monto");
      montoRef.current?.focus();
    },
    focusDigits: () => {
      if (isInputDisabled) return;
      setActiveField("digits");
      digitsRef.current?.focus();
    },
    reset: () => {
      setDigitsRaw("");
      setDistinctError(false);
      if (!isMontoLocked) setMonto("");
      setActiveField(null);
      montoRef.current?.blur?.();
      digitsRef.current?.blur?.();
    },
  }));

  const handleGalloTapado = () => {
    if (isInputDisabled) return;
    const validAmount = validateMonto();
    if (!validAmount) return;

    if (onAddPlay) {
      onAddPlay({
        betType: activeBetCode,
        amount: validAmount,
        galloTapado: true,
      });
    }
  };

  const handleClosedCardPress = () => {
    if (isDrawClosed) {
      showSnackbar(
        "El sorteo o edición seleccionado se encuentra cerrado. Seleccione una edición abierta para vender.",
        3,
        3000,
      );
    }
  };

  const renderFieldRightAccessory = (
    fieldValue,
    isFieldLocked,
    fieldKey,
    onClear,
    onToggleField,
    clearLabel,
  ) => {
    const canClear = Boolean(fieldValue) && !isFieldLocked && !isInputDisabled;
    if (isWeb) {
      return (
        <>
          {canClear && (
            <TouchableOpacity
              onPress={onClear}
              style={styles.embeddedClearBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityLabel={clearLabel}
            >
              <MaterialIcons
                name="cancel"
                size={17}
                color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
              />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onToggleField}
            disabled={isInputDisabled}
            style={[
              styles.embeddedLockBtn,
              keypadVisible && activeField === fieldKey && styles.embeddedLockBtnLocked,
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Mostrar teclado numérico"
          >
            <MaterialIcons
              name="keyboard"
              size={18}
              color={
                keypadVisible && activeField === fieldKey
                  ? theme.isDarkMode
                    ? theme.accentText
                    : primaryColor
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#64748B"
              }
            />
          </TouchableOpacity>
        </>
      );
    }
    if (canClear) {
      return (
        <TouchableOpacity
          onPress={onClear}
          style={styles.embeddedClearBtnMobile}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel={clearLabel}
        >
          <MaterialIcons
            name="cancel"
            size={18}
            color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
          />
        </TouchableOpacity>
      );
    }
    return <View style={styles.embeddedLockSpacer} pointerEvents="none" />;
  };

  return (
    <View style={styles.entryCard}>
      {isDrawClosed && (
        <Pressable
          onPress={handleClosedCardPress}
          style={styles.closedDrawBanner}
        >
          <MaterialIcons
            name="lock"
            size={14}
            color={theme.isDarkMode ? "#F87171" : "#DC2626"}
          />
          <Text style={styles.closedDrawBannerText}>
            Sorteo / edición cerrado. Seleccione una edición abierta para vender.
          </Text>
        </Pressable>
      )}
      <Pressable
        disabled={!isDrawClosed}
        onPress={handleClosedCardPress}
      >
        <View
          pointerEvents={isDrawClosed ? "none" : "auto"}
          style={isDrawClosed ? styles.disabledContent : null}
        >
      {/* Píldoras de Modalidad Monazos */}
      <View style={styles.modalityRow}>
        {betTypes.map((bt) => {
          const isSelected = bt.code === activeBetCode;
          const shortTitle =
            MONAZOS_SHORT_LABELS[bt.code] || bt.label || bt.code;
          const payoutStr = formatRatePayout(bt.code);

          return (
            <TouchableOpacity
              key={bt.code}
              activeOpacity={0.75}
              disabled={isInputDisabled}
              onPress={() => {
                setActiveBetCode(bt.code);
                setDistinctError(false);
              }}
              style={[
                styles.modalityPill,
                isSelected && {
                  backgroundColor: theme.isDarkMode ? "#2E2E38" : primaryColor,
                  borderColor: theme.isDarkMode ? "#525262" : primaryColor,
                },
              ]}
            >
              <Text
                style={[
                  styles.modalityPillTitle,
                  isSelected && styles.modalityPillTextActive,
                ]}
                numberOfLines={1}
              >
                {shortTitle}
              </Text>
              {payoutStr ? (
                <Text
                  style={[
                    styles.modalityPillSub,
                    isSelected && styles.modalityPillTextActive,
                  ]}
                >
                  {payoutStr}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Fila Monto (con candado embebido) + 3 Dígitos Corridos */}
      <View style={styles.row}>
        <View
          style={[
            styles.montoEmbeddedBox,
            theme.isDarkMode && !isMontoLocked && { backgroundColor: theme.colors.inputBg },
            isMontoLocked && styles.montoEmbeddedBoxLocked,
            activeField === "monto" &&
              !isMontoLocked && {
                borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
                borderWidth: 2,
              },
          ]}
        >
          <TouchableOpacity
            onPress={handleToggleMontoLock}
            disabled={isInputDisabled}
            style={[
              styles.embeddedLockBtn,
              isMontoLocked && styles.embeddedLockBtnLocked,
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons
              name={isMontoLocked ? "lock" : "lock-open"}
              size={18}
              color={
                isMontoLocked
                  ? theme.isDarkMode
                    ? theme.accentText
                    : primaryColor
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#64748B"
              }
            />
          </TouchableOpacity>
          <TextInput
            key="monto"
            ref={montoRef}
            value={monto}
            showSoftInputOnFocus={false}
            inputMode="none"
            onFocus={() => {
              if (!isInputDisabled) setActiveField("monto");
            }}
            onPressIn={() => {
              if (!isInputDisabled) setActiveField("monto");
            }}
            onChangeText={(t) => {
              if (isInputDisabled) return;
              const clean = t.replace(/[^0-9.]/g, "").replace(/(\..*?)\..*/g, "$1");
              setMonto(clean);
            }}
            placeholder="Monto"
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            keyboardType="number-pad"
            returnKeyType="next"
            style={[
              styles.embeddedMontoInput,
              isMontoLocked && styles.embeddedMontoInputLocked,
            ]}
            editable={!isMontoLocked && !isInputDisabled}
            onSubmitEditing={() => {
              if (isInputDisabled) return;
              const valid = validateMonto();
              if (valid) {
                setActiveField("digits");
                digitsRef.current?.focus();
              }
            }}
          />
          {renderFieldRightAccessory(
            monto,
            isMontoLocked,
            "monto",
            () => {
              setMonto("");
              setActiveField("monto");
              montoRef.current?.focus();
            },
            handleToggleKeypadMonto,
            "Limpiar monto",
          )}
        </View>

        <View
          style={[
            styles.montoEmbeddedBox,
            { marginLeft: 8 },
            theme.isDarkMode && !distinctError && { backgroundColor: theme.colors.inputBg },
            distinctError && styles.inputSmallError,
            activeField === "digits" && {
              borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
              borderWidth: 2,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleGalloTapado}
            disabled={isInputDisabled}
            style={styles.embeddedLockBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Gallo Tapado"
          >
            <MaterialIcons
              name="casino"
              size={18}
              color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
            />
          </TouchableOpacity>
          <TextInput
            ref={digitsRef}
            value={digitsRaw}
            showSoftInputOnFocus={false}
            inputMode="none"
            onFocus={() => {
              if (!isInputDisabled) setActiveField("digits");
            }}
            onPressIn={() => {
              if (!isInputDisabled) setActiveField("digits");
            }}
            onChangeText={handleDigitsChange}
            placeholder="0-0-0"
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={3}
            editable={!isInputDisabled}
            style={[
              styles.embeddedMontoInput,
              { textAlign: "center", fontWeight: "900", letterSpacing: 2 },
            ]}
            onSubmitEditing={() => {
              if (isInputDisabled) return;
              if (digitsRaw.length === 3) {
                handleDigitsChange(digitsRaw);
              }
            }}
          />
          {renderFieldRightAccessory(
            digitsRaw,
            false,
            "digits",
            () => {
              setDigitsRaw("");
              setDistinctError(false);
              setActiveField("digits");
              digitsRef.current?.focus();
            },
            handleToggleKeypadDigits,
            "Limpiar número",
          )}
        </View>
      </View>

      {distinctError && (
        <View style={styles.errorBanner}>
          <MaterialIcons
            name="error-outline"
            size={14}
            color={theme.isDarkMode ? "#F87171" : "#DC2626"}
          />
          <Text style={styles.errorBannerText}>
            Esta modalidad exige 3 dígitos distintos
          </Text>
        </View>
      )}
        </View>
      </Pressable>
    </View>
  );
});

export default MonazosEntryCard;

const baseStyles = StyleSheet.create({
  entryCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  modalityRow: {
    flexDirection: "row",
    gap: 5,
    marginBottom: 10,
  },
  modalityPill: {
    flex: 1,
    height: 40,
    minHeight: 40,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  modalityPillTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  modalityPillSub: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 1,
  },
  modalityPillTextActive: {
    color: "#FFFFFF",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
    width: "100%",
  },
  montoEmbeddedBox: {
    flex: 1,
    minWidth: 0,
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 4,
    overflow: "hidden",
    ...(Platform.OS === "web" && {
      minWidth: 0,
      width: 0,
      boxSizing: "border-box",
    }),
  },
  montoEmbeddedBoxLocked: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  embeddedLockBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  embeddedLockBtnLocked: {
    backgroundColor: "#E2E8F0",
  },
  embeddedLockSpacer: {
    width: 32,
    height: 32,
    flexShrink: 0,
  },
  embeddedClearBtn: {
    paddingHorizontal: 3,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  embeddedClearBtnMobile: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  embeddedGalloIcon: {
    fontSize: 17,
    textAlign: "center",
    includeFontPadding: false,
  },
  embeddedMontoInput: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    paddingHorizontal: 0,
    paddingVertical: 0,
    textAlign: "center",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      boxSizing: "border-box",
      minWidth: 0,
      width: 0,
    }),
  },
  embeddedMontoInputLocked: {
    color: "#64748B",
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  iconButtonLocked: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  inputSmall: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 14,
    color: "#0F172A",
    fontWeight: "700",
    textAlign: "center",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      minWidth: 0,
      width: 0,
      boxSizing: "border-box",
    }),
  },
  inputSmallLocked: {
    backgroundColor: "#F1F5F9",
    color: "#64748B",
  },
  inputSmallError: {
    borderColor: "#DC2626",
    backgroundColor: "#FEF2F2",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  errorBannerText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#DC2626",
  },
  quickChipsRow: {
    width: "100%",
    marginTop: 10,
  },
  quickChip: {
    width: "100%",
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  quickChipIcon: {
    fontSize: 15,
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },
  closedDrawBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  closedDrawBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "700",
    color: "#B91C1C",
  },
  disabledContent: {
    opacity: 0.5,
  },
});
