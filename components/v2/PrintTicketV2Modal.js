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
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { WebView } from "react-native-webview";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";

/**
 * PrintTicketV2Modal: Modal para previsualización e impresión de tiquetes V2.
 * - En Web: <Dialog> posicionado arriba a la derecha (right: 0, top: 74).
 * - En Móvil: Top-Sheet animado.
 * - Botones: CERRAR (estilo Tiquetes Vendidos), COMPARTIR (verde con icono), IMPRIMIR (negro con icono).
 * - Estandarización de bordes: 8px en todos los botones y tarjetas.
 */
export default function PrintTicketV2Modal({
  visible,
  onClose,
  html,
  ticketRef,
  iframeRef,
  iframeHeight = 100,
  webviewHeight = 100,
  setWebviewHeight,
  onShare,
  onPrint,
  loadingShare = false,
  title = "TICKET DE VENTA",
  paperSize = null,
  children,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Animaciones para Top Sheet móvil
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

  const dialogTop = Platform.OS === "web" ? 74 : 42;
  const dialogMaxH = Platform.OS === "web" ? height * 0.85 : height - 56;
  const contentMaxH = Math.max(200, Math.min(height * 0.58, dialogMaxH - 145));

  const renderTicketContent = () => (
    <View
      style={{
        maxHeight: isWeb ? contentMaxH : height * 0.58,
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <ScrollView
        style={{
          width: "100%",
          backgroundColor: theme.isDarkMode ? theme.colors.surfaceSubtle : "white",
          borderRadius: theme.isDarkMode ? 8 : 0,
        }}
        contentContainerStyle={{ alignItems: "center", paddingVertical: 8 }}
      >
        <View
          ref={ticketRef}
          collapsable={false}
          style={{
            width: 225,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "#ccc",
            overflow: "hidden",
          }}
        >
          {Platform.OS === "web" ? (
            <iframe
              ref={iframeRef}
              srcDoc={`
                <!DOCTYPE html>
                <html>
                  <head>
                    <meta name="viewport" content="initial-scale=1.0">
                    <style>
                      html { margin: 0; padding: 0; overflow: hidden; box-sizing: border-box; width: 100%; height: auto; }
                      body { width: 59mm; margin-left: 0px; padding: 0px; box-sizing: border-box; }
                    </style>
                    <script>
                      function sendHeight() {
                        const height = document.documentElement.scrollHeight;
                        window.parent.postMessage({ type: "htmlHeight", height }, "*");
                      }
                      window.addEventListener("load", () => {
                        sendHeight();
                        setTimeout(sendHeight, 100);
                        setTimeout(sendHeight, 300);
                      });
                      window.addEventListener("DOMContentLoaded", () => {
                        const body = document.body;
                        if (body) {
                          const observer = new ResizeObserver(sendHeight);
                          observer.observe(body);
                        }
                      });
                    </script>
                  </head>
                  <body>
                    <div class="wrapper">${html}</div>
                  </body>
                </html>
              `}
              style={{
                width: "100%",
                height: iframeHeight,
                border: "none",
                display: "block",
              }}
              sandbox="allow-scripts allow-same-origin allow-modals"
            />
          ) : (
            <WebView
              originWhitelist={["*"]}
              source={{ html }}
              scalesPageToFit={false}
              onMessage={(event) => {
                const h = parseInt(event.nativeEvent.data, 10);
                if (setWebviewHeight) setWebviewHeight(h);
              }}
              injectedJavaScript={`
                const meta = document.createElement('meta');
                meta.setAttribute('name', 'viewport');
                meta.setAttribute('content', 'width=245, initial-scale=1, maximum-scale=1, user-scalable=no');
                document.head.appendChild(meta);
                document.body.style.margin = '0';
                document.body.style.overflow = 'auto';
                document.documentElement.style.overflow = 'auto';
                setTimeout(() => {
                  const height = document.body.scrollHeight;
                  window.ReactNativeWebView.postMessage(height.toString());
                }, 300);
                true;
              `}
              style={{ width: 225, height: webviewHeight }}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );

  // --- RENDER PANTALLAS GRANDES / ESCRITORIO ---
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
              width: 420,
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
          <Dialog.Content>
            <View style={styles.webHeaderRow}>
              <View style={[styles.headerLeft, { flex: 1, marginRight: 8 }]}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: iconBgColor },
                  ]}
                >
                  <MaterialIcons name="receipt" size={20} color={accentColor} />
                </View>
                <Text style={styles.webTitle}>{title}</Text>
                {paperSize ? (
                  <View
                    style={[
                      styles.paperBadge,
                      theme.isDarkMode && {
                        backgroundColor: theme.colors.surfaceSubtle,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.paperBadgeText,
                        theme.isDarkMode && { color: theme.colors.textSecondary },
                      ]}
                    >
                      {paperSize} mm
                    </Text>
                  </View>
                ) : null}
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

            <View style={{ maxHeight: contentMaxH, overflow: "hidden" }}>
              {children
                ? children
                : visible && html
                  ? renderTicketContent()
                  : null}
            </View>
          </Dialog.Content>

          {(onShare || onPrint) && (
            <Dialog.Actions>
              {onShare && (
                <Button
                  mode="contained"
                  buttonColor="#16A34A"
                  textColor="#FFFFFF"
                  icon="share"
                  style={{ borderRadius: 8, marginBottom: 10 }}
                  onPress={onShare}
                  loading={loadingShare}
                  disabled={loadingShare}
                >
                  COMPARTIR
                </Button>
              )}
              {onPrint && (
                <Button
                  mode="contained"
                  buttonColor={theme.isDarkMode ? "#2B2B34" : "#0F172A"}
                  textColor="#FFFFFF"
                  icon="printer"
                  style={{ borderRadius: 8, marginBottom: 10, marginLeft: onShare ? 8 : 0 }}
                  onPress={onPrint}
                >
                  IMPRIMIR
                </Button>
              )}
            </Dialog.Actions>
          )}
        </Dialog>
      </Modal>
    );
  }

  // --- RENDER PANTALLAS PEQUEÑAS / MÓVIL (Top Sheet Animado) ---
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

        {/* Tarjeta Top Sheet */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Encabezado */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons name="receipt" size={19} color={accentColor} />
              </View>
              <Text style={styles.mobileTitle}>{title}</Text>
              {paperSize ? (
                <View
                  style={[
                    styles.paperBadge,
                    theme.isDarkMode && {
                      backgroundColor: theme.colors.surfaceSubtle,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.paperBadgeText,
                      theme.isDarkMode && { color: theme.colors.textSecondary },
                    ]}
                  >
                    {paperSize} mm
                  </Text>
                </View>
              ) : null}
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

          {/* Separador */}
          <View style={styles.divider} />

          {/* Ticket */}
          {children ? children : html ? renderTicketContent() : null}

          {/* Botones de acción móvil */}
          {(onShare || onPrint) && (
            <View style={styles.mobileActionsRow}>
              {onShare && (
                <TouchableOpacity
                  style={[
                    styles.actionBtnSolid,
                    { backgroundColor: "#16A34A" },
                    loadingShare && { opacity: 0.7 },
                  ]}
                  onPress={onShare}
                  activeOpacity={0.8}
                  disabled={loadingShare}
                >
                  {loadingShare ? (
                    <ActivityIndicator
                      size="small"
                      color="#FFFFFF"
                      style={{ marginRight: 6 }}
                    />
                  ) : (
                    <MaterialIcons name="share" size={16} color="#FFFFFF" />
                  )}
                  <Text style={[styles.actionBtnSolidText, { color: "#FFFFFF" }]}>
                    {loadingShare ? "GENERANDO..." : "COMPARTIR"}
                  </Text>
                </TouchableOpacity>
              )}

              {onPrint && (
                <TouchableOpacity
                  style={[
                    styles.actionBtnSolid,
                    {
                      backgroundColor: theme.isDarkMode ? "#2B2B34" : "#0F172A",
                    },
                  ]}
                  onPress={onPrint}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="print" size={16} color="#FFFFFF" />
                  <Text style={[styles.actionBtnSolidText, { color: "#FFFFFF" }]}>
                    IMPRIMIR
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Barra de arrastre al pie */}
          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  // --- Estilos Web ---
  dialogWebBase: {
    backgroundColor: "white",
    borderRadius: 8,
    marginHorizontal: 20,
    overflow: "hidden",
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  paperBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  paperBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    borderRadius: 8,
  },

  // --- Estilos Móvil / Top Sheet ---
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
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 10,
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
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 10,
  },
  mobileActionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  actionBtnOutline: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtnOutlineText: {
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "800",
  },
  actionBtnSolid: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  actionBtnSolidText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
