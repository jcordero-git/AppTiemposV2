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
import { useTheme, useThemedStyles } from "../context/ThemeContext";

let ReactDOM = null;
if (Platform.OS === "web") {
  try {
    ReactDOM = require("react-dom");
  } catch (e) {
    ReactDOM = null;
  }
}

export default function ConfirmModal({
  visible,
  onClose,
  title = "CONFIRMACIÓN",
  message = "¿Desea continuar?",
  confirmText = "ACEPTAR",
  cancelText = "CANCELAR",
  onConfirm,
  confirmColor = "#DC2626",
  icon = "warning",
  position = "bottom", // "top" | "bottom"
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const isTop = position === "top";

  const initialSlide = isTop ? -340 : 340;
  const exitSlide = isTop ? -360 : 360;

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(initialSlide)).current;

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

        slideAnim.setValue(initialSlide);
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
          toValue: exitSlide,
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
          toValue: exitSlide,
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

  const handleConfirm = () => {
    if (onConfirm) onConfirm();
    handleClose();
  };

  // --- RENDER WEB ---
  if (isWeb) {
    if (!visible) return null;

    const webContent = (
      <View style={styles.webOverlay}>
        <Pressable style={styles.webBackdrop} onPress={onClose} />
        <View style={styles.webCard}>
          <View style={[styles.webHeaderRow, { justifyContent: "space-between" }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: `${confirmColor}18`,
                  },
                ]}
              >
                <MaterialIcons name={icon} size={20} color={confirmColor} />
              </View>
              <Text style={styles.webTitle}>{title}</Text>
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

          <Text style={styles.messageText}>{message}</Text>

          <View style={styles.webActionsRow}>
            {String(cancelText || "").trim().toUpperCase() !== "CERRAR" && (
              <TouchableOpacity
                style={styles.cancelBtnWeb}
                onPress={onClose}
                activeOpacity={0.7}
              >
                <Text style={styles.cancelBtnWebText}>{cancelText}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.confirmBtnWeb, { backgroundColor: confirmColor }]}
              onPress={handleConfirm}
              activeOpacity={0.8}
            >
              <Text style={styles.confirmBtnWebText}>{confirmText}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );

    if (ReactDOM && typeof document !== "undefined" && document.body) {
      return ReactDOM.createPortal(webContent, document.body);
    }
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        {webContent}
      </Modal>
    );
  }

  // --- RENDER MÓVIL ---
  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      statusBarTranslucent={true}
      animationType="none"
      onRequestClose={handleClose}
    >
      <View
        style={[
          styles.overlayMobileContainer,
          isTop ? { justifyContent: "flex-start" } : { justifyContent: "flex-end" },
        ]}
      >
        {/* Backdrop animado */}
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta móvil */}
        <Animated.View
          style={[
            isTop ? styles.modalCardMobileTop : styles.modalCardMobileBottom,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {!isTop && <View style={styles.handleBarBottom} />}

          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: `${confirmColor}18` },
                ]}
              >
                <MaterialIcons name={icon} size={19} color={confirmColor} />
              </View>
              <Text style={styles.mobileTitle}>{title}</Text>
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

          <Text style={styles.messageTextMobile}>{message}</Text>

          <View style={styles.mobileActionsRow}>
            {String(cancelText || "").trim().toUpperCase() !== "CERRAR" && (
              <TouchableOpacity
                style={styles.cancelBtnMobile}
                onPress={handleClose}
              >
                <Text style={styles.cancelBtnMobileText}>{cancelText}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.confirmBtnMobile, { backgroundColor: confirmColor }]}
              onPress={handleConfirm}
            >
              <Text style={styles.confirmBtnMobileText}>{confirmText}</Text>
            </TouchableOpacity>
          </View>

          {isTop && <View style={styles.handleBarTop} />}
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  webOverlay: {
    ...StyleSheet.absoluteFillObject,
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
    }),
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    zIndex: 99999999,
  },
  webBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  webCard: {
    marginTop: 74,
    marginRight: 16,
    width: 400,
    maxWidth: "92%",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 24,
    zIndex: 1,
  },
  webActionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
  },
  cancelBtnWeb: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  cancelBtnWebText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "700",
  },
  confirmBtnWeb: {
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  confirmBtnWebText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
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
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  messageText: {
    fontSize: 15,
    color: "#334155",
    lineHeight: 22,
  },
  actionBtnWeb: {
    backgroundColor: "white",
    marginBottom: 8,
    borderRadius: 8,
  },

  // --- Móvil ---
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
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
  modalCardMobileBottom: {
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
  modalCardMobileTop: {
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
        ? 48
        : Platform.OS === "android"
        ? (StatusBar.currentHeight || 24) + 22
        : 22,
    paddingBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBarBottom: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginBottom: 12,
  },
  handleBarTop: {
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
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 10,
  },
  messageTextMobile: {
    fontSize: 15,
    color: "#334155",
    lineHeight: 22,
    paddingVertical: 8,
  },
  mobileActionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  cancelBtnMobile: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBtnMobileText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "700",
  },
  confirmBtnMobile: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  confirmBtnMobileText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
