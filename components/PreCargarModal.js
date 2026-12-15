import React, { useState, useEffect, useRef } from "react";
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
  StatusBar,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";

export default function PreCargarModal({
  visible,
  onClose,
  codigo = "",
  setCodigo,
  sorteoNombre = "",
  onOpenSorteoSelector,
  onConfirm,
  onOpenScanner,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Animaciones para versión Top Sheet móvil (despliegue desde arriba)
  const [showModal, setShowModal] = useState(visible);
  const [isFocused, setIsFocused] = useState(false);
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

  const handleConfirmAction = () => {
    if (onConfirm) {
      onConfirm(codigo);
    }
  };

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
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: iconBgColor, width: 34, height: 34, borderRadius: 17 },
                  ]}
                >
                  <MaterialIcons name="qr-code" size={20} color={primaryColor} />
                </View>
                <Text style={styles.webTitle}>PRE CARGAR</Text>
              </View>

              {Platform.OS !== "web" && onOpenScanner && (
                <TouchableOpacity
                  style={styles.webScannerButton}
                  onPress={onOpenScanner}
                >
                  <MaterialIcons name="camera-alt" size={22} color={primaryColor} />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.webInputRow}>
              <TextInput
                placeholder="CÓDIGO"
                placeholderTextColor="#94A3B8"
                value={codigo}
                onChangeText={setCodigo}
                keyboardType="number-pad"
                style={[
                  styles.webInput,
                  {
                    flex: 1,
                    marginTop: 15,
                    textAlign: "center",
                    fontSize: 18,
                    letterSpacing: 1,
                    fontWeight: "bold",
                    fontFamily: "monospace",
                  },
                ]}
              />
            </View>

            <Pressable
              style={styles.webDialogSelectorField}
              onPress={onOpenSorteoSelector}
            >
              <Text
                style={{
                  color: sorteoNombre ? "#000" : "#aaa",
                  textAlign: "center",
                }}
              >
                {sorteoNombre || "Sorteo"}
              </Text>
            </Pressable>
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              accessibilityLabel="cerrar-boton"
              textColor="red"
              style={styles.webCancelButton}
              onPress={onClose}
            >
              CANCELAR
            </Button>
            <Button
              textColor={primaryColor}
              style={styles.webOkButton}
              onPress={handleConfirmAction}
            >
              OK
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
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta Top Sheet deslizante (desde arriba) */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* Encabezado: Ícono temático + Título + Escáner + Botón Cerrar */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                <MaterialIcons name="qr-code" size={20} color={primaryColor} />
              </View>
              <Text style={styles.mobileTitle}>PRE CARGAR</Text>
            </View>

            <View style={styles.mobileHeaderRight}>
              {Platform.OS !== "web" && onOpenScanner && (
                <TouchableOpacity
                  onPress={onOpenScanner}
                  style={[styles.scannerButton, { backgroundColor: iconBgColor }]}
                  activeOpacity={0.7}
                  accessibilityLabel="Escanear código con cámara"
                >
                  <MaterialIcons name="camera-alt" size={18} color={primaryColor} />
                </TouchableOpacity>
              )}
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

          {/* Formulario de Precarga */}
          <View style={styles.formContainer}>
            {/* Campo Código */}
            <View
              style={[
                styles.inputContainer,
                isFocused && { borderColor: primaryColor },
              ]}
            >
              <TextInput
                placeholder="CÓDIGO"
                placeholderTextColor="#94A3B8"
                value={codigo}
                onChangeText={setCodigo}
                keyboardType="number-pad"
                autoFocus={true}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                style={styles.mobileInput}
              />
              {!!codigo && (
                <TouchableOpacity
                  onPress={() => setCodigo("")}
                  style={styles.clearButton}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="cancel" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            {/* Selector de Sorteo */}
            <Pressable
              style={styles.selectorField}
              onPress={onOpenSorteoSelector}
            >
              <View style={styles.selectorLeft}>
                <MaterialIcons name="event" size={18} color={primaryColor} />
                <Text
                  style={[
                    styles.selectorText,
                    sorteoNombre ? styles.selectorTextActive : styles.selectorTextPlaceholder,
                  ]}
                  numberOfLines={1}
                >
                  {sorteoNombre || "Seleccionar Sorteo"}
                </Text>
              </View>
              <MaterialIcons name="keyboard-arrow-down" size={20} color="#64748B" />
            </Pressable>

            {/* Botones de Acción */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.closeActionButton}
                onPress={handleClose}
                activeOpacity={0.7}
              >
                <Text style={styles.closeActionText}>CERRAR</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmActionButton,
                  { backgroundColor: primaryColor },
                ]}
                onPress={handleConfirmAction}
                activeOpacity={0.8}
              >
                <MaterialIcons name="cloud-download" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.confirmActionText}>Cargar</Text>
              </TouchableOpacity>
            </View>
          </View>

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
    justifyContent: "space-between",
    marginBottom: 10,
  },
  webTitle: {
    marginLeft: 8,
    fontWeight: "bold",
    color: "#0F172A",
    fontSize: 17,
    letterSpacing: 0.3,
  },
  webScannerButton: {
    padding: 6,
    borderRadius: 8,
  },
  webInputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  webInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      outlineWidth: 0,
      outline: "none",
      boxShadow: "none",
    }),
  },
  webDialogSelectorField: {
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    marginTop: 10,
    alignItems: "center",
  },
  webCancelButton: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: 8,
  },
  webOkButton: {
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
  mobileHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  scannerButton: {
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
  formContainer: {
    paddingVertical: 6,
    gap: 14,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
  },
  mobileInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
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
  },
  selectorField: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
  },
  selectorLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  selectorText: {
    fontSize: 13,
    fontWeight: "700",
  },
  selectorTextActive: {
    color: "#0F172A",
  },
  selectorTextPlaceholder: {
    color: "#94A3B8",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
  },
  closeActionButton: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeActionText: {
    fontSize: 13,
    fontWeight: "800",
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  confirmActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
