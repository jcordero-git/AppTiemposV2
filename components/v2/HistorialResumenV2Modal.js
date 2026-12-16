import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Dialog } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { formatDate } from "../../utils/datetimeUtils";

export default function HistorialResumenV2Modal({
  visible,
  onClose,
  fechaDesde,
  fechaHasta,
  ventaTotalFloat = 0,
  comisionTotalFloat = 0,
  premiosTotalFloat = 0,
  freePlayTotalFloat = 0,
  movimientosTotalFloat = 0,
  totalFinal = null,
  balancePeriodo = 0,
  formatCurrency = (v) => `₡${Number(v || 0).toLocaleString("es-CR")}`,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Animaciones para Top Sheet móvil
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-340)).current;

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      if (!isWeb) {
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        slideAnim.setValue(-340);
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
          toValue: -360,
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
  }, [visible, isWeb]);

  const handleClose = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -360,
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
        onClose();
      });
    } else {
      onClose();
    }
  };

  const renderContent = () => (
    <>
      <View style={styles.modalDateBadge}>
        <Text style={styles.modalDateText}>
          {formatDate(fechaDesde, "dd/MM/yyyy")} —{" "}
          {formatDate(fechaHasta, "dd/MM/yyyy")}
        </Text>
      </View>

      <View style={styles.breakdownList}>
        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Venta Bruta Total:</Text>
          <Text style={styles.breakdownValue}>
            {formatCurrency(ventaTotalFloat)}
          </Text>
        </View>

        {Number(freePlayTotalFloat) > 0 && (
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>Jugadas Gratis Aplicadas:</Text>
            <Text
              style={[
                styles.breakdownValue,
                { color: theme.isDarkMode ? "#2DD4BF" : "#0D9488" },
              ]}
            >
              {formatCurrency(freePlayTotalFloat)}
            </Text>
          </View>
        )}

        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Comisión Generada:</Text>
          <Text style={[styles.breakdownValue, { color: accentColor }]}>
            {formatCurrency(comisionTotalFloat)}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Premios del Periodo:</Text>
          <Text
            style={[
              styles.breakdownValue,
              { color: theme.isDarkMode ? "#FB923C" : "#EA580C" },
            ]}
          >
            {formatCurrency(premiosTotalFloat)}
          </Text>
        </View>

        <View style={[styles.breakdownRow, styles.breakdownRowHighlight]}>
          <Text style={styles.breakdownLabelBold}>Balance Sorteos:</Text>
          <Text
            style={[
              styles.breakdownValueBold,
              {
                color:
                  balancePeriodo >= 0
                    ? theme.isDarkMode
                      ? "#4ADE80"
                      : "#16A34A"
                    : theme.isDarkMode
                      ? "#F87171"
                      : "#DC2626",
              },
            ]}
          >
            {formatCurrency(balancePeriodo)}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Pagos / Movimientos:</Text>
          <Text
            style={[
              styles.breakdownValue,
              {
                color:
                  movimientosTotalFloat >= 0
                    ? theme.isDarkMode
                      ? "#38BDF8"
                      : "#0284C7"
                    : theme.isDarkMode
                      ? "#F87171"
                      : "#DC2626",
              },
            ]}
          >
            {movimientosTotalFloat > 0 ? "+" : movimientosTotalFloat < 0 ? "-" : ""}
            {formatCurrency(Math.abs(movimientosTotalFloat))}
          </Text>
        </View>

        {totalFinal !== null && (
          <View style={[styles.breakdownRow, styles.breakdownRowHighlight]}>
            <Text style={styles.breakdownLabelBold}>
              Total ({totalFinal > 0 ? "Debo" : totalFinal < 0 ? "Me deben" : "Al día"}):
            </Text>
            <Text
              style={[
                styles.breakdownValueBold,
                {
                  color:
                    totalFinal > 0
                      ? theme.isDarkMode
                        ? "#4ADE80"
                        : "#16A34A"
                      : totalFinal < 0
                        ? theme.isDarkMode
                          ? "#F87171"
                          : "#DC2626"
                        : theme.isDarkMode
                          ? theme.colors.text
                          : "#0F172A",
                },
              ]}
            >
              {formatCurrency(Math.abs(totalFinal))}
            </Text>
          </View>
        )}
      </View>
    </>
  );

  // --- RENDER PANTALLAS GRANDES / ESCRITORIO ---
  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH = Platform.OS === "web" ? height * 0.85 : height - 56;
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
              width: 420,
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
                  <MaterialIcons
                    name="assessment"
                    size={20}
                    color={accentColor}
                  />
                </View>
                <Text style={styles.webTitle}>RESUMEN DEL PERIODO</Text>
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

            {renderContent()}
          </Dialog.Content>
        </Dialog>
      </Modal>
    );
  }

  // --- RENDER PANTALLAS PEQUEÑAS / MÓVIL (Top Sheet Animado) ---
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

        {/* Tarjeta Top Sheet */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Encabezado */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons
                  name="assessment"
                  size={19}
                  color={accentColor}
                />
              </View>
              <Text style={styles.mobileTitle}>RESUMEN DEL PERIODO</Text>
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

          {/* Separador */}
          <View style={styles.divider} />

          {/* Contenido */}
          {renderContent()}

          {/* Barra de arrastre */}
          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  // --- Estilos Web ---
  dialogWebBase: {
    backgroundColor: "white",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  actionButton: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: 8,
  },

  // --- Estilos Móvil / Top Sheet ---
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
    backgroundColor: "#ffffff",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    paddingHorizontal: 18,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  mobileTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0f172a",
    letterSpacing: 0.3,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 10,
  },

  modalDateBadge: {
    alignSelf: "center",
    backgroundColor: "#F1F5F9",
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  modalDateText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    letterSpacing: 0.3,
  },
  breakdownList: {
    gap: 6,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
  },
  breakdownRowHighlight: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginTop: 4,
  },
  breakdownLabel: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  breakdownLabelBold: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#0F172A",
  },
  breakdownValueBold: {
    fontSize: 16,
    fontWeight: "bold",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 14,
  },
  closeBtnFooter: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeBtnFooterText: {
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "800",
  },
});
