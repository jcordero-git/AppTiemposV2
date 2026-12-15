import { useEffect, useCallback } from "react";
import { Alert, Platform, NativeModules } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { useAuth } from "../context/AuthContext";
import { useSnackbar } from "../context/SnackbarContext"; // Ajusta el path

const { ApkInstaller } = NativeModules;

export default function useCheckAppVersion(autoCheck = true) {
  const { userData } = useAuth();
  const { showSnackbar } = useSnackbar();

  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL
    ? String(settingBackendURL.backend_url || "").replace(/\/+$/, "")
    : "";
  const APK_ENDPOINT = backend_url
    ? `${backend_url}/api/apk/last?isReact=true`
    : "";

  const extractVersionFromFilePath = (filePath) => {
    if (typeof filePath !== "string") return null;
    const match = filePath.match(/v([\d.]+)\.apk/i);
    return match ? match[1] : null;
  };

  const compareVersions = (v1, v2) => {
    const a = String(v1 || "")
      .split(".")
      .map((n) => Number(n) || 0);
    const b = String(v2 || "")
      .split(".")
      .map((n) => Number(n) || 0);
    const length = Math.max(a.length, b.length);
    for (let i = 0; i < length; i++) {
      const v1Part = a[i] || 0;
      const v2Part = b[i] || 0;
      if (v1Part < v2Part) return -1;
      if (v1Part > v2Part) return 1;
    }
    return 0;
  };

  const showUpdateDialog = (current, latest, apkUrl, version) => {
    Alert.alert(
      "Nueva versión disponible",
      `Versión actual: (${current})\nVersión nueva: (${latest})\n\n¿Desea actualizar ahora?`,
      [
        { text: "CANCELAR", style: "cancel" },
        {
          text: "ACTUALIZAR",
          onPress: () => {
            ApkInstaller?.downloadAndInstall?.(apkUrl, version);
          },
        },
      ],
      { cancelable: false },
    );
  };

  const checkVersion = useCallback(async () => {
    if (!APK_ENDPOINT) return;

    try {
      const response = await fetch(APK_ENDPOINT);
      if (!response.ok) return;
      const json = await response.json();

      if (json?.filePath) {
        const currentVersion =
          Application.nativeApplicationVersion ||
          Constants.manifest?.version ||
          Constants.expoConfig?.version;
        const lastVersion = extractVersionFromFilePath(json.filePath);
        const apkUrl = json.filePath;

        if (!currentVersion || !lastVersion) return;

        const comparison = compareVersions(currentVersion, lastVersion);
        if (comparison === -1) {
          showUpdateDialog(currentVersion, lastVersion, apkUrl, lastVersion);
        } else {
          showSnackbar("La versión de la app está actualizada.", 1);
        }
      }
    } catch (e) {
      console.error("Error verificando versión", e);
    }
  }, [APK_ENDPOINT, showSnackbar]);

  // Ejecutar automáticamente si autoCheck es true
  useEffect(() => {
    if (autoCheck && Platform.OS === "android") {
      checkVersion();
    }
  }, [autoCheck, checkVersion]);

  // ✅ Ahora también devuelves la función para usarla manualmente
  return { checkVersion };
}
