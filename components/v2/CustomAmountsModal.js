import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Dialog } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useSnackbar } from "../../context/SnackbarContext";
import {
  useKeypad,
  KeypadModalDock,
  DEFAULT_QUICK_AMOUNT_SLOTS,
} from "../../context/KeypadContext";
import { getKeypadHeight } from "./NumericKeypadV2";

const SLOT_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

export default function CustomAmountsModal({ visible, onClose }) {
  const { theme, desktopDrawerOffset = 0 } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { showSnackbar } = useSnackbar();
  const {
    quickAmountSlots,
    setQuickAmountSlots,
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    dockRect,
  } = useKeypad();

  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode
    ? theme.accentTint
    : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const isNative = Platform.OS !== "web";

  const [showModal, setShowModal] = useState(visible);
  const showModalRef = useRef(showModal);
  showModalRef.current = showModal;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-360)).current;

  const [draftSlots, setDraftSlots] = useState(() =>
    DEFAULT_QUICK_AMOUNT_SLOTS.map((v) => String(v)),
  );
  const draftSlotsRef = useRef(draftSlots);
  const [invalidIndices, setInvalidIndices] = useState({});
  const inputRefs = useRef([]);

  const isCustomAmtKeypadActive = Boolean(
    isKeypadVisible && activeFieldId && activeFieldId.startsWith("custom_amt_"),
  );

  // Sincronizar valores guardados al abrir el modal
  useEffect(() => {
    if (visible) {
      const source =
        Array.isArray(quickAmountSlots) && quickAmountSlots.length === 10
          ? quickAmountSlots
          : DEFAULT_QUICK_AMOUNT_SLOTS;
      const mapped = source.map((v) => String(v));
      draftSlotsRef.current = mapped;
      setDraftSlots(mapped);
      setInvalidIndices({});
    }
  }, [visible, quickAmountSlots]);

  // Cerrar el teclado virtual si pertenecía a este modal al ocultarse
  useEffect(() => {
    if (!visible && isCustomAmtKeypadActive) {
      closeKeypad();
    }
  }, [visible, isCustomAmtKeypadActive, closeKeypad]);

  // Animación del sheet superior en móvil (igual a SorteoSelectorV2Modal)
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

        slideAnim.setValue(-360);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showModalRef.current && !isWeb) {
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
  }, [visible, isWeb, backdropAnim, slideAnim]);

  const dismissModalInputsAndKeypad = useCallback(() => {
    inputRefs.current.forEach((r) => r?.blur?.());
    if (isCustomAmtKeypadActive) {
      closeKeypad();
    }
  }, [isCustomAmtKeypadActive, closeKeypad]);

  const handleClose = useCallback(() => {
    dismissModalInputsAndKeypad();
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
        onClose?.();
      });
    } else {
      onClose?.();
    }
  }, [dismissModalInputsAndKeypad, isWeb, slideAnim, backdropAnim, onClose]);

  const handleSlotChange = useCallback(
    (idx, rawText) => {
      const clean = String(rawText ?? "").replace(/[^0-9]/g, "").slice(0, 6);
      const nextRef = [...draftSlotsRef.current];
      nextRef[idx] = clean;
      draftSlotsRef.current = nextRef;
      setDraftSlots((prev) => {
        const next = [...prev];
        next[idx] = clean;
        return next;
      });
      setInvalidIndices((prev) => {
        if (!prev[idx]) return prev;
        const next = { ...prev };
        delete next[idx];
        return next;
      });
      updateValue(`custom_amt_${idx}`, clean);
    },
    [updateValue],
  );

  const buildSlotKeypadConfig = useCallback(
    (idx) => ({
      fieldId: `custom_amt_${idx}`,
      value: draftSlotsRef.current[idx] ?? "",
      onChangeText: (v) => handleSlotChange(idx, v),
      onEnter: () => {
        if (idx < 9) {
          inputRefs.current[idx + 1]?.focus?.();
        } else {
          dismissModalInputsAndKeypad();
        }
      },
      mode: "numeric",
      allowModeToggle: false,
      allowAmountsMode: false,
    }),
    [handleSlotChange, dismissModalInputsAndKeypad],
  );

  const handleRestoreDefaults = () => {
    dismissModalInputsAndKeypad();
    const defaults = DEFAULT_QUICK_AMOUNT_SLOTS.map((v) => String(v));
    draftSlotsRef.current = defaults;
    setDraftSlots(defaults);
    setInvalidIndices({});
  };

  const handleSave = async () => {
    const nextInvalid = {};
    const parsed = draftSlots.map((raw, idx) => {
      const num = parseInt(String(raw || "").trim(), 10);
      if (!Number.isFinite(num) || num <= 0) {
        nextInvalid[idx] = true;
      }
      return num;
    });

    if (Object.keys(nextInvalid).length > 0) {
      setInvalidIndices(nextInvalid);
      showSnackbar(
        "Todos los botones de monto deben tener un valor entero mayor a 0.",
        3,
      );
      return;
    }

    dismissModalInputsAndKeypad();
    await setQuickAmountSlots(parsed);
    showSnackbar("Montos rápidos guardados en el dispositivo.", 1);
    handleClose();
  };

  const dialogTop = Platform.OS === "web" ? 74 : 42;
  const keypadTotalH = getKeypadHeight(height, isWeb, true);
  const webBottomLimit =
    !isNative && dockRect
      ? dockRect.top - 10
      : height - keypadTotalH - (isNative ? 28 : 90);
  const webDialogMaxHeight = isCustomAmtKeypadActive
    ? Math.max(260, webBottomLimit - dialogTop)
    : isNative
      ? height - 56
      : height * 0.85;
  const bodyScrollMaxHeight = isWeb
    ? isCustomAmtKeypadActive
      ? Math.max(120, webDialogMaxHeight - 155)
      : Math.max(220, height * 0.56)
    : isCustomAmtKeypadActive
      ? Math.max(140, height - keypadTotalH - 210)
      : Math.max(240, height * 0.62);

  const renderSlotCell = (idx) => {
    const val = draftSlots[idx] ?? "";
    const fieldId = `custom_amt_${idx}`;
    const isFocusedField = isKeypadVisible && activeFieldId === fieldId;
    const isInvalid = Boolean(invalidIndices[idx]);

    return (
      <View
        key={fieldId}
        style={[
          styles.slotCard,
          isFocusedField && {
            borderColor: accentColor,
            borderWidth: 1.5,
          },
          isInvalid && styles.slotCardError,
        ]}
      >
        <View style={styles.slotHeaderRow}>
          <Text style={styles.slotBadge}>Tecla {SLOT_LABELS[idx]}</Text>
          {Boolean(val) && (
            <TouchableOpacity
              onPress={() => {
                handleSlotChange(idx, "");
                inputRefs.current[idx]?.focus?.();
              }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              activeOpacity={0.7}
              accessibilityLabel={`Limpiar monto tecla ${SLOT_LABELS[idx]}`}
            >
              <MaterialIcons
                name="cancel"
                size={15}
                color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
              />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.slotInputRow}>
          <Text style={styles.currencyPrefix}>+₡</Text>
          <TextInput
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            value={val}
            showSoftInputOnFocus={false}
            inputMode="none"
            keyboardType="number-pad"
            maxLength={6}
            placeholder={String(DEFAULT_QUICK_AMOUNT_SLOTS[idx])}
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            onChangeText={(t) => handleSlotChange(idx, t)}
            onPressIn={() => {
              if (!isWeb || isNative) {
                openKeypad(buildSlotKeypadConfig(idx));
              }
            }}
            onFocus={() => {
              if (isNative || !isWeb || isKeypadVisible) {
                openKeypad(buildSlotKeypadConfig(idx));
              }
            }}
            style={styles.slotTextInput}
          />
          {isWeb && (
            <TouchableOpacity
              onPress={() => toggleKeypad(buildSlotKeypadConfig(idx))}
              style={[
                styles.slotKeypadBtn,
                isFocusedField && styles.slotKeypadBtnActive,
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityLabel="Mostrar teclado numérico"
            >
              <MaterialIcons
                name="keyboard"
                size={15}
                color={
                  isFocusedField
                    ? accentColor
                    : theme.isDarkMode
                      ? theme.colors.textSecondary
                      : "#64748B"
                }
              />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderBodyContent = () => (
    <>
      <ScrollView
        style={{ maxHeight: bodyScrollMaxHeight }}
        contentContainerStyle={{ paddingBottom: 6 }}
        nestedScrollEnabled={true}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={true}
      >
        <Text style={styles.subtitle}>
          Personaliza los 10 botones de montos rápidos en el orden del teclado.
          Se guardan localmente en este dispositivo.
        </Text>

        {/* Filas 1-3 igual al teclado (1-3, 4-6, 7-9) */}
        <View style={styles.gridRow}>
          {[0, 1, 2].map(renderSlotCell)}
        </View>
        <View style={styles.gridRow}>
          {[3, 4, 5].map(renderSlotCell)}
        </View>
        <View style={styles.gridRow}>
          {[6, 7, 8].map(renderSlotCell)}
        </View>

        {/* Fila 4 centrada igual a la tecla 0 */}
        <View style={styles.gridRow}>
          <View style={styles.gridSpacer} />
          {renderSlotCell(9)}
          <View style={styles.gridSpacer} />
        </View>
      </ScrollView>

      <View style={styles.footerRow}>
        <TouchableOpacity
          style={styles.restoreBtn}
          onPress={handleRestoreDefaults}
          activeOpacity={0.75}
        >
          <MaterialIcons
            name="restart-alt"
            size={16}
            color={theme.isDarkMode ? theme.colors.textSecondary : "#475569"}
          />
          <Text style={styles.restoreBtnText}>Por defecto</Text>
        </TouchableOpacity>

        <View style={styles.footerRightActions}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={handleClose}
            activeOpacity={0.75}
          >
            <Text style={styles.cancelBtnText}>Cancelar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.saveBtn,
              {
                backgroundColor: theme.isDarkMode
                  ? theme.colors.surfaceElevated
                  : primaryColor,
                borderWidth: theme.isDarkMode ? 1 : 0,
                borderColor: theme.isDarkMode
                  ? theme.colors.borderStrong
                  : primaryColor,
              },
            ]}
            onPress={handleSave}
            activeOpacity={0.8}
          >
            <MaterialIcons name="check" size={16} color="#FFFFFF" />
            <Text style={styles.saveBtnText}>Guardar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );

  if (isWeb) {
    if (!visible) return null;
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
              left: desktopDrawerOffset,
              top: dialogTop,
              width: Math.min(
                420,
                Math.max(300, width - desktopDrawerOffset - 40),
              ),
              maxHeight: webDialogMaxHeight,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              elevation: 10,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content style={{ paddingBottom: 12 }}>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
                >
                  <Text style={[styles.headerColonIcon, { color: accentColor }]}>
                    ₡
                  </Text>
                </View>
                <Text style={styles.webTitle}>MONTOS RÁPIDOS</Text>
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

            {renderBodyContent()}
          </Dialog.Content>
        </Dialog>
      </Modal>
    );
  }

  if (!showModal) return null;

  return (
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
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <Text style={[styles.headerColonIcon, { color: accentColor }]}>
                  ₡
                </Text>
              </View>
              <Text style={styles.mobileTitle} numberOfLines={1}>
                MONTOS RÁPIDOS
              </Text>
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

          <View style={styles.handleBar} />
        </Animated.View>

        <KeypadModalDock fieldPrefix="custom_amt_" />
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
    marginBottom: 10,
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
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
    paddingHorizontal: 18,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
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
    backgroundColor: "#CBD5E1",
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
  headerColonIcon: {
    fontSize: 18,
    fontWeight: "900",
  },
  mobileTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },
  subtitle: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 17,
    marginBottom: 10,
  },
  gridRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  gridSpacer: {
    flex: 1,
  },
  slotCard: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 7,
    paddingVertical: 6,
  },
  slotCardError: {
    borderColor: "#EF4444",
    borderWidth: 1.5,
  },
  slotHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  slotBadge: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
  },
  slotInputRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 32,
  },
  currencyPrefix: {
    fontSize: 13,
    fontWeight: "800",
    color: "#475569",
    marginRight: 2,
  },
  slotTextInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
    paddingVertical: 0,
    paddingHorizontal: 2,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      boxSizing: "border-box",
      width: 0,
    }),
  },
  slotKeypadBtn: {
    padding: 3,
    borderRadius: 5,
    marginLeft: 2,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  slotKeypadBtnActive: {
    backgroundColor: "#E2E8F0",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8,
  },
  restoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  restoreBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  footerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  saveBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
