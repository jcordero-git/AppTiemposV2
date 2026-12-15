import React, { useState, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  StatusBar,
} from "react-native";
import { Menu } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";

export default function VentaMenuModal({
  visible,
  onClose,
  anchor,
  tiempoSeleccionado = null,
  onNuevoTiempo,
  onPreCargar,
  onCategorias,
  onBorrarTiempo,
  menuCategoriasItemRef,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width } = useWindowDimensions();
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

  const handleAction = (actionFn) => {
    if (!isWeb) {
      handleClose();
      setTimeout(() => {
        if (actionFn) actionFn();
      }, 150);
    } else {
      onClose();
      if (actionFn) actionFn();
    }
  };

  // --- VERSIÓN PANTALLAS GRANDES / WEB: MENÚ DESPLEGABLE EXISTENTE ---
  if (isWeb) {
    return (
      <Menu
        visible={visible}
        onDismiss={onClose}
        anchor={anchor}
        contentStyle={{ backgroundColor: "white", marginRight: 15, borderRadius: 8 }}
      >
        <Menu.Item
          onPress={() => handleAction(onNuevoTiempo)}
          title="Nuevo Tiempo"
          titleStyle={{ color: primaryColor, fontWeight: "600" }}
        />
        <Menu.Item
          onPress={() => handleAction(onPreCargar)}
          title="Pre Cargar"
          titleStyle={{ color: "#000" }}
        />
        {tiempoSeleccionado == null && (
          <View ref={menuCategoriasItemRef} collapsable={false}>
            <Menu.Item
              onPress={() => handleAction(onCategorias)}
              title="Categorías Predeterminadas"
              titleStyle={{ color: "#000" }}
            />
          </View>
        )}
        {tiempoSeleccionado &&
          tiempoSeleccionado.id > 0 &&
          tiempoSeleccionado.status === 201 && (
            <Menu.Item
              onPress={() => handleAction(onBorrarTiempo)}
              title="Borrar Tiempo"
              titleStyle={{ color: "red" }}
            />
          )}
      </Menu>
    );
  }

  // --- VERSIÓN PANTALLAS PEQUEÑAS / MÓVIL: ANCHOR EN HEADER + BOTTOM SHEET ---
  return (
    <>
      {anchor}

      {showModal && (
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

            {/* Top Sheet Card deslizante (desde arriba) */}
            <Animated.View
              style={[
                styles.modalCardMobile,
                { transform: [{ translateY: slideAnim }] },
              ]}
            >
              {/* Encabezado: Ícono temático + Título + Botón Cerrar */}
              <View style={styles.mobileHeaderRow}>
                <View style={styles.headerLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                    <MaterialIcons name="more-vert" size={20} color={primaryColor} />
                  </View>
                  <Text style={styles.mobileTitle}>OPCIONES</Text>
                </View>

                <TouchableOpacity
                  onPress={handleClose}
                  style={styles.closeButton}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              {/* Lista de Opciones */}
              <View style={styles.optionsList}>
                {/* 1. Nuevo Tiempo */}
                <TouchableOpacity
                  style={styles.optionRow}
                  activeOpacity={0.7}
                  onPress={() => handleAction(onNuevoTiempo)}
                >
                  <View style={[styles.optionIconCircle, { backgroundColor: iconBgColor }]}>
                    <MaterialIcons name="add-circle-outline" size={20} color={primaryColor} />
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionTitle}>Nuevo Tiempo</Text>
                    <Text style={styles.optionSubtitle}>Iniciar una nueva venta limpia</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="#CBD5E1" />
                </TouchableOpacity>

                {/* 2. Pre Cargar */}
                <TouchableOpacity
                  style={styles.optionRow}
                  activeOpacity={0.7}
                  onPress={() => handleAction(onPreCargar)}
                >
                  <View style={[styles.optionIconCircle, { backgroundColor: iconBgColor }]}>
                    <MaterialIcons name="cloud-download" size={20} color={primaryColor} />
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionTitle}>Pre Cargar</Text>
                    <Text style={styles.optionSubtitle}>Cargar números desde un ticket previo</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="#CBD5E1" />
                </TouchableOpacity>

                {/* 3. Categorías Predeterminadas */}
                {tiempoSeleccionado == null && (
                  <View ref={menuCategoriasItemRef} collapsable={false}>
                    <TouchableOpacity
                      style={styles.optionRow}
                      activeOpacity={0.7}
                      onPress={() => handleAction(onCategorias)}
                    >
                      <View style={[styles.optionIconCircle, { backgroundColor: iconBgColor }]}>
                        <MaterialIcons name="auto-fix-high" size={20} color={primaryColor} />
                      </View>
                      <View style={styles.optionInfo}>
                        <Text style={styles.optionTitle}>Categorías Predeterminadas</Text>
                        <Text style={styles.optionSubtitle}>Configurar montos predeterminados</Text>
                      </View>
                      <MaterialIcons name="chevron-right" size={20} color="#CBD5E1" />
                    </TouchableOpacity>
                  </View>
                )}

                {/* 4. Borrar Tiempo (si aplica) */}
                {tiempoSeleccionado &&
                  tiempoSeleccionado.id > 0 &&
                  tiempoSeleccionado.status === 201 && (
                    <TouchableOpacity
                      style={[styles.optionRow, styles.optionRowDanger]}
                      activeOpacity={0.7}
                      onPress={() => handleAction(onBorrarTiempo)}
                    >
                      <View style={[styles.optionIconCircle, { backgroundColor: "#FEE2E2" }]}>
                        <MaterialIcons name="delete-outline" size={20} color="#DC2626" />
                      </View>
                      <View style={styles.optionInfo}>
                        <Text style={[styles.optionTitle, { color: "#DC2626" }]}>Borrar Tiempo</Text>
                        <Text style={[styles.optionSubtitle, { color: "#991B1B" }]}>
                          Anular y eliminar este ticket
                        </Text>
                      </View>
                      <MaterialIcons name="chevron-right" size={20} color="#FCA5A5" />
                    </TouchableOpacity>
                  )}
              </View>

              {/* Barra de arrastre al fondo en Top Sheet */}
              <View style={styles.handleBar} />
            </Animated.View>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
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
  optionsList: {
    paddingVertical: 4,
    gap: 8,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  optionRowDanger: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FEE2E2",
  },
  optionIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  optionInfo: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  optionSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
});
