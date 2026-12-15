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
  StatusBar,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";

export default function DesgloseVentaModal({
  visible,
  onClose,
  useReventado = false,
  ventaTotalNormalFloat = 0,
  ventaTotalReventadosFloat = 0,
  ventaTotalTotalFloat = 0,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Animaciones para Bottom Sheet en pantallas pequeñas
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(340)).current;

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

        slideAnim.setValue(340);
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
          toValue: 360,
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
          toValue: 360,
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

  // --- RENDER PANTALLAS GRANDES / ESCRITORIO ---
  if (isWeb) {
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
            {
              position: "absolute",
              bottom: 55,
              left: 0,
              width: 420,
              maxHeight: height * 0.85,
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
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: iconBgColor, width: 34, height: 34, borderRadius: 17 },
                ]}
              >
                <MaterialIcons name="assessment" size={20} color={primaryColor} />
              </View>
              <Text style={styles.webTitle}>DESGLOSE DE VENTA</Text>
            </View>

            <View style={styles.breakdownList}>
              {useReventado && (
                <>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>NORMAL:</Text>
                    <Text style={styles.breakdownValue}>
                      ₡{ventaTotalNormalFloat}
                    </Text>
                  </View>

                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>REVENTADOS:</Text>
                    <Text style={styles.breakdownValue}>
                      ₡{ventaTotalReventadosFloat}
                    </Text>
                  </View>
                </>
              )}

              <View style={[styles.breakdownRow, styles.breakdownRowTotal]}>
                <Text style={styles.breakdownTotalLabel}>TOTAL:</Text>
                <Text style={[styles.breakdownTotalValue, { color: primaryColor }]}>
                  ₡{ventaTotalTotalFloat}
                </Text>
              </View>
            </View>
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              textColor="red"
              style={styles.actionButton}
              onPress={onClose}
            >
              CERRAR
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Modal>
    );
  }

  // --- RENDER PANTALLAS PEQUEÑAS / MÓVIL (Bottom Sheet Animado) ---
  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayMobileContainer}>
        {/* Backdrop animado con desvanecimiento */}
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta Bottom Sheet deslizante (desde abajo) */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Barra de arrastre superior */}
          <View style={styles.handleBar} />

          {/* Encabezado: Ícono temático + Título + Botón Cerrar */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                <MaterialIcons name="assessment" size={19} color={primaryColor} />
              </View>
              <Text style={styles.mobileTitle}>DESGLOSE DE VENTA</Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Separador */}
          <View style={styles.divider} />

          {/* Contenido Desglose */}
          <View style={styles.breakdownList}>
            {useReventado && (
              <>
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>NORMAL:</Text>
                  <Text style={styles.breakdownValue}>
                    ₡{ventaTotalNormalFloat}
                  </Text>
                </View>

                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>REVENTADOS:</Text>
                  <Text style={styles.breakdownValue}>
                    ₡{ventaTotalReventadosFloat}
                  </Text>
                </View>
              </>
            )}

            <View style={[styles.breakdownRow, styles.breakdownRowTotal]}>
              <Text style={styles.breakdownTotalLabel}>TOTAL:</Text>
              <Text style={[styles.breakdownTotalValue, { color: primaryColor }]}>
                ₡{ventaTotalTotalFloat}
              </Text>
            </View>
          </View>

          {/* Botón Cerrar */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={styles.closeBtnFooter}
              onPress={handleClose}
              activeOpacity={0.8}
            >
              <Text style={styles.closeBtnFooterText}>CERRAR</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // --- Estilos Web ---
  dialogWebBase: {
    backgroundColor: "white",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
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

  // --- Estilos Móvil / Bottom Sheet ---
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-end",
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
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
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
    marginBottom: 12,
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
    fontSize: 17,
    fontWeight: "bold",
    color: "#0f172a",
    letterSpacing: 0.3,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 12,
  },

  // --- Filas de desglose ---
  breakdownList: {
    gap: 8,
    paddingVertical: 6,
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
  breakdownRowTotal: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginTop: 6,
  },
  breakdownLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#475569",
  },
  breakdownValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  breakdownTotalLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  breakdownTotalValue: {
    fontSize: 18,
    fontWeight: "900",
  },

  // --- Footer ---
  footerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 16,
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
