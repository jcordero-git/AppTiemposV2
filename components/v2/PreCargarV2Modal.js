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
  ActivityIndicator,
  Alert,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCameraPermissions, CameraView } from "expo-camera";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useKeypad, KeypadModalDock } from "../../context/KeypadContext";
import { getKeypadHeight } from "./NumericKeypadV2";

export default function PreCargarV2Modal({
  visible,
  onClose,
  onPreCargar,
  loading = false,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [codigo, setCodigo] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const {
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    dockRect,
  } = useKeypad();

  useEffect(() => {
    if (!visible && isKeypadVisible && activeFieldId === "precargar_codigo") {
      closeKeypad();
    }
  }, [visible, isKeypadVisible, activeFieldId, closeKeypad]);

  useEffect(() => {
    if (visible && isKeypadVisible && activeFieldId !== "precargar_codigo") {
      openKeypad({
        fieldId: "precargar_codigo",
        value: codigo,
        onChangeText: (v) => {
          setCodigo(v);
          updateValue("precargar_codigo", v);
        },
        mode: "alphanumeric",
      });
    }
  }, [visible, isKeypadVisible]);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-340)).current;
  const webInputRef = useRef(null);
  const mobileInputRef = useRef(null);

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      setCodigo("");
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
    if (loading) return;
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

  const handleOpenScanner = async () => {
    if (Platform.OS === "web") return;
    try {
      const res = await requestPermission();
      if (res?.granted) {
        setScanned(false);
        setCameraVisible(true);
      } else {
        Alert.alert(
          "Permiso de Cámara Requerido",
          "Se necesita acceso a la cámara para escanear el código de barras del tiquete.",
        );
      }
    } catch (_e) {
      Alert.alert("Error", "No se pudo acceder a la cámara.");
    }
  };

  const handleBarCodeScanned = ({ data }) => {
    if (scanned || !data) return;
    setScanned(true);
    setCameraVisible(false);
    const clean = String(data).trim();
    setCodigo(clean);
    if (onPreCargar && clean) {
      onPreCargar(clean);
    }
  };

  const handleConfirm = () => {
    const clean = codigo.trim();
    if (!clean) return;
    if (onPreCargar) {
      onPreCargar(clean);
    }
  };

  // --- RENDER WEB / TABLET ---
  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const baseMaxH = Platform.OS === "web" ? height * 0.85 : height - 56;
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <Dialog
          visible={visible}
          onDismiss={handleClose}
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
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              width: 420,
              maxHeight: isKeypadVisible
                ? dockRect && Platform.OS === "web"
                  ? Math.max(220, dockRect.top - dialogTop - 10)
                  : Math.max(220, height - getKeypadHeight(height, true, true) - (Platform.OS === "web" ? 164 : 84))
                : baseMaxH,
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
                  <MaterialIcons name="qr-code-scanner" size={20} color={accentColor} />
                </View>
                <Text style={styles.webTitle}>PRE-CARGAR TIQUETE</Text>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                disabled={loading}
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

            <View style={styles.infoBanner}>
              <MaterialIcons
                name="auto-fix-high"
                size={18}
                color={theme.isDarkMode ? "#60A5FA" : "#2563EB"}
                style={{ marginRight: 8, marginTop: 2 }}
              />
              <Text
                style={[
                  styles.infoBannerText,
                  theme.isDarkMode && { color: "#93C5FD" },
                ]}
              >
                Ingrese el código o escanee el código de barras. Las jugadas se precargarán automáticamente en la próxima edición abierta.
              </Text>
            </View>

            <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1, position: "relative" }}>
                <TextInput
                  ref={webInputRef}
                  placeholder="CÓDIGO O REFERENCIA"
                  placeholderTextColor={
                    theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                  }
                  showSoftInputOnFocus={false}
                  inputMode="none"
                  value={codigo}
                  onChangeText={(t) => {
                    setCodigo(t);
                    updateValue("precargar_codigo", t);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoFocus={Platform.OS === "web"}
                  editable={!loading}
                  onSubmitEditing={handleConfirm}
                  returnKeyType="done"
                  style={[
                    styles.webInput,
                    isFocused && { borderColor: accentColor },
                  ]}
                  onFocus={() => {
                    setIsFocused(true);
                    if (Platform.OS !== "web" || !isWeb || isKeypadVisible) {
                      openKeypad({
                        fieldId: "precargar_codigo",
                        value: codigo,
                        onChangeText: (v) => {
                          setCodigo(v);
                          updateValue("precargar_codigo", v);
                        },
                        mode: "alphanumeric",
                      });
                    }
                  }}
                  onBlur={() => setIsFocused(false)}
                />
                {!!codigo && (
                  <TouchableOpacity
                    onPress={() => {
                      setCodigo("");
                      updateValue("precargar_codigo", "");
                      webInputRef.current?.focus();
                    }}
                    style={styles.webClearBtn}
                  >
                    <MaterialIcons
                      name="cancel"
                      size={18}
                      color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {isWeb && (
                <TouchableOpacity
                  style={{
                    padding: 8,
                    marginLeft: 8,
                    borderRadius: 8,
                    borderWidth: 1.5,
                    borderColor: theme.isDarkMode
                      ? theme.colors.borderStrong
                      : "#CBD5E1",
                    backgroundColor:
                      isKeypadVisible && activeFieldId === "precargar_codigo"
                        ? theme.isDarkMode
                          ? theme.colors.surfaceMuted
                          : "#E2E8F0"
                        : theme.isDarkMode
                          ? theme.colors.surfaceSubtle
                          : "#FFFFFF",
                  }}
                  onPress={() =>
                    toggleKeypad({
                      fieldId: "precargar_codigo",
                      value: codigo,
                      onChangeText: (v) => {
                        setCodigo(v);
                        updateValue("precargar_codigo", v);
                      },
                      mode: "alphanumeric",
                    })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                >
                  <MaterialIcons
                    name="keyboard"
                    size={20}
                    color={
                      isKeypadVisible && activeFieldId === "precargar_codigo"
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
          </Dialog.Content>

          <Dialog.Actions style={{ paddingHorizontal: 20, paddingBottom: 14 }}>
            <Button
              mode="contained"
              buttonColor={theme.isDarkMode ? "#2B2B34" : "#0F172A"}
              textColor="#FFFFFF"
              loading={loading}
              disabled={!codigo.trim() || loading}
              onPress={handleConfirm}
              style={{ borderRadius: 8, paddingHorizontal: 8, marginBottom: 4 }}
            >
              CARGAR
            </Button>
          </Dialog.Actions>
        </Dialog>
        <KeypadModalDock fieldPrefix="precargar_" />
      </Modal>
    );
  }

  // --- RENDER MÓVIL ---
  if (!showModal) return null;

  return (
    <>
      <Modal
        visible={showModal}
        transparent
        animationType="none"
        onRequestClose={handleClose}
      >
        <View style={styles.overlayMobileContainer}>
          <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
          </Animated.View>

          <Animated.View
            style={[
              styles.modalCardMobile,
              { transform: [{ translateY: slideAnim }] },
            ]}
          >
            {/* Header */}
            <View style={styles.mobileHeaderRow}>
              <View style={styles.headerLeft}>
                <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                  <MaterialIcons name="qr-code-scanner" size={19} color={accentColor} />
                </View>
                <Text style={styles.mobileTitle}>PRE-CARGAR TIQUETE</Text>
              </View>

              <View style={styles.mobileHeaderRight}>
                {Platform.OS !== "web" && (
                  <TouchableOpacity
                    onPress={handleOpenScanner}
                    style={[styles.scannerButton, { backgroundColor: iconBgColor }]}
                    activeOpacity={0.7}
                    accessibilityLabel="Escanear con cámara"
                  >
                    <MaterialIcons name="camera-alt" size={18} color={accentColor} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={handleClose}
                  disabled={loading}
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
            </View>

            <View style={styles.divider} />

            {/* Banner explicativo */}
            <View style={styles.infoBanner}>
              <MaterialIcons
                name="auto-fix-high"
                size={17}
                color={theme.isDarkMode ? "#60A5FA" : "#2563EB"}
                style={{ marginRight: 6, marginTop: 1 }}
              />
              <Text
                style={[
                  styles.infoBannerText,
                  theme.isDarkMode && { color: "#93C5FD" },
                ]}
              >
                Las jugadas se precargarán en la próxima edición abierta del sorteo correspondiente.
              </Text>
            </View>

            {/* Input y botones */}
            <View style={styles.formContainer}>
              <View
                style={[
                  styles.inputContainer,
                  isFocused && { borderColor: accentColor },
                ]}
              >
                <TextInput
                  ref={mobileInputRef}
                  placeholder="CÓDIGO O REFERENCIA"
                  placeholderTextColor={
                    theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                  }
                  showSoftInputOnFocus={false}
                  inputMode="none"
                  value={codigo}
                  onChangeText={(t) => {
                    setCodigo(t);
                    updateValue("precargar_codigo", t);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoFocus={true}
                  editable={!loading}
                  onSubmitEditing={handleConfirm}
                  returnKeyType="done"
                  onFocus={() => {
                    setIsFocused(true);
                    openKeypad({
                      fieldId: "precargar_codigo",
                      value: codigo,
                      onChangeText: (v) => {
                        setCodigo(v);
                        updateValue("precargar_codigo", v);
                      },
                      mode: "alphanumeric",
                    });
                  }}
                  onBlur={() => setIsFocused(false)}
                  style={styles.mobileInput}
                />
                {!!codigo && (
                  <TouchableOpacity
                    onPress={() => {
                      setCodigo("");
                      updateValue("precargar_codigo", "");
                      mobileInputRef.current?.focus();
                    }}
                    style={styles.clearButton}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons
                      name="cancel"
                      size={18}
                      color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
                    />
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={[
                    styles.confirmActionButton,
                    { backgroundColor: theme.isDarkMode ? "#2B2B34" : "#0F172A" },
                    (!codigo.trim() || loading) && styles.disabledActionBtn,
                  ]}
                  disabled={!codigo.trim() || loading}
                  onPress={handleConfirm}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 6 }} />
                  ) : (
                    <MaterialIcons name="cloud-download" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  )}
                  <Text style={styles.confirmActionText}>
                    {loading ? "Cargando..." : "Cargar"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.handleBar} />
          </Animated.View>

          <KeypadModalDock fieldPrefix="precargar_" />
        </View>
      </Modal>

      {/* Modal Cámara Escáner para Móvil */}
      {Platform.OS !== "web" && (
        <Modal
          visible={cameraVisible}
          animationType="slide"
          onRequestClose={() => setCameraVisible(false)}
        >
          <View style={{ flex: 1, backgroundColor: "#000" }}>
            {permission === null ? (
              <View style={styles.cameraCenterMsg}>
                <ActivityIndicator size="large" color="#FFFFFF" />
                <Text style={styles.cameraCenterText}>Solicitando permiso de cámara...</Text>
              </View>
            ) : !permission.granted ? (
              <View style={styles.cameraCenterMsg}>
                <MaterialIcons name="videocam-off" size={48} color="#EF4444" />
                <Text style={styles.cameraCenterText}>No se concedió acceso a la cámara.</Text>
                <TouchableOpacity
                  onPress={() => setCameraVisible(false)}
                  style={styles.cameraCloseBtn}
                >
                  <Text style={styles.cameraCloseBtnText}>CERRAR</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <CameraView
                  style={StyleSheet.absoluteFillObject}
                  onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                  barCodeScannerSettings={{
                    barCodeTypes: [
                      "code128",
                      "ean13",
                      "ean8",
                      "qr",
                      "upc_a",
                      "upc_e",
                      "code39",
                    ],
                  }}
                />

                {/* Overlay Oscuro con ventana transparente para escanear */}
                <View style={styles.scanTargetBox} />
                <Text style={styles.scanInstruction}>
                  Alinee el código de barras del tiquete dentro del recuadro
                </Text>

                <TouchableOpacity
                  onPress={() => setCameraVisible(false)}
                  style={styles.cameraTopCloseBtn}
                >
                  <MaterialIcons name="close" size={24} color="#FFFFFF" />
                </TouchableOpacity>
              </>
            )}
          </View>
        </Modal>
      )}
    </>
  );
}

const baseStyles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    marginHorizontal: 20,
    overflow: "hidden",
  },
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    borderRadius: 8,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  webTitle: {
    fontWeight: "bold",
    color: "#0F172A",
    fontSize: 17,
    letterSpacing: 0.3,
  },
  webInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
    letterSpacing: 1,
    fontFamily: "monospace",
  },
  webClearBtn: {
    position: "absolute",
    right: 12,
    top: 13,
  },

  // Modal Móvil
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-start",
    alignItems: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalCardMobile: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingHorizontal: 16,
    paddingBottom: 16,
    elevation: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  mobileHeaderRight: {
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
    fontWeight: "bold",
    color: "#0F172A",
    fontSize: 17,
    letterSpacing: 0.3,
  },
  scannerButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 8,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginVertical: 4,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: "#1E40AF",
    fontWeight: "500",
  },
  formContainer: {
    marginTop: 10,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 46,
  },
  mobileInput: {
    flex: 1,
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    textAlign: "center",
    letterSpacing: 1,
    fontFamily: "monospace",
  },
  clearButton: {
    padding: 6,
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    marginTop: 14,
    gap: 10,
  },
  closeActionButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  closeActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.3,
  },
  confirmActionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  confirmActionText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },
  disabledActionBtn: {
    opacity: 0.45,
  },
  handleBar: {
    width: 36,
    height: 4,
    backgroundColor: "#CBD5E1",
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 14,
  },

  // Estilos de Escáner de Cámara
  cameraCenterMsg: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  cameraCenterText: {
    color: "#FFFFFF",
    fontSize: 16,
    marginTop: 12,
    textAlign: "center",
  },
  cameraCloseBtn: {
    marginTop: 20,
    backgroundColor: "#EF4444",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  cameraCloseBtnText: {
    color: "#FFFFFF",
    fontWeight: "bold",
  },
  scanTargetBox: {
    position: "absolute",
    top: "32%",
    left: "10%",
    width: "80%",
    height: "24%",
    borderWidth: 2,
    borderColor: "#10B981",
    borderRadius: 12,
    backgroundColor: "transparent",
  },
  scanInstruction: {
    position: "absolute",
    top: "58%",
    left: 20,
    right: 20,
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
    textShadowColor: "#000000",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  cameraTopCloseBtn: {
    position: "absolute",
    top: Platform.OS === "ios" ? 50 : 36,
    right: 20,
    backgroundColor: "rgba(0,0,0,0.65)",
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
});
