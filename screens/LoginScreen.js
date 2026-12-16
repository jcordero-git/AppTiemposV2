import React, { useState, useRef } from "react";
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useAuth } from "../context/AuthContext";
import { useSnackbar } from "../context/SnackbarContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";

const ASIDE_POINTS = [
  {
    label: "Ventas",
    value: "Tiempos, Monazos y Lotto",
  },
  {
    label: "Premios",
    value: "Consulta y pago rápido",
  },
  {
    label: "Historial",
    value: "Resumen y tickets al instante",
  },
];

export default function LoginScreen({ navigation }) {
  const { login, saveTicketProfile } = useAuth();
  const { showSnackbar } = useSnackbar();
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const isDesktop = width >= 900;
  const apkVersion =
    Constants.manifest?.version || Constants.expoConfig?.version || "";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [loading, setLoading] = useState(false);

  const passwordInputRef = useRef(null);

  const getStoredUUID = async () => {
    return "uuid";
  };

  const loginUser = async ({
    username: user,
    password: pwd,
    imei,
    apkVersion: version,
  }) => {
    try {
      const response = await fetch("https://auth.tiempos.website/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          username: user,
          password: pwd,
          imei,
          apkVersion: version,
        }),
      });

      const data = await response.json();
      if (data.success === false) {
        console.warn("Usuario no encontrado.", data.message);
        return null;
      }

      if (response.ok && data && Object.keys(data).length > 0) {
        return data;
      } else {
        console.warn("Credenciales incorrectas o sin respuesta");
        return null;
      }
    } catch (error) {
      console.error("Error al hacer login:", error);
      return null;
    }
  };

  const handleLogin = async () => {
    if (loading) return;

    if (!username.trim() || !password) {
      showSnackbar("Ingrese su usuario y contraseña", 3);
      return;
    }

    setLoading(true);

    const imei = await getStoredUUID();

    const result = await loginUser({
      username,
      password,
      imei,
      apkVersion,
    });

    if (result) {
      const userId = result.id || result.userId;
      try {
        const settingBackendURL = result.settings?.find?.(
          (s) => s.backend_url !== undefined,
        );
        const backend_url = settingBackendURL
          ? settingBackendURL.backend_url
          : "";
        if (backend_url && userId) {
          const profileResponse = await fetch(
            `${backend_url}/api/ticketProfile/${userId}`,
          );
          if (profileResponse.ok) {
            const profileData = await profileResponse.json();

            if (Object.keys(profileData).length === 0) {
              const defaultProfile = {
                userId,
                ticketTitle: "",
                sellerName: result.name || "",
                phoneNumber: result.phone || "",
                ticketFooter: "",
                printerSize: "58",
                lastPrinterMacAddress: "",
                printBarCode: true,
              };
              await saveTicketProfile(defaultProfile);
            } else {
              console.warn("Ticket Profile encontrado:", profileData);
              await saveTicketProfile(profileData);
            }
          } else {
            const defaultProfile = {
              userId,
              ticketTitle: "",
              sellerName: result.name || "",
              phoneNumber: result.phone || "",
              ticketFooter: "",
              printerSize: "58",
              lastPrinterMacAddress: "",
              printBarCode: true,
            };
            console.warn("No se encontró ticketProfile, se usará default");
            await saveTicketProfile(defaultProfile);
          }
        }
      } catch (err) {
        console.error("Error al obtener ticketProfile:", err);
      }

      setLoading(false);
      await login(result, username, password);
    } else {
      setLoading(false);
      showSnackbar("Usuario o contraseña incorrectos", 3);
    }
  };

  const asideBackground = theme.isDarkSecondary
    ? theme.secondary
    : theme.primary;
  const asideDividerColor = theme.isDarkSecondary
    ? "rgba(255, 255, 255, 0.14)"
    : "rgba(255, 255, 255, 0.24)";
  const asideMutedColor = theme.isDarkSecondary
    ? "rgba(255, 255, 255, 0.64)"
    : "rgba(255, 255, 255, 0.78)";

  const getInputContainerStyle = (fieldName) => {
    const isFocused = focusedField === fieldName;
    const focusColor = theme.isDarkMode ? theme.accentText : theme.primary;
    return [
      styles.inputWrapper,
      theme.isDarkMode && { backgroundColor: theme.colors.inputBg },
      isFocused && {
        borderColor: focusColor,
        ...(Platform.OS === "web"
          ? {
              boxShadow: theme.isDarkMode
                ? "0 0 0 3px rgba(228, 228, 231, 0.16)"
                : `0 0 0 3px ${theme.primary}26`,
            }
          : {}),
      },
      loading && styles.inputDisabled,
    ];
  };

  const footerText = apkVersion
    ? `Tiempos · Manejo de sorteos · v${apkVersion}`
    : "Tiempos · Manejo de sorteos";

  return (
    <View style={[styles.root, isDesktop && styles.rootDesktop]}>
      {/* Panel izquierdo / vista principal móvil */}
      <KeyboardAvoidingView
        style={styles.leftPane}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.leftPaneScroll,
            isDesktop
              ? styles.leftPaneScrollDesktop
              : {
                  paddingTop: Math.max(insets.top + 20, 44),
                  paddingBottom: Math.max(insets.bottom + 18, 22),
                  paddingHorizontal: 22,
                },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Marca superior izquierda */}
          <View style={styles.brandBar}>
            <Image
              source={require("./../assets/ic_launcherv2_foreground.png")}
              resizeMode="contain"
              style={styles.brandLogo}
            />
            <Text style={styles.brandTitle}>Tiempos</Text>
          </View>

          {/* Bloque de formulario */}
          <View
            style={[
              styles.formWrapper,
              isDesktop ? styles.formWrapperDesktop : styles.formWrapperMobile,
            ]}
          >
            <View style={styles.formFieldsBlock}>
              <Text style={styles.heading}>Ingresar</Text>
              <Text style={styles.subtitle}>
                Use su usuario de{" "}
                <Text style={styles.subtitleStrong}>Tiempos</Text>.
              </Text>

              {/* Campo Usuario */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Usuario</Text>
                <View style={getInputContainerStyle("username")}>
                  <TextInput
                    style={styles.textInput}
                    value={username}
                    onChangeText={setUsername}
                    onFocus={() => setFocusedField("username")}
                    onBlur={() =>
                      setFocusedField((prev) =>
                        prev === "username" ? null : prev,
                      )
                    }
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    textContentType="username"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    editable={!loading}
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    accessibilityLabel="Usuario"
                  />
                </View>
              </View>

              {/* Campo Contraseña */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Contraseña</Text>
                <View style={getInputContainerStyle("password")}>
                  <TextInput
                    ref={passwordInputRef}
                    style={styles.textInput}
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() =>
                      setFocusedField((prev) =>
                        prev === "password" ? null : prev,
                      )
                    }
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    textContentType="password"
                    returnKeyType="done"
                    editable={!loading}
                    onSubmitEditing={handleLogin}
                    accessibilityLabel="Contraseña"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    disabled={loading}
                    style={styles.visibilityBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                  >
                    <MaterialIcons
                      name={showPassword ? "visibility-off" : "visibility"}
                      size={20}
                      color={
                        focusedField === "password"
                          ? theme.accentText
                          : theme.isDarkMode
                            ? theme.colors.icon
                            : "#64748B"
                      }
                    />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Botón principal y acción secundaria */}
            <View
              style={[
                styles.actionsBlock,
                isDesktop
                  ? styles.actionsBlockDesktop
                  : styles.actionsBlockMobile,
              ]}
            >
              <TouchableOpacity
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Ingresar"
                style={[
                  styles.submitButton,
                  !isDesktop && styles.submitButtonMobile,
                  { backgroundColor: theme.primary },
                  theme.isDarkMode && {
                    borderWidth: 1,
                    borderColor: theme.colors.borderStrong,
                  },
                  loading && styles.submitButtonLoading,
                ]}
              >
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.submitButtonText}>Ingresando...</Text>
                  </>
                ) : (
                  <Text style={styles.submitButtonText}>Ingresar</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.navigate("ResetPassword")}
                disabled={loading}
                activeOpacity={0.7}
                style={styles.resetLinkBtn}
                accessibilityRole="button"
                accessibilityLabel="Restablecer contraseña"
              >
                <Text
                  style={[styles.resetLinkText, { color: theme.accentText }]}
                >
                  Restablecer contraseña
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Pie de página */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{footerText}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Panel derecho editorial (solo pantallas amplias >= 900px) */}
      {isDesktop && (
        <View
          style={[
            styles.asidePane,
            { backgroundColor: asideBackground },
            theme.isDarkMode && {
              borderLeftWidth: 1,
              borderLeftColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.asideContent}>
            <View
              style={[
                styles.asideAccentBar,
                {
                  backgroundColor: theme.isDarkMode
                    ? "rgba(255, 255, 255, 0.28)"
                    : theme.isDarkSecondary
                      ? theme.primary
                      : "rgba(255, 255, 255, 0.35)",
                },
              ]}
            />
            <Text style={styles.asideHeadline}>
              Ventas, premios y sorteos del día en un solo lugar.
            </Text>

            <View
              style={[
                styles.asidePointsRow,
                { borderTopColor: asideDividerColor },
              ]}
            >
              {ASIDE_POINTS.map((point) => (
                <View key={point.label} style={styles.asidePointCol}>
                  <Text
                    style={[styles.asidePointLabel, { color: asideMutedColor }]}
                  >
                    {point.label}
                  </Text>
                  <Text style={styles.asidePointValue}>{point.value}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    flexDirection: "column",
  },
  rootDesktop: {
    flexDirection: "row",
  },
  leftPane: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  leftPaneScroll: {
    flexGrow: 1,
    justifyContent: "space-between",
  },
  leftPaneScrollDesktop: {
    paddingVertical: 40,
    paddingHorizontal: 64,
  },
  brandBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandLogo: {
    width: 38,
    height: 38,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: 0.2,
  },
  formWrapper: {
    width: "100%",
    maxWidth: 380,
    alignSelf: "center",
  },
  formWrapperDesktop: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 24,
  },
  formWrapperMobile: {
    flex: 1,
    marginTop: 40,
    justifyContent: "space-between",
  },
  formFieldsBlock: {
    width: "100%",
  },
  heading: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: "500",
    color: "#64748B",
    marginBottom: 22,
  },
  subtitleStrong: {
    fontWeight: "700",
    color: "#334155",
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44,
    minHeight: 44,
  },
  inputDisabled: {
    opacity: 0.6,
    backgroundColor: "#F8FAFC",
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
    paddingVertical: 0,
    backgroundColor: "transparent",
    minWidth: 0,
    ...(Platform.OS === "web" ? { outlineStyle: "none" } : {}),
  },
  visibilityBtn: {
    padding: 4,
    marginLeft: 6,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  actionsBlock: {
    width: "100%",
  },
  actionsBlockDesktop: {
    marginTop: 10,
  },
  actionsBlockMobile: {
    marginTop: 28,
  },
  submitButton: {
    width: "100%",
    height: 44,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  submitButtonMobile: {
    height: 48,
  },
  submitButtonLoading: {
    opacity: 0.85,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  resetLinkBtn: {
    marginTop: 14,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  resetLinkText: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  footer: {
    paddingTop: 24,
    alignItems: "center",
  },
  footerText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748B",
    textAlign: "center",
  },
  asidePane: {
    flex: 1,
    justifyContent: "flex-end",
    padding: 56,
  },
  asideContent: {
    width: "100%",
    maxWidth: 520,
    gap: 24,
  },
  asideAccentBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  asideHeadline: {
    fontSize: 30,
    fontWeight: "700",
    lineHeight: 38,
    letterSpacing: -0.5,
    color: "#FFFFFF",
  },
  asidePointsRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingTop: 20,
    gap: 18,
  },
  asidePointCol: {
    flex: 1,
  },
  asidePointLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  asidePointValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#FFFFFF",
    lineHeight: 18,
  },
});
