import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import {
  combinationsCount,
  formatLottoBalls,
  pickRandomLottoBalls,
} from "../../utils/v2/v2Combinatorics";

/**
 * Modal de cuadrícula 00–40 para selección táctil de bolitas de Lotto + Multi-Pick C(n,5).
 * Adapta diseño estándar V2:
 * - Web: Dialog React Native Paper posicionado arriba a la derecha (top: 74, right: 0).
 * - Móvil: Top-Sheet animado desde arriba con backdrop y botones CERRAR / APLICAR (40px).
 */
export default function LottoGridV2Modal({
  visible,
  onClose,
  selectedSorteo,
  initialSelectedBalls = [],
  revanchaEnabled = true,
  onConfirmSelection,
  onQuickGalloTapado,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#1B8755";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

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

  const [balls, setBalls] = useState([]);
  const [useRevancha, setUseRevancha] = useState(revanchaEnabled);

  // Animación Top-Sheet móvil
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-380)).current;

  useEffect(() => {
    if (visible) {
      setBalls(formatLottoBalls(initialSelectedBalls));
      setUseRevancha(Boolean(revanchaEnabled && revanchaExtra));
      setShowModal(true);

      if (!isWeb) {
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        slideAnim.setValue(-380);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showModal && !isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -380,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
      });
    } else {
      setShowModal(false);
    }
  }, [visible, isWeb, initialSelectedBalls, revanchaEnabled, revanchaExtra]);

  const handleClose = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -380,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
        if (onClose) onClose();
      });
    } else if (onClose) {
      onClose();
    }
  };

  const allPoolNumbers = useMemo(() => {
    const arr = [];
    for (let i = minBall; i <= maxBall; i++) {
      arr.push(String(i).padStart(2, "0"));
    }
    return arr;
  }, [minBall, maxBall]);

  const toggleBall = (ballStr) => {
    if (balls.includes(ballStr)) {
      setBalls(balls.filter((b) => b !== ballStr));
    } else if (balls.length < maxPickCount) {
      setBalls(formatLottoBalls([...balls, ballStr]));
    }
  };

  const combos =
    balls.length >= requiredCount
      ? combinationsCount(balls.length, requiredCount)
      : 0;
  const unitCost = basePrice + (useRevancha && revanchaExtra ? revanchaPrice : 0);
  const totalCost = combos * unitCost;

  const handleConfirm = () => {
    if (balls.length < requiredCount) return;
    const betCode = lottoBet?.code || "REGULAR";
    if (onConfirmSelection) {
      onConfirmSelection({
        betType: betCode,
        selection: balls.join("-"),
        amount: basePrice * combos,
        revancha: Boolean(useRevancha && revanchaExtra),
        revanchaAmount:
          useRevancha && revanchaExtra ? revanchaPrice * combos : 0,
        expand: balls.length > requiredCount,
        combinationsCount: combos,
        galloTapado: false,
      });
    }
    handleClose();
  };

  const handleRandomPickInGrid = (count = 5) => {
    const picked = pickRandomLottoBalls(count, minBall, maxBall);
    setBalls(picked);
  };

  const handleQuickGallo = (cnt) => {
    if (onQuickGalloTapado) {
      onQuickGalloTapado(cnt, useRevancha);
      handleClose();
    }
  };

  const renderGridContent = () => (
    <View style={styles.gridContentContainer}>
      {/* Switch Revancha + Azar rápido + Limpiar */}
      <View style={styles.subToolbar}>
        {revanchaExtra && (
          <TouchableOpacity
            onPress={() => setUseRevancha((v) => !v)}
            style={[
              styles.revChip,
              useRevancha && {
                backgroundColor: theme.isDarkMode ? "#3A3A46" : primaryColor,
                borderColor: theme.isDarkMode ? "#525260" : primaryColor,
              },
            ]}
          >
            <MaterialIcons
              name={useRevancha ? "check-circle" : "radio-button-unchecked"}
              size={16}
              color={
                useRevancha
                  ? "#FFFFFF"
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#475569"
              }
            />
            <Text
              style={[
                styles.revChipText,
                useRevancha && { color: "#FFFFFF" },
              ]}
            >
              +Revancha (₡{revanchaPrice.toLocaleString()})
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => handleRandomPickInGrid(5)}
          style={styles.randomBtn}
        >
          <MaterialIcons
            name="casino"
            size={16}
            color={theme.isDarkMode ? theme.colors.text : "#0F172A"}
          />
          <Text style={styles.randomBtnText}>Azar 5</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setBalls([])}
          style={styles.clearBtn}
        >
          <Text style={styles.clearBtnText}>Limpiar</Text>
        </TouchableOpacity>
      </View>

      {/* Cuadrícula 00–40 */}
      <View style={styles.gridWrap}>
        {allPoolNumbers.map((numStr) => {
          const isSelected = balls.includes(numStr);
          return (
            <TouchableOpacity
              key={numStr}
              activeOpacity={0.75}
              onPress={() => toggleBall(numStr)}
              style={[
                styles.ballCell,
                isSelected && {
                  backgroundColor: theme.isDarkMode ? "#3A3A46" : primaryColor,
                  borderColor: theme.isDarkMode ? "#636374" : primaryColor,
                },
              ]}
            >
              <Text
                style={[
                  styles.ballCellText,
                  isSelected && styles.ballCellTextActive,
                ]}
              >
                {numStr}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Acciones rápidas de Gallos Tapados directos */}
      {onQuickGalloTapado && (
        <View style={styles.quickGalloStrip}>
          <View style={styles.quickGalloLabelRow}>
            <MaterialIcons
              name="casino"
              size={15}
              color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
            />
            <Text style={styles.quickGalloLabel}>Gallos directos:</Text>
          </View>
          {[1, 3, 5].map((cnt) => (
            <TouchableOpacity
              key={cnt}
              onPress={() => handleQuickGallo(cnt)}
              style={styles.quickGalloChip}
            >
              <Text style={styles.quickGalloChipText}>+{cnt} GT</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );

  // --- RENDER WEB (Dialog posicionado arriba a la derecha) ---
  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH = Platform.OS === "web" ? height * 0.88 : height - 56;
    const gridScrollMaxH = Math.max(200, Math.min(height * 0.58, dialogMaxH - 150));
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <Dialog
          visible={visible}
          onDismiss={onClose}
          style={[
            styles.dialogWebBase,
            theme.isDarkMode && {
              borderWidth: 1,
              borderColor: theme.colors.border,
            },
            {
              position: "absolute",
              right: 0,
              top: dialogTop,
              width: 440,
              maxHeight: dialogMaxH,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              elevation: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: iconBgColor },
                  ]}
                >
                  <MaterialIcons name="apps" size={20} color={accentColor} />
                </View>
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.webTitle}>
                    GRILLA LOTTO ({String(minBall).padStart(2, "0")}–
                    {String(maxBall).padStart(2, "0")})
                  </Text>
                  <Text style={styles.headerSub}>
                    {balls.length} seleccionados{" "}
                    {combos > 0
                      ? `• ${combos} ${combos === 1 ? "jugada" : "jugadas"} (₡${totalCost.toLocaleString()})`
                      : `(mínimo ${requiredCount})`}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={onClose}
                style={styles.closeButton}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name="close"
                  size={18}
                  color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: gridScrollMaxH }}
              showsVerticalScrollIndicator={false}
            >
              {renderGridContent()}
            </ScrollView>
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              mode="contained"
              buttonColor={
                balls.length >= requiredCount
                  ? theme.isDarkMode
                    ? "#2B2B34"
                    : "#0F172A"
                  : theme.isDarkMode
                    ? theme.colors.surfaceMuted
                    : "#CBD5E1"
              }
              textColor="#FFFFFF"
              disabled={balls.length < requiredCount}
              style={{ borderRadius: 8, height: 40, justifyContent: "center", marginBottom: 4 }}
              onPress={handleConfirm}
            >
              APLICAR{combos > 0 ? ` (${combos})` : ""}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Modal>
    );
  }

  // --- RENDER MÓVIL (Top-Sheet Animado) ---
  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayMobileContainer}>
        {/* Backdrop animado */}
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta móvil Top-Sheet */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: iconBgColor },
                ]}
              >
                <MaterialIcons name="apps" size={20} color={accentColor} />
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text style={styles.mobileTitle}>
                  GRILLA LOTTO ({String(minBall).padStart(2, "0")}–
                  {String(maxBall).padStart(2, "0")})
                </Text>
                <Text style={styles.headerSub}>
                  {balls.length} seleccionados{" "}
                  {combos > 0
                    ? `• ${combos} ${combos === 1 ? "jugada" : "jugadas"} (₡${totalCost.toLocaleString()})`
                    : `(mínimo ${requiredCount})`}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons
                name="close"
                size={18}
                color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          <ScrollView
            style={{ maxHeight: height * 0.58 }}
            showsVerticalScrollIndicator={false}
          >
            {renderGridContent()}
          </ScrollView>

          {/* Botones de acción móvil: APLICAR (40px) */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[
                styles.confirmActionButton,
                {
                  backgroundColor:
                    balls.length >= requiredCount
                      ? theme.isDarkMode
                        ? "#2B2B34"
                        : "#0F172A"
                      : theme.isDarkMode
                        ? theme.colors.surfaceMuted
                        : "#CBD5E1",
                },
              ]}
              disabled={balls.length < requiredCount}
              onPress={handleConfirm}
              activeOpacity={0.7}
            >
              <MaterialIcons name="check" size={18} color="#FFFFFF" />
              <Text style={styles.confirmActionText}>
                APLICAR{combos > 0 ? ` (${combos})` : ""}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    marginHorizontal: 12,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSub: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtnWeb: {
    backgroundColor: "#FFFFFF",
    marginBottom: 4,
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
  },
  actionBtnLabel: {
    fontSize: 13,
    fontWeight: "700",
  },

  // Móvil Top-Sheet
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-start",
    alignItems: "center",
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
      overflow: "hidden",
    }),
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
    }),
  },
  modalCardMobile: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
    maxHeight: "92%",
  },
  mobileHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  mobileTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },

  gridContentContainer: {
    paddingVertical: 2,
  },
  subToolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  revChip: {
    flex: 1,
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  revChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  randomBtn: {
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  randomBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
  },
  clearBtn: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  clearBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#EF4444",
  },
  gridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
    paddingVertical: 6,
  },
  ballCell: {
    width: 42,
    height: 40,
    minHeight: 40,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  ballCellText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  ballCellTextActive: {
    color: "#FFFFFF",
  },
  quickGalloStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  quickGalloLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  quickGalloLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  quickGalloChip: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FCD34D",
    justifyContent: "center",
    alignItems: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  quickGalloChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#B45309",
  },

  // Actions móvil
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  closeActionButton: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  closeActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#EF4444",
  },
  confirmActionButton: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: 8,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  confirmActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
});
