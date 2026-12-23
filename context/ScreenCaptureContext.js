import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";
import { navigateToDrawerScreen } from "../navigation/mainNavigator";
import {
  isScreenCaptureSupported,
  DEFAULT_CAPTURE_STATUS,
  getScreenCaptureStatus,
  requestOverlayPermission,
  requestNotificationPermission,
  startFloatingBubble,
  stopFloatingBubble,
  updateFloatingBubblePreferences,
  triggerOcrCapture,
  consumePendingScreenCapture,
  subscribeCaptureReady,
  subscribeServiceStateChanged,
} from "../utils/native/screenCaptureBridge";

const PREFS_STORAGE_KEY = "@app_tiempos_screen_capture_prefs_v1";

const ScreenCaptureContext = createContext({
  isSupported: false,
  status: DEFAULT_CAPTURE_STATUS,
  pendingCapture: null,
  isReviewModalOpen: false,
  refreshStatus: async () => {},
  enableBubble: async () => false,
  disableBubble: async () => false,
  updatePreferences: async () => {},
  requestOverlay: () => {},
  requestNotifications: async () => false,
  requestOcrScan: () => {},
  openReviewModal: () => {},
  dismissPendingCapture: () => {},
});

export const ScreenCaptureProvider = ({ children }) => {
  const { userData } = useAuth();
  const { theme } = useTheme();

  const [status, setStatus] = useState(DEFAULT_CAPTURE_STATUS);
  const [pendingCapture, setPendingCapture] = useState(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  const lastCaptureIdRef = useRef(null);
  const userDataRef = useRef(userData);
  userDataRef.current = userData;

  const handleIncomingCapture = useCallback((payload) => {
    if (!payload || !payload.id) return;
    if (lastCaptureIdRef.current === payload.id) return;
    lastCaptureIdRef.current = payload.id;

    setIsReviewModalOpen(false);
    setPendingCapture(payload);
    if (userDataRef.current) {
      navigateToDrawerScreen("VentaV2");
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    if (!isScreenCaptureSupported) return DEFAULT_CAPTURE_STATUS;
    const next = await getScreenCaptureStatus();
    setStatus(next);
    return next;
  }, []);

  const checkPendingCapture = useCallback(async () => {
    if (!isScreenCaptureSupported) return;
    const payload = await consumePendingScreenCapture();
    if (payload) {
      handleIncomingCapture(payload);
    }
  }, [handleIncomingCapture]);

  // Cargar preferencias guardadas y estado inicial
  useEffect(() => {
    if (!isScreenCaptureSupported) return undefined;

    let mounted = true;
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(PREFS_STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) : {};
        updateFloatingBubblePreferences({
          autoHideInApp: parsed.autoHideInApp ?? true,
          primaryColor: theme.primary || "#1B8755",
          isDarkMode: Boolean(theme.isDarkMode),
          appInForeground: AppState.currentState === "active",
        });
      } catch (_e) {
        // ignore
      }
      if (mounted) {
        await refreshStatus();
        await checkPendingCapture();
      }
    })();

    const captureSub = subscribeCaptureReady((payload) => {
      handleIncomingCapture(payload);
    });

    const stateSub = subscribeServiceStateChanged((nextStatus) => {
      if (nextStatus) {
        setStatus((prev) => ({ ...prev, ...nextStatus }));
      }
    });

    const appStateSub = AppState.addEventListener("change", (nextAppState) => {
      const inForeground = nextAppState === "active";
      updateFloatingBubblePreferences({ appInForeground: inForeground });
      if (inForeground) {
        refreshStatus();
        checkPendingCapture();
      }
    });

    return () => {
      mounted = false;
      captureSub.remove();
      stateSub.remove();
      appStateSub.remove();
    };
  }, [
    refreshStatus,
    checkPendingCapture,
    handleIncomingCapture,
    theme.primary,
    theme.isDarkMode,
  ]);

  // Si llegó una captura antes del login y el usuario acaba de iniciar sesión, navegar a VentaV2
  useEffect(() => {
    if (userData && pendingCapture) {
      navigateToDrawerScreen("VentaV2");
    }
  }, [userData, pendingCapture]);

  // Sincronizar tema activo con la burbuja nativa
  useEffect(() => {
    if (!isScreenCaptureSupported) return;
    updateFloatingBubblePreferences({
      primaryColor: theme.primary || "#1B8755",
      isDarkMode: Boolean(theme.isDarkMode),
    });
  }, [theme.primary, theme.isDarkMode]);

  const persistPrefs = useCallback(async (patch) => {
    try {
      const stored = await AsyncStorage.getItem(PREFS_STORAGE_KEY);
      const prev = stored ? JSON.parse(stored) : {};
      await AsyncStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ ...prev, ...patch }),
      );
    } catch (_e) {
      // ignore
    }
  }, []);

  const updatePreferences = useCallback(
    async (patch = {}) => {
      if (!isScreenCaptureSupported) return;
      updateFloatingBubblePreferences({
        ...patch,
        primaryColor: theme.primary || "#1B8755",
        isDarkMode: Boolean(theme.isDarkMode),
      });
      await persistPrefs(patch);
      await refreshStatus();
    },
    [persistPrefs, refreshStatus, theme.primary, theme.isDarkMode],
  );

  const enableBubble = useCallback(async () => {
    if (!isScreenCaptureSupported) return false;
    const current = await refreshStatus();
    if (!current.overlayGranted) {
      requestOverlayPermission();
      return false;
    }
    const ok = await startFloatingBubble({
      autoHideInApp: current.autoHideInApp,
      primaryColor: theme.primary || "#1B8755",
      isDarkMode: Boolean(theme.isDarkMode),
      appInForeground: AppState.currentState === "active",
    });
    await refreshStatus();
    return ok;
  }, [refreshStatus, theme.primary, theme.isDarkMode]);

  const disableBubble = useCallback(async () => {
    if (!isScreenCaptureSupported) return false;
    const ok = await stopFloatingBubble();
    await refreshStatus();
    return ok;
  }, [refreshStatus]);

  const openReviewModal = useCallback(() => {
    setIsReviewModalOpen(true);
  }, []);

  const dismissPendingCapture = useCallback(() => {
    setIsReviewModalOpen(false);
    setPendingCapture(null);
  }, []);

  const requestOcrScan = useCallback(() => {
    if (Platform.OS !== "android" || !isScreenCaptureSupported) return;
    setIsReviewModalOpen(false);
    triggerOcrCapture();
  }, []);

  return (
    <ScreenCaptureContext.Provider
      value={{
        isSupported: isScreenCaptureSupported,
        status,
        pendingCapture,
        isReviewModalOpen,
        refreshStatus,
        enableBubble,
        disableBubble,
        updatePreferences,
        requestOverlay: requestOverlayPermission,
        requestNotifications: async () => {
          const granted = await requestNotificationPermission();
          await refreshStatus();
          return granted;
        },
        requestOcrScan,
        openReviewModal,
        dismissPendingCapture,
      }}
    >
      {children}
    </ScreenCaptureContext.Provider>
  );
};

export const useScreenCapture = () => useContext(ScreenCaptureContext);
