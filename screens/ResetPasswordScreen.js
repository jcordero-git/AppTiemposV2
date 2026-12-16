import React, { useState, useEffect, useRef } from "react";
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
import { useSnackbar } from "../context/SnackbarContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";

const ASIDE_POINTS = [
  {
    label: "Token",
    value: "Solicite el código a su administrador",
  },
  {
    label: "Seguridad",
    value: "Elija una nueva contraseña segura",
  },
  {
    label: "Acceso",
    value: "Vuelva a ingresar de inmediato",
  },
];

export default function ResetPasswordScreen({ navigation, route }) {
  const { showSnackbar } = useSnackbar();
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const isDesktop = width >= 900;
  const apkVersion =
    Constants.manifest?.version || Constants.expoConfig?.version || "";

  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const passwordInputRef = useRef(null);
  const confirmPasswordInputRef = useRef(null);

  useEffect(() => {
    if (route?.params?.token) {
      setToken(route.params.token);
    }
  }, [route]);

  const passwordsMismatch =
    confirmPassword !== "" && password !== confirmPassword;

  const isFormValid =
    token.trim() !== "" &&
    password.trim() !== "" &&
    password === confirmPassword;

  const isInputDisabled = loading || success;

  const handleResetPassword = async () => {
    if (!isFormValid || isInputDisabled) return;

    setLoading(true);
    try {
      const response = await fetch(
        `https://auth.tiempos.website/token/changePassword/${token.trim()}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ password }),
        },
      );

      if (response.status === 400) {
        showSnackbar("Token invalido, consulte al administrador.", 3);
        return;
      }

      if (response.ok) {
        if (Platform.OS === "web") {
          showSnackbar("Contraseña cambiada correctamente.", 1, 5000);
          window.setTimeout(() => {
            window.location.href = "https://app.tiempos.website/";
          }, 5000);
        } else {
          showSnackbar(
            "Contraseña cambiada correctamente. Cierre y abra la app.",
            1,
            8000,
          );
        }

        setSuccess(true);
      } else {
        let errorData = null;
        try {
          errorData = await response.json();
        } catch (_e) {
          errorData = null;
        }
        showSnackbar(
          errorData?.message || "No se pudo cambiar la contraseña.",
          3,
        );
      }
    } catch (_error) {
      showSnackbar("Hubo un problema con la conexión al servidor.", 3);
    } finally {
      setLoading(false);
    }
  };

  const handleBackToLogin = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate("Login");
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

  const getInputContainerStyle = (fieldName, hasError = false) => {
    const isFocused = focusedField === fieldName;
    const errorColor = theme.isDarkMode ? "#F87171" : "#EF4444";
    const activeBorderColor = hasError
      ? errorColor
      : theme.isDarkMode
        ? theme.accentText
        : theme.primary;
    return [
      styles.inputWrapper,
      theme.isDarkMode && { backgroundColor: theme.colors.inputBg },
      hasError && { borderColor: errorColor },
      isFocused && {
        borderColor: activeBorderColor,
        ...(Platform.OS === "web"
          ? {
              boxShadow: hasError
                ? "0 0 0 3px rgba(239, 68, 68, 0.22)"
                : theme.isDarkMode
                  ? "0 0 0 3px rgba(228, 228, 231, 0.16)"
                  : `0 0 0 3px ${activeBorderColor}26`,
            }
          : {}),
      },
      isInputDisabled && styles.inputDisabled,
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
              <Text style={styles.heading}>Restablecer contraseña</Text>
              <Text style={styles.subtitle}>
                Ingrese el <Text style={styles.subtitleStrong}>token</Text>{" "}
                recibido y defina su nueva contraseña.
              </Text>

              {/* Campo Token */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Token</Text>
                <View style={getInputContainerStyle("token")}>
                  <TextInput
                    style={styles.textInput}
                    value={token}
                    onChangeText={setToken}
                    onFocus={() => setFocusedField("token")}
                    onBlur={() =>
                      setFocusedField((prev) =>
                        prev === "token" ? null : prev,
                      )
                    }
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    editable={!isInputDisabled}
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    accessibilityLabel="Token"
                  />
                </View>
              </View>

              {/* Campo Nueva contraseña */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Nueva contraseña</Text>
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
                    textContentType="newPassword"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    editable={!isInputDisabled}
                    onSubmitEditing={() =>
                      confirmPasswordInputRef.current?.focus()
                    }
                    accessibilityLabel="Nueva contraseña"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    disabled={isInputDisabled}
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

              {/* Campo Confirmar contraseña */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Confirmar contraseña</Text>
                <View
                  style={getInputContainerStyle(
                    "confirmPassword",
                    passwordsMismatch,
                  )}
                >
                  <TextInput
                    ref={confirmPasswordInputRef}
                    style={styles.textInput}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    onFocus={() => setFocusedField("confirmPassword")}
                    onBlur={() =>
                      setFocusedField((prev) =>
                        prev === "confirmPassword" ? null : prev,
                      )
                    }
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="newPassword"
                    returnKeyType="done"
                    editable={!isInputDisabled}
                    onSubmitEditing={handleResetPassword}
                    accessibilityLabel="Confirmar contraseña"
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                    disabled={isInputDisabled}
                    style={styles.visibilityBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showConfirmPassword
                        ? "Ocultar confirmación de contraseña"
                        : "Mostrar confirmación de contraseña"
                    }
                  >
                    <MaterialIcons
                      name={
                        showConfirmPassword ? "visibility-off" : "visibility"
                      }
                      size={20}
                      color={
                        passwordsMismatch
                          ? theme.isDarkMode
                            ? "#F87171"
                            : "#EF4444"
                          : focusedField === "confirmPassword"
                            ? theme.accentText
                            : theme.isDarkMode
                              ? theme.colors.icon
                              : "#64748B"
                      }
                    />
                  </TouchableOpacity>
                </View>

                {passwordsMismatch && (
                  <View style={styles.errorRow}>
                    <MaterialIcons
                      name="error-outline"
                      size={15}
                      color={theme.isDarkMode ? "#F87171" : "#DC2626"}
                    />
                    <Text style={styles.errorText}>
                      Las contraseñas no coinciden
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Botón principal y enlace de regreso */}
            <View
              style={[
                styles.actionsBlock,
                isDesktop
                  ? styles.actionsBlockDesktop
                  : styles.actionsBlockMobile,
              ]}
            >
              <TouchableOpacity
                onPress={handleResetPassword}
                disabled={!isFormValid || isInputDisabled}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Cambiar contraseña"
                style={[
                  styles.submitButton,
                  !isDesktop && styles.submitButtonMobile,
                  { backgroundColor: theme.primary },
                  theme.isDarkMode && {
                    borderWidth: 1,
                    borderColor: theme.colors.borderStrong,
                  },
                  (!isFormValid || isInputDisabled) &&
                    styles.submitButtonDisabled,
                ]}
              >
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.submitButtonText}>Guardando...</Text>
                  </>
                ) : (
                  <Text style={styles.submitButtonText}>
                    {success ? "Contraseña actualizada" : "Cambiar contraseña"}
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleBackToLogin}
                disabled={loading}
                activeOpacity={0.7}
                style={styles.backLinkBtn}
                accessibilityRole="button"
                accessibilityLabel="Volver a iniciar sesión"
              >
                <Text
                  style={[styles.backLinkText, { color: theme.accentText }]}
                >
                  Volver a iniciar sesión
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
              Recupere el acceso a su cuenta de forma segura.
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
    marginTop: 32,
    justifyContent: "space-between",
  },
  formFieldsBlock: {
    width: "100%",
  },
  heading: {
    fontSize: 26,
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
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 6,
  },
  errorText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#DC2626",
  },
  actionsBlock: {
    width: "100%",
  },
  actionsBlockDesktop: {
    marginTop: 10,
  },
  actionsBlockMobile: {
    marginTop: 24,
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
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  backLinkBtn: {
    marginTop: 14,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  backLinkText: {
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
