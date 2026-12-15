// components/SorteoSelectorModal.js

import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
  Switch,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { mSorteo } from "../models/mSorteo";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";
import { isAvailableOn } from "../utils/drawCategoryAvailability";

export default function SorteoSelectorModal({
  visible,
  onClose,
  onSelect,
  leftPosition,
  selectedDate,
}) {
  const { userData } = useAuth();
  const { theme } = useTheme();
  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";
  const [sorteoItems, setSorteoItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showJugados, setShowJugados] = useState(false);
  /** @type {mSorteo[]} */
  let mSorteos = [];
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Animaciones para modal bottom-sheet en pantallas pequeñas
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(340)).current;

  useEffect(() => {
    if (visible) {
      setLoading(true);
      fetch(`${backend_url}/api/drawCategory/user/${userData?.id}`)
        .then((res) => res.json())
        .then((data) => {
          const sorteosOrdenados = data.sort((a, b) => {
            const horaA = new Date(`1970-01-01T${a.limitTime}Z`);
            const horaB = new Date(`1970-01-01T${b.limitTime}Z`);
            return horaA - horaB;
          });

          if (Array.isArray(sorteosOrdenados)) {
            mSorteos = sorteosOrdenados;
          } else {
            console.warn(
              "⚠️ 'data sorteos' no es un array válido:",
              sorteosOrdenados,
            );
          }
          setSorteoItems(Array.isArray(mSorteos) ? mSorteos : []);
        })
        .catch((error) => {
          console.error("Error al obtener sorteos", error);
          setSorteoItems([]);
        })
        .finally(() => setLoading(false));
    }
  }, [visible, backend_url, userData?.id]);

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

  const effectiveDate =
    selectedDate || mFechaSeleccionada.getFecha() || new Date();

  const sorteosFiltrados = sorteoItems.filter((item) => {
    if (!isAvailableOn(item, effectiveDate)) {
      return false;
    }
    if (showJugados) return true;
    const now = new Date();
    const [hh, mm, ss] = (item.limitTime || "23:59:59").split(":");
    const limit = new Date();
    limit.setHours(Number(hh), Number(mm), Number(ss || 0), 0);
    return now <= limit;
  });

  const formatHora = (limitTime) => {
    if (!limitTime) return "";
    const [hh, mm] = limitTime.split(":");
    const h = Number(hh);
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mm} ${ampm}`;
  };

  // --- RENDER PANTALLAS GRANDES / WEB (Se mantiene el comportamiento y diseño actual) ---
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
              top: 74,
              width: 420,
              maxHeight: height * 0.85,
              elevation: 10,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
            leftPosition && { left: 0 },
            !leftPosition && { right: 0 },
          ]}
        >
          <Dialog.Content>
            {/* Header: ícono + título + toggle */}
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <MaterialIcons
                  name="event"
                  size={28}
                  color={theme?.primary || "#000"}
                />
                <Text style={styles.webTitle}>SORTEOS</Text>
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Todos</Text>
                <Switch
                  value={showJugados}
                  onValueChange={setShowJugados}
                  trackColor={{
                    false: "#ccc",
                    true: theme?.primary || "#4CAF50",
                  }}
                  thumbColor={showJugados ? "#fff" : "#f4f3f4"}
                />
              </View>
            </View>

            {/* Lista de sorteos */}
            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator
                  size="large"
                  color={theme?.primary || "green"}
                />
                <Text style={{ marginTop: 10 }}>Cargando sorteos...</Text>
              </View>
            ) : (
              <FlatList
                data={sorteosFiltrados}
                keyExtractor={(item) => item.id.toString()}
                style={{ maxHeight: height * 0.7 }}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.webItem}
                    onPress={() => {
                      onSelect(item);
                      onClose();
                    }}
                  >
                    <Text style={styles.webItemText}>{item.name}</Text>
                    <View style={styles.webItemTimeRow}>
                      <MaterialIcons name="schedule" size={14} color="#888" />
                      <Text style={styles.webItemTimeText}>
                        {formatHora(item.limitTime)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={styles.emptyText}>
                    No hay sorteos disponibles
                  </Text>
                }
              />
            )}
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

  // --- RENDER PANTALLAS PEQUEÑAS / MÓVIL (Mismo diseño bottom-sheet animado que CuentaModal) ---
  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayMobileContainer}>
        {/* Panel bloqueador (backdrop) que se desvanece suavemente */}
        <Animated.View
          style={[styles.backdrop, { opacity: backdropAnim }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta del modal con transición deslizante hacia arriba desde abajo */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Indicador de arrastre en móvil */}
          <View style={styles.handleBar} />

          {/* Encabezado: Ícono + Título + Toggle 'Todos' + Botón de cerrar */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: (theme?.primary || "#3B82F6") + "18",
                  },
                ]}
              >
                <MaterialIcons
                  name="event"
                  size={20}
                  color={theme?.primary || "#1E293B"}
                />
              </View>
              <Text style={styles.mobileTitle}>SORTEOS</Text>
            </View>

            <View style={styles.mobileHeaderRight}>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Todos</Text>
                <Switch
                  value={showJugados}
                  onValueChange={setShowJugados}
                  trackColor={{
                    false: "#CBD5E1",
                    true: theme?.primary || "#3B82F6",
                  }}
                  thumbColor={showJugados ? "#FFFFFF" : "#F8FAFC"}
                />
              </View>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeButton}
                activeOpacity={0.7}
              >
                <MaterialIcons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Separador fino */}
          <View style={styles.divider} />

          {/* Lista de Sorteos scrolleable con altura adaptativa */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator
                size="large"
                color={theme?.primary || "#3B82F6"}
              />
              <Text style={styles.loadingText}>Cargando sorteos...</Text>
            </View>
          ) : (
            <FlatList
              data={sorteosFiltrados}
              keyExtractor={(item) => item.id.toString()}
              style={{ maxHeight: height * 0.62 }}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.mobileItem}
                  activeOpacity={0.65}
                  onPress={() => {
                    onSelect(item);
                    handleClose();
                  }}
                >
                  <View style={styles.mobileItemLeft}>
                    <View
                      style={[
                        styles.itemDot,
                        {
                          backgroundColor: theme?.primary || "#3B82F6",
                        },
                      ]}
                    />
                    <Text style={styles.mobileItemText} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>
                  <View style={styles.mobileItemTimeBadge}>
                    <MaterialIcons name="schedule" size={13} color="#64748B" />
                    <Text style={styles.mobileItemTimeText}>
                      {formatHora(item.limitTime)}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialIcons name="event-busy" size={40} color="#CBD5E1" />
                  <Text style={styles.emptyText}>
                    No hay sorteos disponibles
                  </Text>
                </View>
              }
            />
          )}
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
    justifyContent: "space-between",
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#000",
  },
  webItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  webItemText: {
    fontSize: 15,
    color: "#222",
  },
  webItemTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  webItemTimeText: {
    fontSize: 13,
    color: "#888",
  },

  // --- Estilos para versión Móvil / Bottom Sheet (Mismo diseño CuentaModal) ---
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
  mobileHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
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
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: "#64748b",
  },
  mobileItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#f8fafc",
  },
  mobileItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  itemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mobileItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1e293b",
  },
  mobileItemTimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  mobileItemTimeText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
  },
  loadingContainer: {
    height: 160,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: "#64748b",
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
  actionButton: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: 3,
  },
});
