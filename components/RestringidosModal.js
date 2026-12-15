import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";
import TablaRestricciones from "./TablaRestricciones";

export default function RestringidosModal({
  visible,
  onClose,
  onSelect,
  data = [],
  useReventado = false,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [searchText, setSearchText] = useState("");
  const [filteredData, setFilteredData] = useState(data);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // Animaciones para versión Bottom Sheet móvil (pantallas pequeñas)
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(360)).current;

  useEffect(() => {
    const sorted = [...(data || [])].sort((a, b) => {
      return parseInt(a.numero, 10) - parseInt(b.numero, 10);
    });

    if (!searchText.trim()) {
      setFilteredData(sorted);
    } else {
      const lower = searchText.trim().toLowerCase();
      setFilteredData(
        sorted.filter((item) =>
          String(item.numero || "").toLowerCase().includes(lower),
        ),
      );
    }
  }, [searchText, data]);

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

        slideAnim.setValue(360);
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
          toValue: 380,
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
          toValue: 380,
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
    } else {
      if (onClose) onClose();
    }
  };

  // --- RENDER PANTALLAS GRANDES / ESCRITORIO (Se preserva modal tal como estaba antes) ---
  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH =
      Platform.OS === "web"
        ? Math.max(320, height - 74 - 55)
        : Math.max(280, height - 96);
    const tableH =
      Platform.OS === "web"
        ? Math.max(140, dialogMaxH - 210)
        : Math.max(120, height - 120 - 220);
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
            styles.dialogBase,
            {
              position: "absolute",
              top: dialogTop,
              left: 0,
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
          <Dialog.Content style={{ marginTop: 0, paddingTop: 14, paddingBottom: 2 }}>
            {/* Header original de escritorio */}
            <View style={styles.webHeaderRow}>
              <MaterialIcons
                name="warning"
                size={35}
                color={theme?.primary || "#4CAF50"}
              />
              <Text style={styles.webTitle}>
                RESTRINGIDOS DISPONIBLES
              </Text>
            </View>

            <View style={{ maxHeight: dialogMaxH - 130 }}>
              {/* Buscador estandarizado V2 (alto 40, borde 1.5, fondo blanco) */}
              <View
                style={[
                  styles.searchContainer,
                  isSearchFocused && { borderColor: primaryColor },
                ]}
              >
                <MaterialIcons
                  name="search"
                  size={18}
                  color={isSearchFocused ? primaryColor : "#94A3B8"}
                  style={styles.searchIcon}
                />
                <TextInput
                  placeholder="Buscar número..."
                  placeholderTextColor="#94A3B8"
                  value={searchText}
                  onChangeText={setSearchText}
                  keyboardType="number-pad"
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => setIsSearchFocused(false)}
                  style={styles.searchInput}
                />
                {!!searchText && (
                  <TouchableOpacity
                    onPress={() => setSearchText("")}
                    style={styles.clearButton}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons name="cancel" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Tabla con diseño V2 adaptada al tema */}
              <View style={{ height: tableH, width: "100%" }}>
                <TablaRestricciones
                  data={filteredData}
                  useReventado={useReventado}
                />
              </View>
            </View>
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              textColor="red"
              style={styles.webCloseBtn}
              onPress={onClose}
            >
              CERRAR
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Modal>
    );
  }

  // --- RENDER PANTALLAS PEQUEÑAS / MÓVIL (Bottom Sheet Animado V2) ---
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

        {/* Modal Card animado deslizable desde abajo */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* Manija de arrastre / Handle bar */}
          <View style={styles.handleBar} />

          {/* Encabezado Móvil idéntico a Tiempos Vendidos */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: iconBgColor },
                ]}
              >
                <MaterialIcons name="warning" size={19} color={primaryColor} />
              </View>
              <Text style={styles.mobileTitle}>RESTRINGIDOS DISPONIBLES</Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
              accessibilityLabel="Cerrar modal"
            >
              <MaterialIcons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Separador fino */}
          <View style={styles.divider} />

          {/* Barra de Búsqueda estandarizada V2 */}
          <View
            style={[
              styles.searchContainer,
              isSearchFocused && { borderColor: primaryColor },
            ]}
          >
            <MaterialIcons
              name="search"
              size={18}
              color={isSearchFocused ? primaryColor : "#94A3B8"}
              style={styles.searchIcon}
            />
            <TextInput
              placeholder="Buscar número..."
              placeholderTextColor="#94A3B8"
              value={searchText}
              onChangeText={setSearchText}
              keyboardType="number-pad"
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              style={styles.searchInput}
            />
            {!!searchText && (
              <TouchableOpacity
                onPress={() => setSearchText("")}
                style={styles.clearButton}
                activeOpacity={0.7}
              >
                <MaterialIcons name="cancel" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Contenedor de la Tabla */}
          <View
            style={[
              styles.mobileTableWrapper,
              { height: Math.min(height * 0.62, 440) },
            ]}
          >
            <TablaRestricciones
              data={filteredData}
              useReventado={useReventado}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // --- Estilos Pantallas Grandes / Web ---
  dialogBase: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  webTitle: {
    marginLeft: 8,
    fontWeight: "bold",
    color: "#000000",
    fontSize: 18,
  },
  webCloseBtn: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: 8,
  },

  // --- Estilos Pantallas Pequeñas / Móvil (Bottom Sheet) ---
  overlayMobileContainer: {
    flex: 1,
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
    paddingTop: 8,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 4,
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
  mobileTableWrapper: {
    width: "100%",
    minHeight: 200,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },

  // --- Buscador Estandarizado (Estilo V2 con altura 40, borde 1.5, fondo blanco) ---
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
    marginBottom: 10,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
    paddingVertical: 0,
    backgroundColor: "transparent",
    borderWidth: 0,
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      outlineWidth: 0,
      outline: "none",
      boxShadow: "none",
      border: "none",
    }),
  },
  clearButton: {
    padding: 4,
    justifyContent: "center",
    alignItems: "center",
  },
});
