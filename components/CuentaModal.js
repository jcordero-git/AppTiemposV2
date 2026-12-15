import React, { useState, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  ScrollView,
  StatusBar,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Dialog, Button } from "react-native-paper";
import { useAuth } from "../context/AuthContext";
import { useTheme, THEMES } from "../context/ThemeContext";

const THEME_ORDER = [
  "azul",
  "teal",
  "morado",
  "vino",
  "rosa",
  "naranja",
  "azulclaro",
  "menta",
  "negro",
];

export default function CuentaModal({
  visible,
  onClose,
  onLogout,
  apkVersion,
}) {
  const { userData, ticketProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(320)).current;

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      // 1. Panel bloqueador (backdrop) se activa y desvanece suavemente
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== "web",
      }).start();

      if (!isWeb) {
        // 2. Transición del modal deslizándose hacia arriba (solo móvil)
        slideAnim.setValue(320);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      } else {
        slideAnim.setValue(0);
      }
    } else if (showModal) {
      if (!isWeb) {
        // Al cerrar: modal se desliza hacia abajo y luego desaparece el backdrop
        Animated.parallel([
          Animated.timing(slideAnim, {
            toValue: 340,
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
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 150,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start(() => {
          setShowModal(false);
        });
      }
    }
  }, [visible, isWeb]);

  const handleClose = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 340,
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
          StatusBar.setBackgroundColor(theme.primary, false);
          StatusBar.setBarStyle("light-content", false);
          setTimeout(() => {
            StatusBar.setBackgroundColor(theme.primary, false);
            StatusBar.setBarStyle("light-content", false);
          }, 80);
          setTimeout(() => {
            StatusBar.setBackgroundColor(theme.primary, false);
            StatusBar.setBarStyle("light-content", false);
          }, 250);
        }
      });
    } else {
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 150,
        easing: Easing.in(Easing.ease),
        useNativeDriver: Platform.OS !== "web",
      }).start(() => {
        setShowModal(false);
        onClose();
      });
    }
  };

  const displayName = (
    userData?.name ||
    ticketProfile?.sellerName ||
    userData?.username ||
    "USUARIO"
  ).toUpperCase();

  const versionText = apkVersion ? `V${apkVersion}` : "";
  const subtitle = versionText
    ? `${displayName} · ${versionText}`
    : displayName;

  const sortedThemes = Object.values(THEMES).sort((a, b) => {
    const indexA = THEME_ORDER.indexOf(a.key);
    const indexB = THEME_ORDER.indexOf(b.key);
    return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB);
  });

  // --- RENDER PANTALLAS GRANDES / WEB / TABLET (Top Right, igual a FreePlaysV2Modal) ---
  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH = Platform.OS === "web" ? height * 0.85 : height - 56;
    const scrollMaxH = Math.max(180, Math.min(height * 0.65, dialogMaxH - 140));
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
            {/* Encabezado: Título y botón de cerrar */}
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor: `${theme.primary}18`,
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                    },
                  ]}
                >
                  <MaterialIcons
                    name="person"
                    size={20}
                    color={theme.primary}
                  />
                </View>
                <View>
                  <Text style={styles.title}>Cuenta</Text>
                  <Text style={styles.subtitle}>{subtitle}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeButton}
                activeOpacity={0.7}
              >
                <MaterialIcons name="close" size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Contenido scrolleable */}
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
              style={{ maxHeight: scrollMaxH }}
            >
              {/* Separador */}
              <View style={styles.divider} />

              {/* Sección de Tema */}
              <View style={styles.themeSection}>
                <View style={styles.themeHeaderRow}>
                  <Text style={styles.themeLabel}>Tema</Text>
                  <Text style={styles.themeSelectedName}>{theme.name}</Text>
                </View>

                {/* Cuadrícula de círculos de tema */}
                <View style={styles.themeGrid}>
                  {sortedThemes.map((t) => {
                    const isSelected = theme.key === t.key;
                    const ringColor =
                      t.key === "negro" ? "#121212" : t.primary;
                    return (
                      <TouchableOpacity
                        key={t.key}
                        onPress={() => {
                          setTheme(t.key);
                          if (Platform.OS === "android") {
                            StatusBar.setBackgroundColor(t.primary, false);
                            StatusBar.setBarStyle("light-content", false);
                          }
                        }}
                        activeOpacity={0.8}
                        style={[
                          styles.themeCircleOuter,
                          { backgroundColor: t.secondary },
                          isSelected
                            ? { borderColor: ringColor, borderWidth: 3 }
                            : {
                                borderColor: "rgba(0, 0, 0, 0.08)",
                                borderWidth: 1,
                              },
                        ]}
                      >
                        {/* Círculo interior: Color primario */}
                        <View
                          style={[
                            styles.themeCircleInner,
                            { backgroundColor: t.primary },
                            t.key === "negro" && styles.themeCircleInnerNegro,
                          ]}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.themeCaption}>
                  Se guarda en tu usuario y aplica en todos tus dispositivos.
                </Text>
              </View>

              {/* Separador */}
              <View style={styles.divider} />

              {/* Botón Salir */}
              <TouchableOpacity
                style={styles.logoutButton}
                onPress={() => {
                  onClose();
                  onLogout();
                }}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name="logout"
                  size={20}
                  color="#ef4444"
                  style={styles.logoutIcon}
                />
                <Text style={styles.logoutText}>Salir</Text>
              </TouchableOpacity>
            </ScrollView>
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              textColor="#EF4444"
              style={{ borderRadius: 8, marginBottom: 4 }}
              labelStyle={{ fontWeight: "700", fontSize: 13 }}
              onPress={onClose}
            >
              CERRAR
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Modal>
    );
  }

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
          styles.overlayContainer,
          isWeb ? styles.overlayWeb : styles.overlayMobile,
        ]}
      >
        {/* Panel bloqueador estático: solo se desvanece para bloquear la pantalla */}
        <Animated.View
          style={[
            styles.backdrop,
            { opacity: backdropAnim },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta del modal que realiza la transición deslizante hacia arriba */}
        <Animated.View
          style={[
            styles.modalCard,
            isWeb ? styles.modalCardWeb : styles.modalCardMobile,
            {
              transform: isWeb ? [] : [{ translateY: slideAnim }],
              opacity: isWeb ? backdropAnim : 1,
            },
          ]}
        >
          {/* Indicador de arrastre en móvil */}
          {!isWeb && <View style={styles.handleBar} />}

          {/* Encabezado: Título y botón de cerrar */}
          <View style={styles.headerRow}>
            <Text style={styles.title}>Cuenta</Text>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons name="close" size={18} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Subtítulo: Nombre y versión */}
          <Text style={styles.subtitle}>{subtitle}</Text>

          {/* Contenido scrolleable para pantallas pequeñas */}
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            style={{ maxHeight: height * 0.7 }}
          >
            {/* Separador */}
            <View style={styles.divider} />

            {/* Sección de Tema */}
            <View style={styles.themeSection}>
              <View style={styles.themeHeaderRow}>
                <Text style={styles.themeLabel}>Tema</Text>
                <Text style={styles.themeSelectedName}>{theme.name}</Text>
              </View>

              {/* Cuadrícula de círculos de tema */}
              <View style={styles.themeGrid}>
                {sortedThemes.map((t) => {
                  const isSelected = theme.key === t.key;
                  const ringColor = t.key === "negro" ? "#121212" : t.primary;
                  return (
                    <TouchableOpacity
                      key={t.key}
                      onPress={() => {
                        setTheme(t.key);
                        if (Platform.OS === "android") {
                          StatusBar.setBackgroundColor(t.primary, false);
                          StatusBar.setBarStyle("light-content", false);
                        }
                      }}
                      activeOpacity={0.8}
                      style={[
                        styles.themeCircleOuter,
                        { backgroundColor: t.secondary },
                        isSelected
                          ? { borderColor: ringColor, borderWidth: 3 }
                          : {
                            borderColor: "rgba(0, 0, 0, 0.08)",
                            borderWidth: 1,
                          },
                      ]}
                    >
                      {/* Círculo interior: Color primario */}
                      <View
                        style={[
                          styles.themeCircleInner,
                          { backgroundColor: t.primary },
                          t.key === "negro" && styles.themeCircleInnerNegro,
                        ]}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.themeCaption}>
                Se guarda en tu usuario y aplica en todos tus dispositivos.
              </Text>
            </View>

            {/* Separador */}
            <View style={styles.divider} />

            {/* Botón Salir */}
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={() => {
                handleClose();
                onLogout();
              }}
              activeOpacity={0.7}
            >
              <MaterialIcons
                name="logout"
                size={20}
                color="#ef4444"
                style={styles.logoutIcon}
              />
              <Text style={styles.logoutText}>Salir</Text>
            </TouchableOpacity>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  overlayContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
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
  overlayMobile: {
    justifyContent: "flex-end",
    alignItems: "center",
  },
  overlayWeb: {
    justifyContent: "flex-start",
    alignItems: "flex-end",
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
  modalCard: {
    backgroundColor: "#ffffff",
    zIndex: 2,
  },
  modalCardMobile: {
    width: "100%",
    maxWidth: 480,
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
  },
  modalCardWeb: {
    position: "absolute",
    right: 0,
    top: 74,
    width: 400,
    maxWidth: "92%",
    maxHeight: "90%",
    borderRadius: 8,
    marginHorizontal: 20,
    padding: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  scrollContent: {
    paddingBottom: 4,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#0f172a",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748b",
    letterSpacing: 0.6,
    marginTop: 6,
    marginBottom: 6,
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 12,
  },
  themeSection: {},
  themeHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  themeLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },
  themeSelectedName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#64748b",
  },
  themeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 8,
  },
  themeCircleOuter: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  themeCircleInner: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  themeCircleInnerNegro: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
  },
  themeCaption: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 6,
    lineHeight: 16,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    height: 40,
  },
  logoutIcon: {
    marginRight: 10,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#ef4444",
  },
});
