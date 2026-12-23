/* global setTimeout, clearTimeout */
import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  TextInput,
  Switch,
  Modal,
  useWindowDimensions,
  Platform,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Animated,
  Easing,
  Keyboard,
  Alert,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useIsFocused } from "@react-navigation/native";
import { useSnackbar } from "../context/SnackbarContext";

import { useAuth } from "../context/AuthContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useKeypad } from "../context/KeypadContext";
import { useScreenCapture } from "../context/ScreenCaptureContext";
import { getKeypadHeight } from "../components/v2/NumericKeypadV2";
import { useTour } from "../context/TourContext";
import ShowcaseSpotlight from "../components/showcase/ShowcaseSpotlight";
import CuentaModal from "../components/CuentaModal";
import PrinterSizeSelectorModal from "../components/PrinterSizeSelectorModal";
import PrinterSelectorModal from "../components/PrinterSelectorModal";
import CustomAmountsModal from "../components/v2/CustomAmountsModal";
import { buildTicketViewModelV2 } from "../utils/v2/ticketViewModelV2";
import {
  getPaperColumns,
  renderEscPosPreviewHTML,
} from "../utils/v2/escPosTicketV2";
import Constants from "expo-constants";
import { WebView } from "react-native-webview";
import useCheckAppVersion from "../utils/versionChecker";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";

let crashlytics;
if (Platform.OS !== "web") {
  crashlytics = require("@react-native-firebase/crashlytics").default;
}

const PRESERVE_DARK_STYLE_KEYS = ["ticketPaperBox"];

