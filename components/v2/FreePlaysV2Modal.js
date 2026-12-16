import React, { useState, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  StatusBar,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useSnackbar } from "../../context/SnackbarContext";
import { useKeypad, KeypadModalDock } from "../../context/KeypadContext";
import { getKeypadHeight } from "./NumericKeypadV2";
import { useV2Catalog } from "../../context/V2CatalogContext";
import { formatDate } from "../../utils/datetimeUtils";

/**
 * Modal de selección y escaneo de créditos de Jugada Gratis (JG) — §10.3 API_RN.md.
 * Estilo clonado 1:1 de los diálogos V2:
 * - En Web: <Dialog> posicionado arriba a la derecha (right: 0, top: 74).
 * - En Móvil: Top-Sheet animado con backdrop y handleBar.
 * - Botones de acción estandarizados: "CERRAR" y "APLICAR" (40px, font 13px bold).
 */
export default function FreePlaysV2Modal({
  visible,
  onClose,
  selectedSorteo,
  selectedFreePlay,
  onSelectFreePlay,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#1B8755";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode
    ? theme.accentTint
    : `${primaryColor}18`;
  const { showSnackbar } = useSnackbar();
  const { apiCall, refreshFreePlays } = useV2Catalog();

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [loading, setLoading] = useState(false);
  const [availableList, setAvailableList] = useState([]);
  const [tempSelected, setTempSelected] = useState(selectedFreePlay || null);
  const [codeInput, setCodeInput] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-380)).current;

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
    if (!visible && isKeypadVisible && activeFieldId === "freeplay_code") {
      closeKeypad();
    }
  }, [visible, isKeypadVisible, activeFieldId, closeKeypad]);

  useEffect(() => {
    if (visible && isKeypadVisible && activeFieldId !== "freeplay_code") {
      openKeypad({
        fieldId: "freeplay_code",
        value: codeInput,
        onChangeText: (v) => {
          setCodeInput(v);
          updateValue("freeplay_code", v);
        },
        onEnter: (val) => handleLookupByCode(val),
        mode: "alphanumeric",
      });
    }
  }, [visible, isKeypadVisible]);

  const isNative = Platform.OS !== "web";
  const dialogTop = isNative ? 42 : 74;
  const keypadTotalH = getKeypadHeight(height, isWeb, true);
  const webBottomLimit =
    !isNative && dockRect
      ? dockRect.top - 10
      : height - keypadTotalH - (isNative ? 28 : 90);
  const webDialogMaxHeight = isKeypadVisible
    ? Math.max(240, webBottomLimit - dialogTop)
    : isNative
      ? height - 56
      : height * 0.85;
  const listScrollMaxHeight = isWeb
    ? isKeypadVisible
      ? Math.max(90, webDialogMaxHeight - 220)
      : Math.max(140, Math.min(height * 0.45, webDialogMaxHeight - 210))
    : isKeypadVisible
      ? Math.max(100, height - keypadTotalH - 290)
      : 240;

  const loadAvailable = async () => {
    if (!selectedSorteo?.id) return;
    setLoading(true);
    try {
      const list = await refreshFreePlays(selectedSorteo.id);
      setAvailableList(Array.isArray(list) ? list : []);
    } catch (_e) {
      setAvailableList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setCodeInput("");
      setScannerOpen(false);
      setTempSelected(selectedFreePlay || null);
      loadAvailable();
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
  }, [visible, isWeb, selectedSorteo?.id]);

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
        onClose();
        if (Platform.OS === "android") {
          StatusBar.setBackgroundColor(primaryColor, false);
          StatusBar.setBarStyle("light-content", false);
        }
      });
    } else {
      onClose();
    }
  };

  const handleLookupByCode = async (rawCode) => {
    const clean = String(rawCode || codeInput || "").trim();
    if (!clean) {
      showSnackbar("Ingrese o escanee el código del tiquete ganador de JG", 2);
      return;
    }

    setLoading(true);
    try {
      const res = await apiCall({
        path: `/free-plays/by-code/${encodeURIComponent(clean)}`,
        method: "GET",
      });
      const found = Array.isArray(res?.data?.freePlays)
        ? res.data.freePlays
        : [];
      const valid = found.find(
        (fp) =>
          fp.status === "AVAILABLE" &&
          (!selectedSorteo?.id || fp.sorteoId === selectedSorteo.id),
      );

      if (!valid) {
        showSnackbar(
          "No se encontró una Jugada Gratis disponible para este sorteo con ese código.",
          3,
        );
        return;
      }

      setTempSelected(valid);
      if (onSelectFreePlay) onSelectFreePlay(valid);
      showSnackbar(
        `Jugada Gratis aplicada (-₡${Number(valid.amount || 0).toLocaleString()})`,
        2,
      );
      handleClose();
    } catch (err) {
      showSnackbar(
        err?.message || "No se encontró el crédito de Jugada Gratis",
        3,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async () => {
    if (codeInput.trim()) {
      await handleLookupByCode(codeInput.trim());
      return;
    }
    if (tempSelected) {
      if (onSelectFreePlay) onSelectFreePlay(tempSelected);
      showSnackbar(
        `Jugada Gratis aplicada (-₡${Number(tempSelected.amount || 0).toLocaleString()})`,
        2,
      );
      handleClose();
      return;
    }
    if (onSelectFreePlay) onSelectFreePlay(null);
    handleClose();
  };

  const handleOpenCamera = async () => {
    if (Platform.OS === "web") {
      showSnackbar("En versión Web digite el código del tiquete en el buscador.", 2);
      return;
    }
    const perm = permission?.granted ? permission : await requestPermission();
    if (!perm?.granted) {
      showSnackbar("Se requiere permiso de cámara para escanear el código.", 3);
      return;
    }
    setScannerOpen(true);
  };

  // Contenido común para Web y Móvil
  const renderBodyContent = () => (
    <View style={styles.modalBody}>
      {/* Crédito activo actual */}
      {tempSelected && (
        <View
          style={[
            styles.activeCreditBanner,
            theme.isDarkMode && { borderColor: "rgba(34, 197, 94, 0.35)" },
          ]}
        >
          <View style={{ flex: 1 }}>
            <View style={styles.activeCreditTitleRow}>
              <MaterialIcons
                name="local-activity"
                size={15}
                color={theme.isDarkMode ? "#34D399" : "#065F46"}
              />
              <Text style={styles.activeCreditTitle}>
                Crédito JG #{tempSelected.id} Seleccionado
              </Text>
            </View>
            <Text style={styles.activeCreditSub}>
              Descuento: -₡{Number(tempSelected.amount || 0).toLocaleString()}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setTempSelected(null)}
            style={styles.removeCreditBtn}
          >
            <Text style={styles.removeCreditText}>Quitar</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Buscador por código de barras + Botón Teclado (Web) / Cámara (Móvil) */}
      <View style={styles.searchRow}>
        <View style={styles.searchInputWrapper}>
          <TextInput
            value={codeInput}
            showSoftInputOnFocus={false}
            inputMode="none"
            onChangeText={(t) => {
              setCodeInput(t);
              updateValue("freeplay_code", t);
            }}
            onFocus={() => {
              if (isNative || !isWeb || isKeypadVisible) {
                openKeypad({
                  fieldId: "freeplay_code",
                  value: codeInput,
                  onChangeText: (v) => {
                    setCodeInput(v);
                    updateValue("freeplay_code", v);
                  },
                  onEnter: (val) => handleLookupByCode(val),
                  mode: "alphanumeric",
                });
              }
            }}
            placeholder="Código tiquete (ej. 2222-223A-49)"
            placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
            style={styles.searchInputInner}
            onSubmitEditing={() => handleLookupByCode(codeInput)}
          />
          {isWeb && (
            <TouchableOpacity
              style={[
                styles.keypadToggleBtn,
                isKeypadVisible &&
                  activeFieldId === "freeplay_code" &&
                  styles.keypadToggleBtnActive,
              ]}
              onPress={() =>
                toggleKeypad({
                  fieldId: "freeplay_code",
                  value: codeInput,
                  onChangeText: (v) => {
                    setCodeInput(v);
                    updateValue("freeplay_code", v);
                  },
                  onEnter: (val) => handleLookupByCode(val),
                  mode: "alphanumeric",
                })
              }
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityLabel="Mostrar teclado alfanumérico"
            >
              <MaterialIcons
                name="keyboard"
                size={18}
                color={
                  isKeypadVisible && activeFieldId === "freeplay_code"
                    ? accentColor
                    : theme.isDarkMode
                      ? theme.colors.icon
                      : "#64748B"
                }
              />
            </TouchableOpacity>
          )}
        </View>
        {Platform.OS !== "web" && (
          <TouchableOpacity
            onPress={handleOpenCamera}
            style={styles.cameraBtn}
          >
            <MaterialIcons
              name="qr-code-scanner"
              size={20}
              color={theme.isDarkMode ? theme.colors.text : "#0F172A"}
            />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => handleLookupByCode(codeInput)}
          style={[styles.searchBtn, { backgroundColor: primaryColor }]}
        >
          <MaterialIcons name="search" size={18} color="#FFFFFF" />
          <Text style={styles.searchBtnText}>Buscar</Text>
        </TouchableOpacity>
      </View>

      {/* Cámara embebida cuando se activa escáner */}
      {scannerOpen && Platform.OS !== "web" && (
        <View style={styles.cameraBox}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{
              barcodeTypes: ["code128", "code39", "qr"],
            }}
            onBarcodeScanned={({ data }) => {
              if (data) {
                setScannerOpen(false);
                setCodeInput(String(data));
                updateValue("freeplay_code", String(data));
                handleLookupByCode(String(data));
              }
            }}
          />
          <TouchableOpacity
            onPress={() => setScannerOpen(false)}
            style={styles.closeCameraBtn}
          >
            <Text style={styles.closeCameraText}>Cerrar cámara</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Lista de créditos JG disponibles */}
      <Text style={styles.sectionTitle}>
        DISPONIBLES PARA ESTE SORTEO ({availableList.length})
      </Text>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={accentColor} />
        </View>
      ) : (
        <ScrollView
          style={{ maxHeight: listScrollMaxHeight }}
          showsVerticalScrollIndicator={isWeb}
          nestedScrollEnabled={true}
          keyboardShouldPersistTaps="handled"
        >
          {availableList.length === 0 ? (
            <View style={styles.centerBox}>
              <Text style={styles.emptyText}>
                No hay jugadas gratis disponibles para este sorteo.
              </Text>
            </View>
          ) : (
            availableList.map((fp) => {
              const isCurrent = tempSelected?.id === fp.id;
              return (
                <TouchableOpacity
                  key={fp.id}
                  activeOpacity={0.75}
                  onPress={() => {
                    setTempSelected((prev) => (prev?.id === fp.id ? null : fp));
                  }}
                  style={[
                    styles.fpRow,
                    isCurrent && {
                      borderColor: theme.isDarkMode
                        ? theme.colors.borderStrong
                        : primaryColor,
                      backgroundColor: theme.isDarkMode
                        ? theme.accentTint
                        : `${primaryColor}12`,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fpCode}>
                      Crédito #{fp.id} • Tiquete #{fp.sourceTicketId}
                    </Text>
                    <Text style={styles.fpMeta}>
                      Vence:{" "}
                      {fp.expiresAt
                        ? formatDate(new Date(fp.expiresAt), "dd/MM/yyyy")
                        : "N/A"}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View style={styles.fpAmountBadge}>
                      <Text style={styles.fpAmountText}>
                        ₡{Number(fp.amount || 0).toLocaleString()}
                      </Text>
                    </View>
                    {isCurrent && (
                      <MaterialIcons
                        name="check-circle"
                        size={20}
                        color={accentColor}
                        style={{ marginLeft: 6 }}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );

  // --- RENDER WEB (Arriba a la derecha) ---
  if (isWeb) {
    if (!visible) return null;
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
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              width: 420,
              maxHeight: webDialogMaxHeight,
              elevation: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content style={{ paddingBottom: 4 }}>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.giftBadge,
                    { backgroundColor: iconBgColor },
                  ]}
                >
                  <MaterialIcons
                    name="local-activity"
                    size={20}
                    color={accentColor}
                  />
                </View>
                <View>
                  <Text style={styles.webTitle}>JUGADAS GRATIS (JG)</Text>
                  <Text style={styles.subtitle}>
                    {selectedSorteo?.name || "Sorteo actual"}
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

            {renderBodyContent()}
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              mode="contained"
              buttonColor={theme.isDarkMode ? "#2B2B34" : "#0F172A"}
              textColor="#FFFFFF"
              style={{ borderRadius: 8, marginBottom: 4 }}
              onPress={handleApply}
            >
              APLICAR
            </Button>
          </Dialog.Actions>
        </Dialog>
        <KeypadModalDock fieldPrefix="freeplay_" />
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
                style={[styles.giftBadge, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons
                  name="local-activity"
                  size={20}
                  color={accentColor}
                />
              </View>
              <View>
                <Text style={styles.mobileTitle}>JUGADAS GRATIS (JG)</Text>
                <Text style={styles.subtitle}>
                  {selectedSorteo?.name || "Sorteo actual"}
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

          {renderBodyContent()}

          {/* Botones de acción móvil: APLICAR */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[
                styles.confirmActionButton,
                { backgroundColor: theme.isDarkMode ? "#2B2B34" : "#0F172A" },
              ]}
              onPress={handleApply}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name="check"
                size={18}
                color="#FFFFFF"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.confirmActionText}>Aplicar</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.handleBar} />
        </Animated.View>

        <KeypadModalDock fieldPrefix="freeplay_" />
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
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
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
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
  modalBody: {
    marginTop: 4,
  },

  // Móvil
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
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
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
    gap: 10,
  },
  mobileTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  subtitle: {
    fontSize: 12,
    color: "#64748B",
  },
  giftBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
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
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },
  activeCreditBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  activeCreditTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  activeCreditTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#065F46",
  },
  activeCreditSub: {
    fontSize: 11,
    color: "#047857",
    marginTop: 1,
  },
  removeCreditBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: "#FEE2E2",
  },
  removeCreditText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#DC2626",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  searchInputWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    minHeight: 40,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: "#FFFFFF",
  },
  searchInputInner: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: "#0F172A",
    paddingVertical: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  keypadToggleBtn: {
    padding: 4,
    marginLeft: 4,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  keypadToggleBtnActive: {
    backgroundColor: "#E2E8F0",
  },
  searchInput: {
    flex: 1,
    height: 40,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  cameraBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  searchBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  searchBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  cameraBox: {
    height: 190,
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: 10,
    backgroundColor: "#000000",
  },
  closeCameraBtn: {
    position: "absolute",
    bottom: 8,
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  closeCameraText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  centerBox: {
    paddingVertical: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
  },
  fpRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    marginBottom: 6,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  fpCode: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  fpMeta: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  fpAmountBadge: {
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FCD34D",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  fpAmountText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#B45309",
  },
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
