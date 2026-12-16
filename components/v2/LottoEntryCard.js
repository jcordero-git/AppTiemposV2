import React, { useState, useRef, useMemo, useEffect, forwardRef, useImperativeHandle } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useSnackbar } from "../../context/SnackbarContext";
import {
  combinationsCount,
  formatLottoBalls,
} from "../../utils/v2/v2Combinatorics";

/**
 * Tarjeta de captura híbrida para LOTTO (Opción A: Bandeja de bolitas + Digitación rápida de pares 00–40 + Botón Grilla + Multi-Pick C(n,5) + Revancha).
 * Reutiliza la estética exacta de entryCard de VentaScreen.js.
 */
const LottoEntryCard = forwardRef(function LottoEntryCard(
  {
    selectedSorteo,
    onAddPlay,
    onOpenGridModal,
    primaryColor = "#1B8755",
    disabled = false,
    isDrawClosed = false,
    onFocusChange,
    isWeb = Platform.OS === "web",
    keypadVisible = false,
    onToggleKeypad,
  },
  ref,
) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { showSnackbar } = useSnackbar();
  const isInputDisabled = Boolean(disabled || isDrawClosed);

  const lottoBet = useMemo(() => {
    const list = Array.isArray(selectedSorteo?.betTypes)
      ? selectedSorteo.betTypes
      : [];
    return (
      list.find((b) => b.code === "REGULAR" || b.code === "LOTTO") ||
      list[0] ||
      null
    );
  }, [selectedSorteo]);

  const minBall = Number(lottoBet?.selection?.min ?? 0);
  const maxBall = Number(lottoBet?.selection?.max ?? 40);
  const requiredCount = Number(lottoBet?.selection?.count ?? 5);
  const multiPickEnabled = lottoBet?.multiPick?.enabled === true;
  const maxPickCount = multiPickEnabled
    ? Number(lottoBet?.multiPick?.maxNumbers ?? 10)
    : requiredCount;

  const basePrice = Number(lottoBet?.price ?? 600);
  const revanchaExtra = useMemo(() => {
    const extras = Array.isArray(lottoBet?.extras) ? lottoBet.extras : [];
    return extras.find((e) => e.code === "REVANCHA") || null;
  }, [lottoBet]);
  const revanchaPrice = Number(revanchaExtra?.price ?? 400);

  const [revanchaEnabled, setRevanchaEnabled] = useState(
    Boolean(revanchaExtra),
  );
  const [selectedBalls, setSelectedBalls] = useState([]);
  const [pairInput, setPairInput] = useState("");
  const pairInputRef = useRef(null);
  const [activeField, setActiveField] = useState(null);

  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;

  useEffect(() => {
    onFocusChangeRef.current?.(Boolean(activeField), activeField);
  }, [activeField]);

  useEffect(() => {
    if (isDrawClosed) {
      setPairInput("");
      setSelectedBalls([]);
      setActiveField(null);
      pairInputRef.current?.blur?.();
    }
  }, [isDrawClosed]);

  useEffect(() => {
    if (isDrawClosed) {
      setSelectedBalls([]);
      setPairInput("");
      pairInputRef.current?.blur?.();
    }
  }, [isDrawClosed]);

  const numCombos = useMemo(
    () =>
      selectedBalls.length >= requiredCount
        ? combinationsCount(selectedBalls.length, requiredCount)
        : 0,
    [selectedBalls.length, requiredCount],
  );

  const unitCost = basePrice + (revanchaEnabled && revanchaExtra ? revanchaPrice : 0);
  const totalPlayCost = Math.max(1, numCombos) * unitCost;

  const handlePairInputChange = (text) => {
    if (isInputDisabled) return;
    const clean = text.replace(/[^0-9]/g, "").slice(0, 2);
    setPairInput(clean);

    if (clean.length === 2) {
      const val = parseInt(clean, 10);
      if (Number.isNaN(val) || val < minBall || val > maxBall) {
        showSnackbar(
          `El número debe estar entre ${String(minBall).padStart(2, "0")} y ${String(maxBall).padStart(2, "0")}`,
          2,
        );
        setPairInput("");
        return;
      }

      const formatted = String(val).padStart(2, "0");
      if (selectedBalls.includes(formatted)) {
        showSnackbar(`El número ${formatted} ya está en la bandeja`, 2);
        setPairInput("");
        return;
      }

      if (selectedBalls.length >= maxPickCount) {
        showSnackbar(`Máximo ${maxPickCount} números por jugada`, 2);
        setPairInput("");
        return;
      }

      const nextBalls = formatLottoBalls([...selectedBalls, formatted]);
      setSelectedBalls(nextBalls);
      setPairInput("");

      // Si no tiene Multi-Pick y ya llegó a 5 bolitas, auto-agregar
      if (!multiPickEnabled && nextBalls.length === requiredCount) {
        submitBallsPlay(nextBalls, false);
      }
    }
  };

  const handleRemoveBall = (ballStr) => {
    if (isInputDisabled) return;
    setSelectedBalls((prev) => prev.filter((b) => b !== ballStr));
  };

  const submitBallsPlay = (ballsArray, isGallo = false) => {
    if (isInputDisabled) return;
    if (!isGallo && ballsArray.length < requiredCount) {
      showSnackbar(`Seleccione al menos ${requiredCount} números (00–40)`, 2);
      return;
    }

    const isMulti = !isGallo && ballsArray.length > requiredCount;
    const combos = isGallo
      ? 1
      : combinationsCount(ballsArray.length, requiredCount);

    const betCode = lottoBet?.code || "REGULAR";
    const playPayload = {
      betType: betCode,
      amount: basePrice * combos,
      revancha: Boolean(revanchaEnabled && revanchaExtra),
      revanchaAmount:
        revanchaEnabled && revanchaExtra ? revanchaPrice * combos : 0,
      expand: isMulti,
      combinationsCount: combos,
      galloTapado: isGallo,
    };

    if (!isGallo) {
      playPayload.selection = ballsArray.join("-");
    }

    setSelectedBalls([]);
    setPairInput("");
    if (onAddPlay) onAddPlay(playPayload);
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

  // Handlers para el teclado numérico virtual
  const handleKeypadDigit = (d) => {
    if (isInputDisabled) return;
    const dStr = String(d);
    const next = (pairInput + dStr).slice(0, 2);
    handlePairInputChange(next);
  };

  const handleKeypadBackspace = () => {
    if (isInputDisabled) return;
    if (pairInput.length > 0) {
      setPairInput((prev) => prev.slice(0, -1));
    } else if (selectedBalls.length > 0) {
      setSelectedBalls((prev) => prev.slice(0, -1));
    }
  };

  const handleKeypadEnter = () => {
    if (isInputDisabled) return;
    if (selectedBalls.length >= requiredCount) {
      submitBallsPlay(selectedBalls, false);
    } else {
      showSnackbar(
        `Seleccione al menos ${requiredCount} números (00–40)`,
        2,
      );
    }
  };

  useImperativeHandle(ref, () => ({
    onPressDigit: (d) => handleKeypadDigit(d),
    onPressDot: () => {},
    onPressBackspace: () => handleKeypadBackspace(),
    onPressEnter: () => handleKeypadEnter(),
    blur: () => {
      setActiveField(null);
      pairInputRef.current?.blur?.();
    },
    focus: () => {
      if (isInputDisabled) return;
      setActiveField("pair");
      pairInputRef.current?.focus?.();
    },
    reset: () => {
      setPairInput("");
      setSelectedBalls([]);
      setActiveField(null);
    },
  }));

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
      {/* Fila Superior: Precio Fijo + Switch Revancha */}
      <View style={styles.topConfigRow}>
        <View style={styles.basePriceBadge}>
          <Text style={styles.basePriceLabel}>BASE LOTTO:</Text>
          <Text style={styles.basePriceValue}>
            ₡{basePrice.toLocaleString()}
          </Text>
        </View>

        {revanchaExtra && (
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isInputDisabled}
            onPress={() => setRevanchaEnabled((v) => !v)}
            style={[
              styles.revanchaToggle,
              revanchaEnabled && {
                backgroundColor: theme.isDarkMode ? "#2E2E38" : primaryColor,
                borderColor: theme.isDarkMode ? "#525262" : primaryColor,
              },
            ]}
          >
            <MaterialIcons
              name={
                revanchaEnabled ? "check-circle" : "radio-button-unchecked"
              }
              size={15}
              color={
                revanchaEnabled
                  ? "#FFFFFF"
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#64748B"
              }
            />
            <Text
              style={[
                styles.revanchaToggleText,
                revanchaEnabled && { color: "#FFFFFF" },
              ]}
            >
              +Revancha ₡{revanchaPrice.toLocaleString()}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Bandeja de Bolitas Seleccionadas */}
      <View style={styles.ballsTrayBox}>
        <View style={styles.trayHeaderRow}>
          <Text style={styles.trayTitle}>
            SELECCIÓN ({selectedBalls.length} / {requiredCount}
            {multiPickEnabled ? ` • MÁX ${maxPickCount}` : ""})
          </Text>
          {selectedBalls.length > 0 && (
            <TouchableOpacity
              disabled={isInputDisabled}
              onPress={() => setSelectedBalls([])}
            >
              <Text style={styles.clearTrayText}>Limpiar</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.ballsWrap}>
          {selectedBalls.length === 0 ? (
            <Text style={styles.emptyTrayHint}>
              Digite pares (00–40) o abra la Grilla para elegir 5 o más bolitas
            </Text>
          ) : (
            selectedBalls.map((b, idx) => (
              <TouchableOpacity
                key={b}
                activeOpacity={0.75}
                disabled={isInputDisabled}
                onPress={() => handleRemoveBall(b)}
                style={[
                  styles.lottoBall,
                  idx >= requiredCount
                    ? styles.lottoBallMulti
                    : theme.isDarkMode
                      ? {
                          backgroundColor: "#32323D",
                          borderWidth: 1,
                          borderColor: "#4A4A58",
                        }
                      : { backgroundColor: primaryColor },
                ]}
              >
                <Text style={styles.lottoBallText}>{b}</Text>
                <MaterialIcons name="close" size={11} color="#FFFFFF" />
              </TouchableOpacity>
            ))
          )}
        </View>

        {selectedBalls.length > requiredCount && (
          <View style={styles.multiPickBanner}>
            <Text style={styles.multiPickBannerText}>
              ✨ Multi-Pick ({selectedBalls.length} núms) = {numCombos} jugadas
              • ₡{totalPlayCost.toLocaleString()}
            </Text>
          </View>
        )}
      </View>

      {/* Fila Híbrida: Input rápido 00-40 (con Gallo Tapado) + Botón Grilla + Botón Agregar (anchos iguales) */}
      <View style={styles.hybridInputRow}>
        <View
          style={[
            styles.pairInputBox,
            theme.isDarkMode && { backgroundColor: theme.colors.inputBg },
            activeField === "pair" && {
              borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
              borderWidth: 2,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => submitBallsPlay([], true)}
            disabled={isInputDisabled}
            style={styles.embeddedGalloBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Gallo Tapado Lotto"
          >
            <MaterialIcons
              name="casino"
              size={18}
              color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
            />
          </TouchableOpacity>
          <TextInput
            ref={pairInputRef}
            value={pairInput}
            showSoftInputOnFocus={false}
            inputMode="none"
            onFocus={() => {
              if (!isInputDisabled) setActiveField("pair");
            }}
            onPressIn={() => {
              if (!isInputDisabled) setActiveField("pair");
            }}
            onChangeText={handlePairInputChange}
            placeholder="00-40"
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            keyboardType="numeric"
            maxLength={2}
            style={styles.pairTextInput}
            editable={!isInputDisabled}
          />
          {isWeb ? (
            <>
              {Boolean(pairInput) && !isInputDisabled && (
                <TouchableOpacity
                  onPress={() => {
                    setPairInput("");
                    setActiveField("pair");
                    pairInputRef.current?.focus();
                  }}
                  style={styles.embeddedClearBtn}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Limpiar número"
                >
                  <MaterialIcons
                    name="cancel"
                    size={17}
                    color={
                      theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"
                    }
                  />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => onToggleKeypad?.("pair")}
                disabled={isInputDisabled}
                style={[
                  styles.embeddedLockBtn,
                  keypadVisible && activeField === "pair" && styles.embeddedLockBtnLocked,
                ]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Mostrar teclado numérico"
              >
                <MaterialIcons
                  name="keyboard"
                  size={18}
                  color={
                    keypadVisible && activeField === "pair"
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
          ) : Boolean(pairInput) && !isInputDisabled ? (
            <TouchableOpacity
              onPress={() => {
                setPairInput("");
                setActiveField("pair");
                pairInputRef.current?.focus();
              }}
              style={styles.embeddedClearBtnMobile}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Limpiar número"
            >
              <MaterialIcons
                name="cancel"
                size={18}
                color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
              />
            </TouchableOpacity>
          ) : (
            <View style={styles.embeddedLockSpacer} pointerEvents="none" />
          )}
        </View>

        <TouchableOpacity
          activeOpacity={0.75}
          disabled={isInputDisabled}
          onPress={() => {
            setActiveField(null);
            pairInputRef.current?.blur?.();
            onOpenGridModal &&
              onOpenGridModal(selectedBalls, revanchaEnabled, (nextBalls) =>
                setSelectedBalls(formatLottoBalls(nextBalls)),
              );
          }}
          style={styles.gridButton}
        >
          <MaterialIcons
            name="apps"
            size={15}
            color={theme.isDarkMode ? theme.colors.text : "#0F172A"}
          />
          <Text style={styles.gridButtonText} numberOfLines={1}>
            Grilla 00-40
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          disabled={selectedBalls.length < requiredCount || isInputDisabled}
          onPress={() => submitBallsPlay(selectedBalls, false)}
          style={[
            styles.addLottoBtn,
            {
              backgroundColor:
                selectedBalls.length >= requiredCount && !isInputDisabled
                  ? primaryColor
                  : theme.isDarkMode
                    ? theme.colors.surfaceMuted
                    : "#CBD5E1",
            },
            selectedBalls.length >= requiredCount &&
              !isInputDisabled &&
              theme.isDarkMode && {
                borderWidth: 1,
                borderColor: theme.colors.borderStrong,
              },
          ]}
        >
          <MaterialIcons
            name="add"
            size={16}
            color={
              (selectedBalls.length < requiredCount || isInputDisabled) &&
              theme.isDarkMode
                ? theme.colors.textMuted
                : "#FFFFFF"
            }
          />
          <Text
            style={[
              styles.addLottoBtnText,
              (selectedBalls.length < requiredCount || isInputDisabled) &&
                theme.isDarkMode && { color: theme.colors.textMuted },
            ]}
            numberOfLines={1}
          >
            Agregar
            {selectedBalls.length >= requiredCount ? ` (${numCombos}x)` : ""}
          </Text>
        </TouchableOpacity>
      </View>
        </View>
      </Pressable>
    </View>
  );
});

export default LottoEntryCard;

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
  topConfigRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  basePriceBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  basePriceLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
  },
  basePriceValue: {
    fontSize: 13,
    fontWeight: "900",
    color: "#0F172A",
  },
  revanchaToggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  revanchaToggleText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#334155",
  },
  ballsTrayBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 8,
    marginBottom: 8,
  },
  trayHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  trayTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.4,
  },
  clearTrayText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#EF4444",
  },
  ballsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    minHeight: 32,
    alignItems: "center",
  },
  emptyTrayHint: {
    fontSize: 11,
    color: "#94A3B8",
    fontStyle: "italic",
  },
  lottoBall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 9,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#1B8755",
  },
  lottoBallMulti: {
    backgroundColor: "#D97706",
  },
  lottoBallText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
  multiPickBanner: {
    marginTop: 6,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  multiPickBannerText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#B45309",
  },
  hybridInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    width: "100%",
  },
  pairInputBox: {
    flex: 1,
    minWidth: 0,
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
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
  embeddedGalloBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  embeddedGalloIcon: {
    fontSize: 16,
    textAlign: "center",
    includeFontPadding: false,
  },
  embeddedLockBtn: {
    width: 30,
    height: 30,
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
    width: 30,
    height: 30,
    flexShrink: 0,
  },
  embeddedClearBtn: {
    paddingHorizontal: 3,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  embeddedClearBtnMobile: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  pairTextInput: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    textAlign: "center",
    fontSize: 14,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      boxSizing: "border-box",
      minWidth: 0,
      width: 0,
    }),
  },
  gridButton: {
    flex: 1,
    minWidth: 0,
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: "#F1F5F9",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 2,
    overflow: "hidden",
    ...(Platform.OS === "web" && {
      minWidth: 0,
      width: 0,
      boxSizing: "border-box",
      cursor: "pointer",
    }),
  },
  gridButtonText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
  },
  addLottoBtn: {
    flex: 1,
    minWidth: 0,
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    borderRadius: 8,
    paddingHorizontal: 2,
    overflow: "hidden",
    ...(Platform.OS === "web" && {
      minWidth: 0,
      width: 0,
      boxSizing: "border-box",
      cursor: "pointer",
    }),
  },
  addLottoBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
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