export default function ConfiguracionScreen({ navigation }) {
  const { showSnackbar } = useSnackbar();
  const { isTourActive, setTourActive, isStepPending, markStepCompleted } =
    useTour();
  const [cuentaModalVisible, setCuentaModalVisible] = useState(false);
  const [previewModalVisible, setPreviewModalVisible] = useState(false);

  const cuentaButtonRef = useRef(null);
  const [cuentaSpotlightVisible, setCuentaSpotlightVisible] = useState(false);

  const stepKey = "config_account_button";
  const isConfigStepPending = isStepPending(stepKey);

  useEffect(() => {
    let timer;
    if (isConfigStepPending) {
      timer = setTimeout(() => {
        setCuentaSpotlightVisible(true);
      }, 400);
    } else {
      setCuentaSpotlightVisible(false);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isConfigStepPending]);

  const handleFinishConfigShowcase = () => {
    setCuentaSpotlightVisible(false);
    markStepCompleted(stepKey);
  };

  const handleOpenCuentaFromConfigShowcase = () => {
    handleFinishConfigShowcase();
    setCuentaModalVisible(true);
  };

  const handleToggleTour = async (val) => {
    await setTourActive(val);
    if (val) {
      showSnackbar(
        "Tour activado. Se mostrará en las pantallas activas y accesos de cuenta.",
        1,
      );
    } else {
      showSnackbar("Tour desactivado.", 2);
    }
  };

  const [modalPrinterVisible, setModalPrinterVisible] = useState(false);
  const [modalPrintPaperSizeVisible, setModalPrintPaperSizeVisible] =
    useState(false);
  const [customAmountsModalVisible, setCustomAmountsModalVisible] =
    useState(false);
  const [loading, setLoading] = useState(false);

  const [html, setHtml] = useState(null);
  const [iframeHeight, setIframeHeight] = useState(100);
  const [webviewHeight, setWebviewHeight] = useState(100);
  const iframeRef = useRef(null);

  const { checkVersion } = useCheckAppVersion(false);

  const apkVersion =
    Constants.manifest?.version || Constants.expoConfig?.version;

  const {
    userData,
    ticketProfile,
    setTicketProfile,
    saveTicketProfile,
    logout,
  } = useAuth();
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles, PRESERVE_DARK_STYLE_KEYS);

  const ticketProfileRef = useRef(ticketProfile);
  useEffect(() => {
    ticketProfileRef.current = ticketProfile;
  }, [ticketProfile]);

  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";

  const getInitials = (name) => {
    if (!name) return "U";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  };

  const displayName =
    userData?.name || ticketProfile?.sellerName || userData?.username || "U";
  const userInitials = getInitials(displayName);

  const handleLogout = () => {
    setCuentaModalVisible(false);
    mFechaSeleccionada.resetFecha();
    logout();
  };

  const [innerPrinter, setInnerPrinter] = useState(false);

  useEffect(() => {
    if (ticketProfile?.lastPrinterMacAddress === "00:11:22:33:44:55") {
      setInnerPrinter(true);
    }
  }, [ticketProfile?.lastPrinterMacAddress]);

  const printerValue = innerPrinter
    ? "00:11:22:33:44:55"
    : ticketProfile?.lastPrinterMacAddress || "";

  useEffect(() => {
    if (Platform.OS !== "web" && crashlytics) {
      crashlytics().setAttributes({
        screen: "configuracion_v2",
      });
      crashlytics().log("📌 Entrando a pantalla configuracion v2");
    }
  }, [userData, backend_url]);

  const dismissKeypadRef = useRef(null);

  const handleSave = async () => {
    dismissKeypadRef.current?.();
    const currentProfile = ticketProfileRef.current;
    setLoading(true);
    if (currentProfile) {
      try {
        const url = `${backend_url}/api/ticketProfile/${currentProfile?.userId}`;
        const response = await fetch(url, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(currentProfile),
        });

        if (!response.ok) {
          showSnackbar("Error al guardar la configuración.", 3);
          throw new Error(`Error en el envío: ${response.status}`);
        }
        await response.json();
        showSnackbar("La configuración fue guardada correctamente.", 1);
        await saveTicketProfile(currentProfile);
        setLoading(false);
      } catch (error) {
        console.error("Error al guardar la configuración.", error);
        showSnackbar("Error al guardar la configuración.", 3);
        setLoading(false);
      }
    } else {
      setLoading(false);
    }
  };

  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: "CONFIGURACIÓN",
      headerStyle: {
        backgroundColor: theme.primary,
        ...(theme.isDarkMode && {
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.headerBorder,
        }),
      },
      headerTintColor: "#fff",
      headerRight: () => (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <TouchableOpacity
            onPress={handleSave}
            style={{ marginRight: 20 }}
            activeOpacity={0.7}
          >
            <MaterialIcons name="save" size={24} color="#fff" />
          </TouchableOpacity>
          {Platform.OS === "android" && (
            <TouchableOpacity
              onPress={checkVersion}
              style={{ marginRight: 20 }}
              activeOpacity={0.7}
            >
              <MaterialIcons name="system-update" size={24} color="#fff" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            ref={cuentaButtonRef}
            collapsable={false}
            onPress={() => {
              dismissKeypadRef.current?.();
              setCuentaModalVisible(true);
            }}
            style={styles.avatarButton}
            activeOpacity={0.8}
          >
            <Text style={styles.avatarText}>{userInitials}</Text>
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation, userInitials, theme, ticketProfile]);

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const isFocused = useIsFocused();

  const {
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    setDockRect,
    defaultAmountKeypadMode,
    setDefaultAmountKeypadMode,
  } = useKeypad();

  const isConfigKeypadActive = Boolean(
    isKeypadVisible && activeFieldId && activeFieldId.startsWith("config_"),
  );

  const mobileScrollViewRef = useRef(null);
  const numericDefaultBtnRef = useRef(null);
  const amountsDefaultBtnRef = useRef(null);
  const keypadPrefStepKey = "config_keypad_default_mode";
  const customAmountsStepKey = "config_keypad_custom_amounts_modal";
  const isKeypadPrefStepPending = isStepPending(keypadPrefStepKey);
  const isCustomAmountsStepPending = isStepPending(customAmountsStepKey);
  const [keypadPrefStep, setKeypadPrefStep] = useState(0); // 0 = oculto, 1 = Numérico, 2 = Montos
  const [customAmountsShowcaseVisible, setCustomAmountsShowcaseVisible] =
    useState(false);

  useEffect(() => {
    const blockedByOtherModalOrTour =
      !isFocused ||
      !isKeypadPrefStepPending ||
      isConfigStepPending ||
      cuentaSpotlightVisible ||
      customAmountsModalVisible ||
      cuentaModalVisible ||
      previewModalVisible ||
      modalPrintPaperSizeVisible ||
      modalPrinterVisible;

    if (blockedByOtherModalOrTour) {
      setKeypadPrefStep(0);
      return undefined;
    }

    let scrollTimer;
    let showTimer;
    if (!isWeb && mobileScrollViewRef.current?.scrollToEnd) {
      scrollTimer = setTimeout(() => {
        mobileScrollViewRef.current?.scrollToEnd({ animated: true });
      }, 150);
    }
    showTimer = setTimeout(() => {
      setKeypadPrefStep(1);
    }, !isWeb ? 550 : 400);

    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      if (showTimer) clearTimeout(showTimer);
    };
  }, [
    isFocused,
    isWeb,
    isKeypadPrefStepPending,
    isConfigStepPending,
    cuentaSpotlightVisible,
    customAmountsModalVisible,
    cuentaModalVisible,
    previewModalVisible,
    modalPrintPaperSizeVisible,
    modalPrinterVisible,
  ]);

  useEffect(() => {
    const blockedByOtherModalOrTour =
      !isFocused ||
      !isCustomAmountsStepPending ||
      isKeypadPrefStepPending ||
      isConfigStepPending ||
      cuentaSpotlightVisible ||
      customAmountsModalVisible ||
      cuentaModalVisible ||
      previewModalVisible ||
      modalPrintPaperSizeVisible ||
      modalPrinterVisible;

    if (blockedByOtherModalOrTour) {
      setCustomAmountsShowcaseVisible(false);
      return undefined;
    }

    let scrollTimer;
    let showTimer;
    if (!isWeb && mobileScrollViewRef.current?.scrollToEnd) {
      scrollTimer = setTimeout(() => {
        mobileScrollViewRef.current?.scrollToEnd({ animated: true });
      }, 150);
    }
    showTimer = setTimeout(() => {
      setCustomAmountsShowcaseVisible(true);
    }, !isWeb ? 550 : 400);

    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      if (showTimer) clearTimeout(showTimer);
    };
  }, [
    isFocused,
    isWeb,
    isCustomAmountsStepPending,
    isKeypadPrefStepPending,
    isConfigStepPending,
    cuentaSpotlightVisible,
    customAmountsModalVisible,
    cuentaModalVisible,
    previewModalVisible,
    modalPrintPaperSizeVisible,
    modalPrinterVisible,
  ]);

  const {
    isSupported: isBubbleCaptureSupported,
    status: bubbleStatus,
    refreshStatus: refreshBubbleStatus,
    enableBubble,
    disableBubble,
    updatePreferences: updateBubblePreferences,
    requestOverlay: requestBubbleOverlay,
    requestNotifications: requestBubbleNotifications,
  } = useScreenCapture();

  const bubbleSectionRef = useRef(null);
  const bubbleStepKey = "config_screen_capture_bubble";
  const isBubbleStepPending = isStepPending(bubbleStepKey);
  const [bubbleShowcaseVisible, setBubbleShowcaseVisible] = useState(false);

  useEffect(() => {
    if (isFocused && isBubbleCaptureSupported) {
      refreshBubbleStatus();
    }
  }, [isFocused, isBubbleCaptureSupported, refreshBubbleStatus]);

  useEffect(() => {
    const blockedByOtherModalOrTour =
      Platform.OS !== "android" ||
      !isBubbleCaptureSupported ||
      !isFocused ||
      !isBubbleStepPending ||
      isKeypadPrefStepPending ||
      isCustomAmountsStepPending ||
      isConfigStepPending ||
      cuentaSpotlightVisible ||
      keypadPrefStep !== 0 ||
      customAmountsShowcaseVisible ||
      customAmountsModalVisible ||
      cuentaModalVisible ||
      previewModalVisible ||
      modalPrintPaperSizeVisible ||
      modalPrinterVisible;

    if (blockedByOtherModalOrTour) {
      setBubbleShowcaseVisible(false);
      return undefined;
    }

    let scrollTimer;
    let showTimer;
    if (!isWeb && mobileScrollViewRef.current?.scrollToEnd) {
      scrollTimer = setTimeout(() => {
        mobileScrollViewRef.current?.scrollToEnd({ animated: true });
      }, 150);
    }
    showTimer = setTimeout(() => {
      setBubbleShowcaseVisible(true);
    }, !isWeb ? 550 : 400);

    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      if (showTimer) clearTimeout(showTimer);
    };
  }, [
    isBubbleCaptureSupported,
    isFocused,
    isWeb,
    isBubbleStepPending,
    isKeypadPrefStepPending,
    isCustomAmountsStepPending,
    isConfigStepPending,
    cuentaSpotlightVisible,
    keypadPrefStep,
    customAmountsShowcaseVisible,
    customAmountsModalVisible,
    cuentaModalVisible,
    previewModalVisible,
    modalPrintPaperSizeVisible,
    modalPrinterVisible,
  ]);

  const handleFinishBubbleShowcase = useCallback(() => {
    setBubbleShowcaseVisible(false);
    markStepCompleted(bubbleStepKey);
  }, [markStepCompleted]);

  const handleToggleFloatingBubble = useCallback(
    async (nextVal) => {
      if (!isBubbleCaptureSupported) return;
      if (!nextVal) {
        await disableBubble();
        showSnackbar("Burbuja flotante desactivada.", 2);
        return;
      }
      const latest = await refreshBubbleStatus();
      if (!latest.overlayGranted) {
        Alert.alert(
          "Permiso requerido",
          "Para mostrar la burbuja sobre WhatsApp u otras apps, primero autoriza 'Mostrar sobre otras aplicaciones'.",
          [
            { text: "Cancelar", style: "cancel" },
            { text: "Autorizar", onPress: () => requestBubbleOverlay() },
          ],
        );
        return;
      }
      try {
        const started = await enableBubble();
        if (started) {
          showSnackbar(
            "Burbuja flotante activada. Se mostrará al cambiar a WhatsApp u otra app.",
            1,
          );
        }
      } catch (_e) {
        showSnackbar("No se pudo iniciar la burbuja flotante.", 3);
      }
    },
    [
      isBubbleCaptureSupported,
      disableBubble,
      refreshBubbleStatus,
      requestBubbleOverlay,
      enableBubble,
      showSnackbar,
    ],
  );

  const handleFinishKeypadPrefShowcase = useCallback(() => {
    setKeypadPrefStep(0);
    markStepCompleted([keypadPrefStepKey, customAmountsStepKey]);
  }, [markStepCompleted]);

  const handleFinishCustomAmountsShowcase = useCallback(() => {
    setCustomAmountsShowcaseVisible(false);
    markStepCompleted(customAmountsStepKey);
  }, [markStepCompleted]);

  const handleOpenCustomAmountsFromShowcase = useCallback(() => {
    setKeypadPrefStep(0);
    setCustomAmountsShowcaseVisible(false);
    markStepCompleted([keypadPrefStepKey, customAmountsStepKey]);
    setDefaultAmountKeypadMode("amounts");
    setCustomAmountsModalVisible(true);
  }, [markStepCompleted, setDefaultAmountKeypadMode]);
  const keypadSlotRef = useRef(null);
  const keypadSlotHeight = useMemo(
    () => getKeypadHeight(height, isWeb, true),
    [height, isWeb],
  );

  const measureKeypadSlot = useCallback(() => {
    if (Platform.OS !== "web" || !isFocused || !isConfigKeypadActive) {
      return;
    }
    const node = keypadSlotRef.current;
    if (!node) return;
    if (typeof node.getBoundingClientRect === "function") {
      const r = node.getBoundingClientRect();
      if (r && r.width > 0) {
        setDockRect((prev) => {
          if (
            prev &&
            Math.abs(prev.left - r.left) < 1 &&
            Math.abs(prev.top - r.top) < 1 &&
            Math.abs(prev.width - r.width) < 1 &&
            Math.abs(prev.height - r.height) < 1
          ) {
            return prev;
          }
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        });
      }
    }
  }, [isFocused, isConfigKeypadActive, setDockRect]);

  useEffect(() => {
    if (Platform.OS !== "web" || !isFocused || !isConfigKeypadActive) {
      if (isFocused && !isConfigKeypadActive) {
        setDockRect(null);
      }
      return;
    }
    const raf = requestAnimationFrame(measureKeypadSlot);
    return () => cancelAnimationFrame(raf);
  }, [
    isWeb,
    isFocused,
    isConfigKeypadActive,
    width,
    height,
    measureKeypadSlot,
    setDockRect,
  ]);

  useEffect(() => {
    if (!isFocused && activeFieldId && activeFieldId.startsWith("config_")) {
      closeKeypad();
      setDockRect(null);
    }
  }, [isFocused, activeFieldId, closeKeypad, setDockRect]);

  const ticketTitleRef = useRef(null);
  const sellerNameRef = useRef(null);
  const phoneNumberRef = useRef(null);
  const ticketFooterRef = useRef(null);
  const printerMacRef = useRef(null);

  const dismissConfigInputsAndKeypad = useCallback(() => {
    ticketTitleRef.current?.blur?.();
    sellerNameRef.current?.blur?.();
    phoneNumberRef.current?.blur?.();
    ticketFooterRef.current?.blur?.();
    printerMacRef.current?.blur?.();
    Keyboard.dismiss();
    if (isKeypadVisible && activeFieldId && activeFieldId.startsWith("config_")) {
      closeKeypad();
    }
  }, [isKeypadVisible, activeFieldId, closeKeypad]);

  dismissKeypadRef.current = dismissConfigInputsAndKeypad;

  const buildKeypadConfig = useCallback(
    (profileKey, fieldId, value, mode = "alphanumeric") => ({
      fieldId,
      value,
      onChangeText: (v) => {
        setTicketProfile((prev) => ({
          ...prev,
          [profileKey]: v,
        }));
        updateValue(fieldId, v);
      },
      onEnter: dismissConfigInputsAndKeypad,
      mode,
    }),
    [dismissConfigInputsAndKeypad, updateValue],
  );

  // Cerrar teclado automáticamente al abrir cualquier modal secundario (Cuenta, Vista Previa, Tamaño, Impresora)
  useEffect(() => {
    if (
      previewModalVisible ||
      cuentaModalVisible ||
      modalPrintPaperSizeVisible ||
      modalPrinterVisible ||
      customAmountsModalVisible
    ) {
      dismissConfigInputsAndKeypad();
    }
  }, [
    previewModalVisible,
    cuentaModalVisible,
    modalPrintPaperSizeVisible,
    modalPrinterVisible,
    customAmountsModalVisible,
    dismissConfigInputsAndKeypad,
  ]);

  // Animación para el modal de vista previa en pantallas pequeñas
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const previewBackdropAnim = useRef(new Animated.Value(0)).current;
  const previewSlideAnim = useRef(new Animated.Value(-340)).current;

  useEffect(() => {
    if (previewModalVisible) {
      setShowPreviewModal(true);
      if (!isWeb) {
        Animated.timing(previewBackdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        previewSlideAnim.setValue(-340);
        Animated.timing(previewSlideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showPreviewModal && !isWeb) {
      Animated.parallel([
        Animated.timing(previewSlideAnim, {
          toValue: -360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(previewBackdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowPreviewModal(false);
      });
    } else {
      setShowPreviewModal(false);
    }
  }, [previewModalVisible, isWeb]);

  const handleClosePreview = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(previewSlideAnim, {
          toValue: -360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(previewBackdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowPreviewModal(false);
        setPreviewModalVisible(false);
      });
    } else {
      setShowPreviewModal(false);
      setPreviewModalVisible(false);
    }
  };

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const handleMessage = (event) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        event.data.type === "htmlHeight"
      ) {
        const newHeight = parseInt(event.data.height, 10);
        if (newHeight > 0) {
          setIframeHeight((prev) => (newHeight > prev ? newHeight : prev));
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Tamaño de papel normalizado ("88" heredado de versiones anteriores = 80mm)
  const paperSize =
    getPaperColumns(ticketProfile?.printerSize) >= 48 ? "80" : "58";
  // Ancho imprimible: 58mm ≈ 48mm (32 col) / 80mm ≈ 72mm (48 col) → misma letra, 1.5x de ancho
  const previewPaperWidth = paperSize === "80" ? 345 : 230;

  // Migrar el valor heredado "88" al valor correcto "80"
  useEffect(() => {
    if (String(ticketProfile?.printerSize ?? "") === "88") {
      setTicketProfile((prev) => ({ ...prev, printerSize: "80" }));
    }
  }, [ticketProfile?.printerSize, setTicketProfile]);

  // Vista previa: simula el papel térmico con exactamente las mismas líneas,
  // columnas (32 en 58mm / 48 en 80mm) y estilos que se envían a la impresora.
  useEffect(() => {
    const now = new Date();
    const sampleTicket = {
      id: 0,
      code: "000000",
      clientName: "Nombre Cliente",
      createdAt: now.toISOString(),
      draw: { id: 1, label: "7:00 PM" },
      lines: [
        { drawId: 1, betType: "EXACTO", selection: "34", amount: 200000 },
        { drawId: 1, betType: "EXACTO", selection: "38", amount: 50800 },
        { drawId: 1, betType: "EXACTO", selection: "32", amount: 8400 },
        {
          drawId: 1,
          betType: "EXACTO",
          selection: "74",
          amount: 1100,
          reventadosAmount: 600,
        },
        { drawId: 1, betType: "EXACTO", selection: "99", amount: 200 },
        { drawId: 1, betType: "EXACTO", selection: "55", amount: 200 },
        { drawId: 1, betType: "EXACTO", selection: "44", amount: 200 },
      ],
      totals: { amount: 261500 },
    };
    const sampleSorteo = {
      id: 0,
      name: "TICA",
      gameType: "TIEMPOS_V2",
      useReventado: true,
    };

    const model = buildTicketViewModelV2(
      sampleTicket,
      sampleSorteo,
      userData,
      ticketProfile,
      false,
    );
    setIframeHeight(100);
    setWebviewHeight(100);
    setHtml(renderEscPosPreviewHTML(model, { printerSize: paperSize }));
  }, [ticketProfile, paperSize]);

  const headerTextColor = "#ffffff";

  const renderTicketPreviewContent = () => {
    if (!html) {
      return (
        <View style={styles.emptyPreviewContainer}>
          <MaterialIcons
            name="receipt-long"
            size={38}
            color={theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"}
          />
          <Text style={styles.emptyPreviewTitle}>Generando vista previa</Text>
        </View>
      );
    }

    return (
      <ScrollView
        style={{ flex: 1, width: "100%" }}
        contentContainerStyle={styles.previewScrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          collapsable={false}
          style={[styles.ticketPaperBox, { width: previewPaperWidth }]}
        >
          {Platform.OS === "web" ? (
            <iframe
              ref={iframeRef}
              srcDoc={`
                <!DOCTYPE html>
                <html>
                  <head>
                    <meta name="viewport", initial-scale=1.0">
                    <style>
                      html { margin: 0; padding: 0; overflow: hidden; box-sizing: border-box; width: 100%; height: auto; }
                      body { width: 100%; margin: 0px; padding: 0px; box-sizing: border-box; }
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
                    <div class="wrapper">
                      ${html}
                    </div>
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
              key={`preview-${paperSize}`}
              originWhitelist={["*"]}
              source={{ html }}
              scalesPageToFit={false}
              onMessage={(event) => {
                const h = parseInt(event.nativeEvent.data, 10);
                if (h) setWebviewHeight(h);
              }}
              injectedJavaScript={`
                const meta = document.createElement('meta');
                meta.setAttribute('name', 'viewport');
                meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
                document.head.appendChild(meta);
                document.body.style.margin = '0';
                document.body.style.overflow = 'auto';
                document.documentElement.style.overflow = 'auto';
                setTimeout(() => {
                  const height = document.body.scrollHeight;
                  window.ReactNativeWebView.postMessage(height.toString());
                }, 200);
                true;
              `}
              style={{
                width: "100%",
                height: webviewHeight || 300,
                backgroundColor: "white",
              }}
            />
          )}
        </View>
      </ScrollView>
    );
  };

  const configCardsContent = (
    <>
      {/* SECCIÓN 1: Datos del Ticket */}
      <View style={styles.formCard}>
        <View style={styles.fieldGroup}>
          <View style={styles.inputWithKeypadRow}>
            <TextInput
              ref={ticketTitleRef}
              placeholder="Nombre Tiempos"
              placeholderTextColor={
                theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
              }
              showSoftInputOnFocus={false}
              inputMode="none"
              style={[styles.textInputFieldEmbedded, { flex: 1 }]}
              value={ticketProfile?.ticketTitle || ""}
              onChangeText={(text) => {
                setTicketProfile((prev) => ({
                  ...prev,
                  ticketTitle: text,
                }));
                updateValue("config_ticketTitle", text);
              }}
              onPressIn={() => {
                if (!isWeb) {
                  openKeypad(
                    buildKeypadConfig(
                      "ticketTitle",
                      "config_ticketTitle",
                      ticketProfile?.ticketTitle || "",
                      "alphanumeric",
                    ),
                  );
                }
              }}
              onFocus={() => {
                if (!isWeb || isKeypadVisible) {
                  openKeypad(
                    buildKeypadConfig(
                      "ticketTitle",
                      "config_ticketTitle",
                      ticketProfile?.ticketTitle || "",
                      "alphanumeric",
                    ),
                  );
                }
              }}
            />
            {isWeb && (
              <TouchableOpacity
                style={[
                  styles.keypadToggleBtn,
                  isKeypadVisible &&
                    activeFieldId === "config_ticketTitle" &&
                    styles.keypadToggleBtnActive,
                ]}
                onPress={() =>
                  toggleKeypad(
                    buildKeypadConfig(
                      "ticketTitle",
                      "config_ticketTitle",
                      ticketProfile?.ticketTitle || "",
                      "alphanumeric",
                    ),
                  )
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessibilityLabel="Mostrar teclado alfanumérico"
              >
                <MaterialIcons
                  name="keyboard"
                  size={18}
                  color={
                    isKeypadVisible && activeFieldId === "config_ticketTitle"
                      ? theme.accentText
                      : theme.isDarkMode
                        ? theme.colors.icon
                        : "#64748B"
                  }
                />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.formRow}>
          <View style={[styles.fieldGroup, { flex: 1 }]}>
            <View style={styles.inputWithKeypadRow}>
              <TextInput
                ref={sellerNameRef}
                placeholder="Nombre Vendedor"
                placeholderTextColor={
                  theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                }
                showSoftInputOnFocus={false}
              inputMode="none"
                style={[styles.textInputFieldEmbedded, { flex: 1 }]}
                value={ticketProfile?.sellerName || ""}
                onChangeText={(text) => {
                  setTicketProfile((prev) => ({
                    ...prev,
                    sellerName: text,
                  }));
                  updateValue("config_sellerName", text);
                }}
                onPressIn={() => {
                  if (!isWeb) {
                    openKeypad(
                      buildKeypadConfig(
                        "sellerName",
                        "config_sellerName",
                        ticketProfile?.sellerName || "",
                        "alphanumeric",
                      ),
                    );
                  }
                }}
                onFocus={() => {
                  if (!isWeb || isKeypadVisible) {
                    openKeypad(
                      buildKeypadConfig(
                        "sellerName",
                        "config_sellerName",
                        ticketProfile?.sellerName || "",
                        "alphanumeric",
                      ),
                    );
                  }
                }}
              />
              {isWeb && (
                <TouchableOpacity
                  style={[
                    styles.keypadToggleBtn,
                    isKeypadVisible &&
                      activeFieldId === "config_sellerName" &&
                      styles.keypadToggleBtnActive,
                  ]}
                  onPress={() =>
                    toggleKeypad(
                      buildKeypadConfig(
                        "sellerName",
                        "config_sellerName",
                        ticketProfile?.sellerName || "",
                        "alphanumeric",
                      ),
                    )
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Mostrar teclado alfanumérico"
                >
                  <MaterialIcons
                    name="keyboard"
                    size={18}
                    color={
                      isKeypadVisible && activeFieldId === "config_sellerName"
                        ? theme.accentText
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={[styles.fieldGroup, { flex: 1 }]}>
            <View style={styles.inputWithKeypadRow}>
              <TextInput
                ref={phoneNumberRef}
                placeholder="Teléfono"
                placeholderTextColor={
                  theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                }
                keyboardType="phone-pad"
                showSoftInputOnFocus={false}
              inputMode="none"
                style={[styles.textInputFieldEmbedded, { flex: 1 }]}
                value={ticketProfile?.phoneNumber || ""}
                onChangeText={(text) => {
                  setTicketProfile((prev) => ({
                    ...prev,
                    phoneNumber: text,
                  }));
                  updateValue("config_phoneNumber", text);
                }}
                onPressIn={() => {
                  if (!isWeb) {
                    openKeypad(
                      buildKeypadConfig(
                        "phoneNumber",
                        "config_phoneNumber",
                        ticketProfile?.phoneNumber || "",
                        "numeric",
                      ),
                    );
                  }
                }}
                onFocus={() => {
                  if (!isWeb || isKeypadVisible) {
                    openKeypad(
                      buildKeypadConfig(
                        "phoneNumber",
                        "config_phoneNumber",
                        ticketProfile?.phoneNumber || "",
                        "numeric",
                      ),
                    );
                  }
                }}
              />
              {isWeb && (
                <TouchableOpacity
                  style={[
                    styles.keypadToggleBtn,
                    isKeypadVisible &&
                      activeFieldId === "config_phoneNumber" &&
                      styles.keypadToggleBtnActive,
                  ]}
                  onPress={() =>
                    toggleKeypad(
                      buildKeypadConfig(
                        "phoneNumber",
                        "config_phoneNumber",
                        ticketProfile?.phoneNumber || "",
                        "numeric",
                      ),
                    )
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Mostrar teclado numérico"
                >
                  <MaterialIcons
                    name="keyboard"
                    size={18}
                    color={
                      isKeypadVisible && activeFieldId === "config_phoneNumber"
                        ? theme.accentText
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
          <View style={styles.multilineWithKeypadWrapper}>
            <TextInput
              ref={ticketFooterRef}
              placeholder="Pie de Tiempo"
              placeholderTextColor={
                theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
              }
              value={ticketProfile?.ticketFooter || ""}
              multiline={true}
              numberOfLines={3}
              showSoftInputOnFocus={false}
              inputMode="none"
              onChangeText={(text) => {
                setTicketProfile((prev) => ({
                  ...prev,
                  ticketFooter: text,
                }));
                updateValue("config_ticketFooter", text);
              }}
              onPressIn={() => {
                if (!isWeb) {
                  openKeypad(
                    buildKeypadConfig(
                      "ticketFooter",
                      "config_ticketFooter",
                      ticketProfile?.ticketFooter || "",
                      "alphanumeric",
                    ),
                  );
                }
              }}
              onFocus={() => {
                if (!isWeb || isKeypadVisible) {
                  openKeypad(
                    buildKeypadConfig(
                      "ticketFooter",
                      "config_ticketFooter",
                      ticketProfile?.ticketFooter || "",
                      "alphanumeric",
                    ),
                  );
                }
              }}
              style={[styles.multilineInputField, isWeb && { paddingRight: 36 }]}
            />
            {isWeb && (
              <TouchableOpacity
                style={[
                  styles.keypadToggleBtn,
                  styles.multilineKeypadToggleBtn,
                  isKeypadVisible &&
                    activeFieldId === "config_ticketFooter" &&
                    styles.keypadToggleBtnActive,
                ]}
                onPress={() =>
                  toggleKeypad(
                    buildKeypadConfig(
                      "ticketFooter",
                      "config_ticketFooter",
                      ticketProfile?.ticketFooter || "",
                      "alphanumeric",
                    ),
                  )
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessibilityLabel="Mostrar teclado alfanumérico"
              >
                <MaterialIcons
                  name="keyboard"
                  size={18}
                  color={
                    isKeypadVisible && activeFieldId === "config_ticketFooter"
                      ? theme.accentText
                      : theme.isDarkMode
                        ? theme.colors.icon
                        : "#64748B"
                  }
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* SECCIÓN 2: Impresión y Vista Previa (en móvil) */}
      <View style={styles.entryCard}>
        <View style={styles.fieldGroup}>
          <Pressable
            style={styles.selectorDropdown}
            onPress={() => {
              dismissConfigInputsAndKeypad();
              setModalPrintPaperSizeVisible(true);
            }}
          >
            <View style={{ flex: 1, justifyContent: "center" }}>
              <Text
                style={[
                  styles.selectorValue,
                  !ticketProfile?.printerSize && {
                    color: theme.isDarkMode
                      ? theme.colors.placeholder
                      : "#94A3B8",
                  },
                ]}
                numberOfLines={1}
              >
                {ticketProfile?.printerSize
                  ? `${paperSize} mm`
                  : "Tamaño de impresión"}
              </Text>
            </View>
            <MaterialIcons
              name="arrow-drop-down"
              size={24}
              color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
            />
          </Pressable>
        </View>

        {Platform.OS !== "web" && (
          <>
            <Pressable
              style={styles.switchItemRow}
              onPress={() => {
                dismissConfigInputsAndKeypad();
                const nextVal = !innerPrinter;
                setInnerPrinter(nextVal);
                setTicketProfile((prev) => ({
                  ...prev,
                  lastPrinterMacAddress: nextVal ? "00:11:22:33:44:55" : "",
                }));
              }}
            >
              <Text style={styles.switchLabel}>Impresora interna</Text>
              <Switch
                value={innerPrinter}
                trackColor={{
                  false: theme.isDarkMode ? "#2E2E38" : "#CBD5E1",
                  true: theme.isDarkMode ? "#52525B" : theme.primary,
                }}
                thumbColor={
                  innerPrinter
                    ? "#fff"
                    : theme.isDarkMode
                      ? "#A1A1AA"
                      : "#f4f3f4"
                }
                onValueChange={(val) => {
                  dismissConfigInputsAndKeypad();
                  setInnerPrinter(val);
                  if (val) {
                    setTicketProfile((prev) => ({
                      ...prev,
                      lastPrinterMacAddress: "00:11:22:33:44:55",
                    }));
                  } else {
                    setTicketProfile((prev) => ({
                      ...prev,
                      lastPrinterMacAddress: "",
                    }));
                  }
                }}
              />
            </Pressable>

            <View style={[styles.fieldGroup, { marginTop: 8 }]}>
              <View style={styles.printerSearchRow}>
                <TextInput
                  ref={printerMacRef}
                  showSoftInputOnFocus={false}
              inputMode="none"
                  style={[
                    styles.textInputField,
                    { flex: 1 },
                    innerPrinter && styles.inputDisabled,
                  ]}
                  placeholder="Seleccione una impresora"
                  placeholderTextColor={
                    theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                  }
                  value={printerValue}
                  editable={!innerPrinter}
                  onPressIn={() => {
                    if (!innerPrinter) {
                      openKeypad(
                        buildKeypadConfig(
                          "lastPrinterMacAddress",
                          "config_printerMac",
                          printerValue,
                          "alphanumeric",
                        ),
                      );
                    }
                  }}
                  onFocus={() => {
                    if (!innerPrinter) {
                      openKeypad(
                        buildKeypadConfig(
                          "lastPrinterMacAddress",
                          "config_printerMac",
                          printerValue,
                          "alphanumeric",
                        ),
                      );
                    }
                  }}
                  onChangeText={(text) => {
                    setTicketProfile((prev) => ({
                      ...prev,
                      lastPrinterMacAddress: text,
                    }));
                    updateValue("config_printerMac", text);
                  }}
                />
                <TouchableOpacity
                  style={[
                    styles.searchPrinterBtn,
                    innerPrinter && styles.inputDisabled,
                  ]}
                  onPress={() => {
                    dismissConfigInputsAndKeypad();
                    if (!innerPrinter) setModalPrinterVisible(true);
                  }}
                  disabled={innerPrinter}
                >
                  <MaterialIcons
                    name="search"
                    size={20}
                    color={
                      theme.isDarkMode ? theme.colors.textSecondary : "#475569"
                    }
                  />
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}

        <Pressable
          style={[
            styles.switchItemRow,
            isWeb && { borderBottomWidth: 0, paddingBottom: 2 },
          ]}
          onPress={() => {
            dismissConfigInputsAndKeypad();
            setTicketProfile((prev) => ({
              ...prev,
              printBarCode: !prev?.printBarCode,
            }));
          }}
        >
          <Text style={styles.switchLabel}>
            Imprimir código de barras
          </Text>
          <Switch
            value={Boolean(ticketProfile?.printBarCode)}
            trackColor={{
              false: theme.isDarkMode ? "#2E2E38" : "#CBD5E1",
              true: theme.isDarkMode ? "#52525B" : theme.primary,
            }}
            thumbColor={
              ticketProfile?.printBarCode
                ? "#fff"
                : theme.isDarkMode
                  ? "#A1A1AA"
                  : "#f4f3f4"
            }
            onValueChange={(val) => {
              dismissConfigInputsAndKeypad();
              setTicketProfile((prev) => ({
                ...prev,
                printBarCode: val,
              }));
            }}
          />
        </Pressable>

        {!isWeb && (
          <View style={styles.actionBtnRow}>
            <TouchableOpacity
              style={styles.actionChipBtn}
              onPress={() => {
                dismissConfigInputsAndKeypad();
                setPreviewModalVisible(true);
              }}
              activeOpacity={0.75}
            >
              <MaterialIcons
                name="receipt-long"
                size={18}
                color={theme.isDarkMode ? theme.colors.text : "#334155"}
              />
              <Text style={styles.actionChipBtnText}>
                Vista Previa del ticket
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* SECCIÓN 3: Preferencia de Teclado, Tour y Acceso a Cuenta */}
      <Pressable
        style={styles.entryCard}
        onPress={dismissConfigInputsAndKeypad}
      >
        <View style={styles.keypadPrefBlock}>
          <Text style={styles.keypadPrefLabel}>
            Teclado por defecto en montos
          </Text>
          <View style={styles.keypadModeSegmentRow}>
            {[
              { key: "numeric", label: "Numérico (0-9)", icon: "dialpad" },
              { key: "amounts", label: "Montos (₡)", badgeText: "₡" },
            ].map((opt) => {
              const selected = defaultAmountKeypadMode === opt.key;
              return (
                <View
                  key={opt.key}
                  ref={
                    opt.key === "numeric"
                      ? numericDefaultBtnRef
                      : amountsDefaultBtnRef
                  }
                  collapsable={false}
                  style={{ flex: 1, flexDirection: "row" }}
                >
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => {
                      dismissConfigInputsAndKeypad();
                      setDefaultAmountKeypadMode(opt.key);
                      if (opt.key === "amounts") {
                        setCustomAmountsModalVisible(true);
                      }
                    }}
                    style={[
                      styles.keypadModeOptionBtn,
                      selected && {
                        backgroundColor: theme.primary,
                        borderColor: theme.isDarkMode
                          ? theme.colors.borderStrong
                          : theme.primary,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    {opt.icon ? (
                      <MaterialIcons
                        name={opt.icon}
                        size={16}
                        color={
                          selected
                            ? "#FFFFFF"
                            : theme.isDarkMode
                              ? theme.colors.textSecondary
                              : "#475569"
                        }
                      />
                    ) : (
                      <Text
                        style={[
                          styles.keypadModeBadgeText,
                          selected && { color: "#FFFFFF" },
                        ]}
                      >
                        {opt.badgeText}
                      </Text>
                    )}
                    <Text
                      style={[
                        styles.keypadModeOptionText,
                        selected && { color: "#FFFFFF" },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {opt.key === "amounts" && (
                      <MaterialIcons
                        name="tune"
                        size={14}
                        color={
                          selected
                            ? "#FFFFFF"
                            : theme.isDarkMode
                              ? theme.colors.accentText
                              : theme.primary
                        }
                        style={{ marginLeft: 2 }}
                      />
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
          <Text style={styles.keypadPrefHint}>
            Toca 'Montos (₡)' para personalizar los valores rápidos del teclado
          </Text>
        </View>

        <Pressable
          style={styles.switchItemRow}
          onPress={() => {
            dismissConfigInputsAndKeypad();
            handleToggleTour(!isTourActive);
          }}
        >
          <Text style={styles.switchLabel}>Activar Tour</Text>
          <Switch
            value={isTourActive}
            trackColor={{
              false: theme.isDarkMode ? "#2E2E38" : "#CBD5E1",
              true: theme.isDarkMode ? "#52525B" : theme.primary,
            }}
            thumbColor={
              isTourActive
                ? "#fff"
                : theme.isDarkMode
                  ? "#A1A1AA"
                  : "#f4f3f4"
            }
            onValueChange={(val) => {
              dismissConfigInputsAndKeypad();
              handleToggleTour(val);
            }}
          />
        </Pressable>

        <View style={styles.actionBtnRow}>
          <TouchableOpacity
            style={styles.actionChipBtn}
            onPress={() => {
              dismissConfigInputsAndKeypad();
              setCuentaModalVisible(true);
            }}
            activeOpacity={0.75}
          >
            <MaterialIcons
              name="manage-accounts"
              size={18}
              color={theme.isDarkMode ? theme.colors.text : "#334155"}
            />
            <Text style={styles.actionChipBtnText}>Cuenta</Text>
          </TouchableOpacity>
        </View>
      </Pressable>

      {/* SECCIÓN 4 (Solo Android): Burbuja de Captura Inteligente */}
      {Platform.OS === "android" && isBubbleCaptureSupported && (
        <View
          ref={bubbleSectionRef}
          collapsable={false}
          style={styles.entryCard}
        >
          <Pressable
            style={[styles.switchItemRow, { paddingTop: 2 }]}
            onPress={() => {
              dismissConfigInputsAndKeypad();
              handleToggleFloatingBubble(!bubbleStatus.bubbleRunning);
            }}
          >
            <View style={styles.bubbleTitleGroup}>
              <View
                style={[
                  styles.bubbleIconCircle,
                  { backgroundColor: theme.accentTint },
                ]}
              >
                <MaterialIcons
                  name="bubble-chart"
                  size={18}
                  color={theme.isDarkMode ? theme.accentText : theme.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>
                  Burbuja de Captura Inteligente
                </Text>
                <Text style={[styles.keypadPrefHint, { marginTop: 2 }]}>
                  Escanea jugadas desde WhatsApp u otras apps
                </Text>
              </View>
            </View>
            <Switch
              value={Boolean(bubbleStatus.bubbleRunning)}
              trackColor={{
                false: theme.isDarkMode ? "#2E2E38" : "#CBD5E1",
                true: theme.isDarkMode ? "#52525B" : theme.primary,
              }}
              thumbColor={
                bubbleStatus.bubbleRunning
                  ? "#fff"
                  : theme.isDarkMode
                    ? "#A1A1AA"
                    : "#f4f3f4"
              }
              onValueChange={(val) => {
                dismissConfigInputsAndKeypad();
                handleToggleFloatingBubble(val);
              }}
            />
          </Pressable>

          {/* Checklist de permisos con el mismo estilo de filas y chips */}
          <TouchableOpacity
            style={styles.bubblePermRow}
            onPress={() => {
              dismissConfigInputsAndKeypad();
              requestBubbleOverlay();
            }}
            activeOpacity={0.75}
          >
            <MaterialIcons
              name={bubbleStatus.overlayGranted ? "check-circle" : "error-outline"}
              size={18}
              color={bubbleStatus.overlayGranted ? "#16A34A" : "#D97706"}
            />
            <Text style={styles.bubblePermText}>
              Mostrar sobre otras apps
            </Text>
            <View
              style={[
                styles.bubbleStatusChip,
                bubbleStatus.overlayGranted
                  ? {
                      backgroundColor: theme.isDarkMode
                        ? "rgba(22, 163, 74, 0.18)"
                        : "#DCFCE7",
                    }
                  : { backgroundColor: theme.accentTint },
              ]}
            >
              <Text
                style={[
                  styles.bubblePermAction,
                  {
                    color: bubbleStatus.overlayGranted
                      ? theme.isDarkMode
                        ? "#4ADE80"
                        : "#16A34A"
                      : theme.isDarkMode
                        ? theme.accentText
                        : theme.primary,
                  },
                ]}
              >
                {bubbleStatus.overlayGranted ? "Listo" : "Autorizar"}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bubblePermRow}
            onPress={() => {
              dismissConfigInputsAndKeypad();
              requestBubbleNotifications();
            }}
            activeOpacity={0.75}
          >
            <MaterialIcons
              name={
                bubbleStatus.notificationsGranted
                  ? "check-circle"
                  : "notifications-none"
              }
              size={18}
              color={bubbleStatus.notificationsGranted ? "#16A34A" : "#D97706"}
            />
            <Text style={styles.bubblePermText}>
              Notificaciones del servicio
            </Text>
            <View
              style={[
                styles.bubbleStatusChip,
                bubbleStatus.notificationsGranted
                  ? {
                      backgroundColor: theme.isDarkMode
                        ? "rgba(22, 163, 74, 0.18)"
                        : "#DCFCE7",
                    }
                  : { backgroundColor: theme.accentTint },
              ]}
            >
              <Text
                style={[
                  styles.bubblePermAction,
                  {
                    color: bubbleStatus.notificationsGranted
                      ? theme.isDarkMode
                        ? "#4ADE80"
                        : "#16A34A"
                      : theme.isDarkMode
                        ? theme.accentText
                        : theme.primary,
                  },
                ]}
              >
                {bubbleStatus.notificationsGranted ? "Listo" : "Permitir"}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Opción secundaria */}
          <Pressable
            style={[
              styles.switchItemRow,
              { borderBottomWidth: 0, paddingBottom: 2 },
            ]}
            onPress={() => {
              dismissConfigInputsAndKeypad();
              updateBubblePreferences({
                autoHideInApp: !bubbleStatus.autoHideInApp,
              });
            }}
          >
            <Text style={styles.switchLabel}>
              Ocultar burbuja dentro de TIEMPOS
            </Text>
            <Switch
              value={Boolean(bubbleStatus.autoHideInApp)}
              trackColor={{
                false: theme.isDarkMode ? "#2E2E38" : "#CBD5E1",
                true: theme.isDarkMode ? "#52525B" : theme.primary,
              }}
              thumbColor={
                bubbleStatus.autoHideInApp
                  ? "#fff"
                  : theme.isDarkMode
                    ? "#A1A1AA"
                    : "#f4f3f4"
              }
              onValueChange={(val) => {
                dismissConfigInputsAndKeypad();
                updateBubblePreferences({ autoHideInApp: val });
              }}
            />
          </Pressable>
        </View>
      )}
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <CuentaModal
        visible={cuentaModalVisible}
        onClose={() => setCuentaModalVisible(false)}
        onLogout={handleLogout}
        apkVersion={apkVersion}
      />
      <PrinterSizeSelectorModal
        visible={modalPrintPaperSizeVisible}
        onClose={() => setModalPrintPaperSizeVisible(false)}
        onSelect={(size) => {
          setTicketProfile((prev) => ({
            ...prev,
            printerSize: size,
          }));
        }}
      />
      <PrinterSelectorModal
        visible={modalPrinterVisible}
        onClose={() => setModalPrinterVisible(false)}
        onSelect={(printer) => {
          setTicketProfile((prev) => ({
            ...prev,
            lastPrinterMacAddress: printer.id,
          }));
        }}
      />
      <CustomAmountsModal
        visible={customAmountsModalVisible}
        onClose={() => setCustomAmountsModalVisible(false)}
      />

      {/* Modal de Vista Previa del Ticket (Pantallas Pequeñas) */}
      {showPreviewModal && (
        <Modal
          visible={showPreviewModal}
          transparent={true}
          animationType="none"
          onRequestClose={handleClosePreview}
        >
          <View style={styles.previewModalOverlay}>
            <Animated.View
              style={[
                styles.previewBackdrop,
                { opacity: previewBackdropAnim },
              ]}
            >
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={handleClosePreview}
              />
            </Animated.View>
            <Animated.View
              style={[
                styles.previewModalCard,
                {
                  height: Math.min(height * 0.8, 560),
                  transform: [{ translateY: previewSlideAnim }],
                },
              ]}
            >
              <View style={styles.previewModalHeader}>
                <View style={styles.headerLeft}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: theme.accentTint },
                    ]}
                  >
                    <MaterialIcons
                      name="receipt-long"
                      size={19}
                      color={theme.accentText}
                    />
                  </View>
                  <Text style={styles.previewModalTitle}>
                    VISTA PREVIA
                  </Text>
                  <View style={styles.tableCountBadge}>
                    <Text style={styles.tableCountText}>
                      {paperSize} mm
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={handleClosePreview}
                  style={styles.closeButton}
                  activeOpacity={0.7}
                  accessibilityLabel="Cerrar modal"
                >
                  <MaterialIcons
                    name="close"
                    size={18}
                    color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.previewModalBody}>
                {renderTicketPreviewContent()}
              </View>

              <View style={styles.handleBar} />
            </Animated.View>
          </View>
        </Modal>
      )}

      <ShowcaseSpotlight
        visible={cuentaSpotlightVisible}
        targetRef={cuentaButtonRef}
        usePortal={true}
        theme={theme}
        badgeText="ACCESO RÁPIDO"
        title="¡Acceso a tu Cuenta!"
        description="Toca tu avatar aquí para ver tus datos de vendedor, cambiar de tema o cerrar sesión directamente."
        primaryButtonText="¡Entendido!"
        secondaryButtonText="Abrir Cuenta"
        onPrimaryAction={handleFinishConfigShowcase}
        onSecondaryAction={handleOpenCuentaFromConfigShowcase}
        onTargetPress={handleOpenCuentaFromConfigShowcase}
        onDismiss={handleFinishConfigShowcase}
      />

      <ShowcaseSpotlight
        visible={keypadPrefStep === 1 && isKeypadPrefStepPending}
        targetRef={numericDefaultBtnRef}
        usePortal={true}
        step={1}
        totalSteps={2}
        theme={theme}
        badgeText="TECLADO EN MONTOS"
        title="Opción: Numérico (0-9)"
        description="Al elegir Numérico, los campos de monto abrirán primero el teclado tradicional del 0 al 9 para digitar cualquier cantidad exacta manualmente."
        primaryButtonText="Siguiente"
        onPrimaryAction={() => setKeypadPrefStep(2)}
        onTargetPress={() => {
          setDefaultAmountKeypadMode("numeric");
          setKeypadPrefStep(2);
        }}
        onDismiss={handleFinishKeypadPrefShowcase}
      />

      <ShowcaseSpotlight
        visible={keypadPrefStep === 2 && isKeypadPrefStepPending}
        targetRef={amountsDefaultBtnRef}
        usePortal={true}
        step={2}
        totalSteps={2}
        theme={theme}
        badgeText="TECLADO EN MONTOS"
        title="Opción: Montos (₡) • Personalizable"
        description="Al elegir Montos, los campos de monto abrirán los accesos directos (+₡50, +₡100, +₡500...) y además se abrirá el modal de personalización para editar los valores de cada botón en este dispositivo."
        primaryButtonText="¡Entendido!"
        secondaryButtonText="Personalizar"
        onPrimaryAction={handleFinishKeypadPrefShowcase}
        onSecondaryAction={handleOpenCustomAmountsFromShowcase}
        onTargetPress={handleOpenCustomAmountsFromShowcase}
        onDismiss={handleFinishKeypadPrefShowcase}
      />

      <ShowcaseSpotlight
        visible={customAmountsShowcaseVisible && isCustomAmountsStepPending}
        targetRef={amountsDefaultBtnRef}
        usePortal={true}
        theme={theme}
        badgeText="PERSONALIZAR MONTOS"
        title="¡Personaliza tus Montos (₡)!"
        description="Al tocar el botón Montos (₡), ahora se abrirá un modal donde puedes modificar y guardar localmente los 10 montos rápidos del teclado."
        primaryButtonText="¡Entendido!"
        secondaryButtonText="Personalizar ahora"
        onPrimaryAction={handleFinishCustomAmountsShowcase}
        onSecondaryAction={handleOpenCustomAmountsFromShowcase}
        onTargetPress={handleOpenCustomAmountsFromShowcase}
        onDismiss={handleFinishCustomAmountsShowcase}
      />

      <ShowcaseSpotlight
        visible={bubbleShowcaseVisible && isBubbleStepPending}
        targetRef={bubbleSectionRef}
        usePortal={true}
        theme={theme}
        badgeText="NUEVA FUNCIÓN"
        title="¡Burbuja de Captura Inteligente!"
        description="Activa la burbuja flotante para detectar números y montos de Tiempos V2 desde WhatsApp o imágenes con OCR y cargarlos en un toque al carrito."
        primaryButtonText="¡Entendido!"
        onPrimaryAction={handleFinishBubbleShowcase}
        onTargetPress={handleFinishBubbleShowcase}
        onDismiss={handleFinishBubbleShowcase}
      />

      {loading && (
        <TouchableWithoutFeedback onPress={() => { }}>
          <View
            style={[
              styles.loadingOverlay,
              theme.isDarkMode && { backgroundColor: theme.colors.backdrop },
            ]}
          >
            <ActivityIndicator size="large" color={theme.accentText} />
          </View>
        </TouchableWithoutFeedback>
      )}

      <View style={styles.container}>
        {/* Contenedor Principal (Columna en móvil, 2 paneles en Web Grande como Venta 2) */}
        {isWeb ? (
          <View style={[styles.formAndListContainer, styles.webLayout]}>
            {/* PANEL IZQUIERDO: Cards de Configuración */}
            <View
              style={[
                styles.formContainer,
                styles.webFormContainer,
                width < 960 && styles.webFormContainerCompact,
              ]}
            >
              {configCardsContent}
              <Pressable
                style={{ flex: 1, minHeight: 16 }}
                onPress={dismissConfigInputsAndKeypad}
                accessible={false}
              />
            </View>

            {/* PANEL DERECHO: Vista Previa del Ticket enmarcada estilo Venta 2 */}
            <View style={styles.listContainer}>
              <Pressable
                style={styles.tableMetaBar}
                onPress={dismissConfigInputsAndKeypad}
              >
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Text style={styles.tableMetaTitle}>
                    VISTA PREVIA
                  </Text>
                  <View style={styles.tableCountBadge}>
                    <Text style={styles.tableCountText}>
                      {paperSize} mm
                    </Text>
                  </View>
                </View>
              </Pressable>

              <View style={styles.tableCard}>
                <View
                  style={[
                    styles.tableHeaderRow,
                    {
                      backgroundColor: theme?.primary || "#1B8755",
                      borderBottomColor: "rgba(255, 255, 255, 0.12)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { color: headerTextColor },
                    ]}
                  >
                    FORMATO DE IMPRESIÓN EN TIEMPO REAL
                  </Text>
                </View>

                <View style={styles.previewStage}>
                  {renderTicketPreviewContent()}
                </View>
              </View>

              {isConfigKeypadActive && (
                <View
                  ref={keypadSlotRef}
                  collapsable={false}
                  onLayout={measureKeypadSlot}
                  style={{ height: keypadSlotHeight, width: "100%", marginTop: 8 }}
                  pointerEvents="none"
                />
              )}
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              ref={mobileScrollViewRef}
              style={styles.formAndListContainer}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 8 }}
            >
              {configCardsContent}
              <Pressable
                style={{ flex: 1, minHeight: 24 }}
                onPress={dismissConfigInputsAndKeypad}
                accessible={false}
              />
            </ScrollView>

            {isConfigKeypadActive && (
              <View
                ref={keypadSlotRef}
                collapsable={false}
                onLayout={measureKeypadSlot}
                style={{
                  height: keypadSlotHeight,
                  width: "100%",
                  marginTop: 4,
                  marginBottom: 0,
                }}
                pointerEvents="none"
              />
            )}
          </>
        )}

        {/* Footer / Barra Inferior (Estilo Venta 2) */}
        <Pressable
          style={[
            styles.totalBar,
            !isWeb && isConfigKeypadActive && { marginTop: 2 },
          ]}
          onPress={dismissConfigInputsAndKeypad}
        >
          <View style={styles.totalBarLeft} />

          <View style={styles.totalTextGroup}>
            <Text style={styles.totalLabel}>APP VERSION:</Text>
            <Text style={[styles.totalValue, { color: theme.accentText }]}>
              {apkVersion}
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    paddingRight: 14,
    paddingLeft: 14,
    paddingBottom: 12,
    justifyContent: "flex-start",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,255,255,0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
  },
  formAndListContainer: {
    flexDirection: "column",
    marginTop: 10,
    flex: 1,
    minHeight: 0,
  },
  webLayout: {
    flexDirection: "row",
    gap: 16,
    marginTop: 12,
  },
  formContainer: {
    marginBottom: 8,
  },
  webFormContainer: {
    width: 380,
    minWidth: 360,
    marginBottom: 0,
  },
  webFormContainerCompact: {
    width: 320,
    minWidth: 300,
  },
  formCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  entryCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  fieldGroup: {
    marginBottom: 8,
  },
  formRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  textInputField: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
  },
  inputWithKeypadRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
  },
  textInputFieldEmbedded: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
    paddingVertical: 0,
    backgroundColor: "transparent",
    minWidth: 0,
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  multilineWithKeypadWrapper: {
    position: "relative",
    width: "100%",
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
  multilineKeypadToggleBtn: {
    position: "absolute",
    top: 6,
    right: 6,
  },
  multilineInputField: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 72,
    maxHeight: 160,
    fontSize: 13,
    color: "#0F172A",
    textAlign: "center",
    textAlignVertical: "top",
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  selectorDropdown: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
  },
  selectorValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  printerSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchPrinterBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    justifyContent: "center",
    alignItems: "center",
  },
  inputDisabled: {
    opacity: 0.5,
    backgroundColor: "#F8FAFC",
  },
  switchItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    flex: 1,
  },
  keypadPrefBlock: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    marginBottom: 4,
  },
  keypadPrefLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
  },
  keypadPrefHint: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 6,
  },
  keypadModeSegmentRow: {
    flexDirection: "row",
    gap: 8,
  },
  keypadModeOptionBtn: {
    flex: 1,
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  keypadModeBadgeText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#475569",
  },
  keypadModeOptionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  actionBtnRow: {
    width: "100%",
    marginTop: 8,
  },
  actionChipBtn: {
    width: "100%",
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  actionChipBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },

  // Modal de Vista Previa del Ticket (Móvil / Pantallas Pequeñas)
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginVertical: 8,
  },
  previewModalOverlay: {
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
  previewBackdrop: {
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
  previewModalCard: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 2,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
  },
  previewModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 0,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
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
  previewModalTitle: {
    fontSize: 16,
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
  },
  previewModalBody: {
    flex: 1,
    minHeight: 0,
    backgroundColor: "#F8FAFC",
  },
  previewModalFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  previewModalCloseBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  previewModalCloseText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#DC2626",
  },

  // Panel Derecho / Vista Previa del Ticket
  listContainer: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  tableMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  tableMetaTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
  },
  tableCountBadge: {
    backgroundColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tableCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },
  tableCard: {
    flex: 1,
    minHeight: 0,
    backgroundColor: "#ffffff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  previewStage: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  previewScrollContent: {
    alignItems: "center",
    paddingVertical: 16,
  },
  ticketPaperBox: {
    width: 230,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  emptyPreviewContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyPreviewTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 8,
  },

  // Footer (idéntico a Venta 2)
  totalBar: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 2,
  },
  totalBarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  totalTextGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
  },
  totalValue: {
    fontSize: 18,
    fontWeight: "bold",
  },
  avatarButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: "rgba(0, 0, 0, 0.18)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  avatarText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "bold",
  },
  bubbleTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  bubbleIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  bubblePermRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  bubblePermText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  bubbleStatusChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bubblePermAction: {
    fontSize: 12,
    fontWeight: "700",
  },
});
