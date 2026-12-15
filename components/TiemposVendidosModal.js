import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  ScrollView,
  Pressable,
  TouchableOpacity,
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
import { formatDateLocal } from "../utils/datetimeUtils";

export default function TiemposVendidosModal({
  visible,
  onClose,
  tiemposAnteriores = [],
  tiempoSeleccionado = null,
  onSelect,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Animaciones para versión Top Sheet móvil (despliegue desde arriba)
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

  const handleSelectItem = (item) => {
    if (onSelect) {
      onSelect(item);
    }
    handleClose();
  };

  // --- RENDER PANTALLAS GRANDES / ESCRITORIO (Se preserva comportamiento previo) ---
  // --- RENDER PANTALLAS GRANDES / ESCRITORIO (Se preserva comportamiento previo) ---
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
              right: 0,
              top: 74,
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
                <MaterialIcons
                  name="format-list-numbered"
                  size={22}
                  color={primaryColor}
                />
              </View>
              <Text style={styles.webTitle}>TIEMPOS VENDIDOS</Text>
            </View>

            <View style={{ maxHeight: height * 0.65 }}>
              <ScrollView
                contentContainerStyle={{ paddingHorizontal: 4 }}
                showsVerticalScrollIndicator={false}
              >
                {tiemposAnteriores.map((item, index) => {
                  const esSeleccionado = tiempoSeleccionado?.id === item.id;
                  return (
                    <Pressable
                      key={item.id || index}
                      onPress={() => handleSelectItem(item)}
                      style={styles.itemRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemCodeText}>
                          Código: # {item.id || ""}
                        </Text>
                        <Text style={styles.itemClientText}>
                          Cliente: {item.clientName || "Sin nombre"}
                        </Text>
                        <Text style={styles.itemDateText}>
                          Fecha:{" "}
                          {formatDateLocal(
                            item.updatedAt,
                            "dd/MM/yyyy hh:mm:ss a",
                          )}
                        </Text>
                      </View>

                      {esSeleccionado && (
                        <MaterialIcons
                          name="check-circle"
                          size={22}
                          color={primaryColor}
                        />
                      )}

                      {item.status === 202 && (
                        <View style={styles.anuladoBadge}>
                          <Text style={styles.anuladoText}>ANULADO</Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
                {tiemposAnteriores.length === 0 && (
                  <View style={styles.emptyContainer}>
                    <MaterialIcons name="receipt-long" size={38} color="#CBD5E1" />
                    <Text style={styles.emptyText}>No hay tiempos vendidos</Text>
                  </View>
                )}
              </ScrollView>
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

  // --- RENDER PANTALLAS PEQUEÑAS / MÓVIL (Bottom Sheet Animado idéntico a CuentaModal) ---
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
        <Animated.View
          style={[styles.backdrop, { opacity: backdropAnim }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta Top Sheet deslizante (desde arriba) */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Encabezado: Ícono temático + Título + Botón Cerrar */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: iconBgColor },
                ]}
              >
                <MaterialIcons
                  name="format-list-numbered"
                  size={19}
                  color={primaryColor}
                />
              </View>
              <Text style={styles.mobileTitle}>TIEMPOS VENDIDOS</Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Separador fino */}
          <View style={styles.divider} />

          {/* Lista de Tiempos Vendidos */}
          <ScrollView
            style={{ maxHeight: height * 0.65 }}
            contentContainerStyle={{ paddingBottom: 16 }}
            showsVerticalScrollIndicator={false}
          >
            {tiemposAnteriores.map((item, index) => {
              const esSeleccionado = tiempoSeleccionado?.id === item.id;
              return (
                <Pressable
                  key={item.id || index}
                  onPress={() => handleSelectItem(item)}
                  style={[
                    styles.mobileItemCard,
                    esSeleccionado && {
                      borderColor: primaryColor,
                      backgroundColor: `${primaryColor}08`,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.itemTopRow}>
                      <Text style={styles.mobileItemCodeText}>
                        Código: #{item.id || ""}
                      </Text>
                      {esSeleccionado && (
                        <View style={styles.selectedBadge}>
                          <MaterialIcons
                            name="check-circle"
                            size={16}
                            color={primaryColor}
                          />
                          <Text
                            style={[
                              styles.selectedBadgeText,
                              { color: primaryColor },
                            ]}
                          >
                            Cargado
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.mobileItemClientText}>
                      Cliente: {item.clientName || "Sin nombre"}
                    </Text>

                    <View style={styles.itemDateRow}>
                      <MaterialIcons name="schedule" size={13} color="#64748B" />
                      <Text style={styles.mobileItemDateText}>
                        {formatDateLocal(
                          item.updatedAt,
                          "dd/MM/yyyy hh:mm:ss a",
                        )}
                      </Text>
                    </View>
                  </View>

                  {/* Sello ANULADO diagonal */}
                  {item.status === 202 && (
                    <View style={styles.anuladoBadge}>
                      <Text style={styles.anuladoText}>ANULADO</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}

            {tiemposAnteriores.length === 0 && (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="receipt-long" size={42} color="#CBD5E1" />
                <Text style={styles.emptyText}>No hay tiempos vendidos</Text>
              </View>
            )}
          </ScrollView>

          {/* Barra de arrastre al fondo en Top Sheet */}
          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // --- Estilos para versión Web (idénticos a los existentes) ---
  dialogWebBase: {
    backgroundColor: "white",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  itemRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    position: "relative",
    overflow: "hidden",
  },
  itemCodeText: {
    fontWeight: "bold",
    fontSize: 14,
    color: "#0F172A",
  },
  itemClientText: {
    fontWeight: "600",
    fontSize: 13,
    color: "#334155",
    marginTop: 2,
  },
  itemDateText: {
    color: "#64748B",
    fontSize: 12,
    marginTop: 2,
  },
  actionButton: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: 8,
  },

  // --- Estilos para versión Móvil / Top Sheet (despliegue desde arriba) ---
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
    paddingHorizontal: 20,
    paddingTop:
      Platform.OS === "ios"
        ? 52
        : Platform.OS === "android"
        ? (StatusBar.currentHeight || 24) + 12
        : 20,
    paddingBottom: 14,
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
    marginTop: 14,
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
    marginVertical: 10,
  },
  mobileItemCard: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    marginBottom: 8,
    position: "relative",
    overflow: "hidden",
  },
  itemTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  mobileItemCodeText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  selectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  selectedBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  mobileItemClientText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginTop: 3,
  },
  itemDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  mobileItemDateText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  anuladoBadge: {
    position: "absolute",
    top: "28%",
    right: "-15%",
    transform: [{ rotate: "-30deg" }],
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    paddingHorizontal: 70,
    paddingVertical: 4,
    zIndex: 10,
  },
  anuladoText: {
    color: "#DC2626",
    fontWeight: "bold",
    fontSize: 14,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 36,
    gap: 8,
  },
  emptyText: {
    textAlign: "center",
    color: "#94a3b8",
    fontSize: 14,
  },
});
