/* global fetch, AbortController, setTimeout, clearTimeout */
import Constants from "expo-constants";
import { Platform } from "react-native";

let serverClockSkewMs = 0;
let globalAuthErrorHandler = null;

export function setGlobalAuthErrorHandler(handler) {
  globalAuthErrorHandler = handler;
}

export function updateClockSkew(serverTimestamp) {
  if (!serverTimestamp) return;
  const parsed = new Date(serverTimestamp).getTime();
  if (!Number.isNaN(parsed)) {
    serverClockSkewMs = parsed - Date.now();
  }
}

export function getServerNow() {
  return new Date(Date.now() + serverClockSkewMs);
}

export function getApkVersion() {
  return (
    Constants.manifest?.version ||
    Constants.expoConfig?.version ||
    "3.1.0"
  );
}

export function resolveBackendUrl(userData) {
  if (!userData?.settings || !Array.isArray(userData.settings)) return "";
  const settingBackendURL = userData.settings.find(
    (s) => s.backend_url !== undefined,
  );
  return settingBackendURL
    ? String(settingBackendURL.backend_url || "").replace(/\/+$/, "")
    : "";
}

export class GamesApiError extends Error {
  constructor({
    status,
    code,
    message,
    details = null,
    violations = null,
    retryAfterSec = null,
    rawBody = null,
    isAuthError = false,
  }) {
    super(message || code || `HTTP ${status}`);
    this.name = "GamesApiError";
    this.status = status;
    this.code = code || `HTTP_${status}`;
    this.details = details;
    this.violations = violations;
    this.retryAfterSec = retryAfterSec;
    this.rawBody = rawBody;
    this.isAuthError = Boolean(isAuthError);
  }
}

/**
 * Ejecuta una petición contra /api/v2/games/* cumpliendo el contrato 2026-10 r2.
 */
export async function gamesApiRequest({
  backendUrl,
  token,
  path,
  method = "GET",
  query = null,
  body = null,
  headers = {},
  timeoutMs = 15000,
  onAuthError = null,
  onAppUpdateRequired = null,
  onV2Disabled = null,
}) {
  if (!backendUrl) {
    throw new GamesApiError({
      status: 0,
      code: "NO_BACKEND_URL",
      message: "No se encontró la URL del servidor.",
    });
  }

  const base = `${backendUrl.replace(/\/+$/, "")}/api/v2/games`;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  const queryParams = new URLSearchParams();
  if (query && typeof query === "object") {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        queryParams.append(k, String(v));
      }
    });
  }
  if (token && !queryParams.has("token")) {
    queryParams.append("token", String(token));
  }
  const qs = queryParams.toString();
  const url = `${base}${cleanPath}${qs ? `?${qs}` : ""}`;

  const reqHeaders = {
    Accept: "application/json",
    "jj-apk-version": getApkVersion(),
    ...headers,
  };

  // En Web los headers no whitelisted (Authorization, If-None-Match) disparan
  // un preflight CORS que el backend rechaza (igual que X-Access-Token en VentaScreen.js).
  // El token viaja siempre como ?token= (API_RN.md §2.2, opción 4).
  if (Platform.OS === "web") {
    delete reqHeaders.Authorization;
    delete reqHeaders["If-None-Match"];
  } else if (token) {
    reqHeaders.Authorization = token;
  }

  if (body !== null && body !== undefined) {
    reqHeaders["Content-Type"] = "application/json";
  }

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: reqHeaders,
      body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined,
    });
  } catch (networkErr) {
    if (timer) clearTimeout(timer);
    const isAbort = networkErr?.name === "AbortError";
    throw new GamesApiError({
      status: 0,
      code: isAbort ? "NETWORK_TIMEOUT" : "NETWORK_ERROR",
      message: isAbort
        ? "Tiempo de espera agotado al contactar el servidor."
        : "Error de conexión de red.",
    });
  } finally {
    if (timer) clearTimeout(timer);
  }

  // Sincronizar reloj con Date header
  const dateHeader = response.headers?.get?.("Date");
  if (dateHeader) {
    updateClockSkew(dateHeader);
  }

  const etag = response.headers?.get?.("ETag") || null;

  if (response.status === 304) {
    return { status: 304, notModified: true, etag, data: null };
  }

  // 429 Rate Limit devuelve texto plano
  if (response.status === 429) {
    const resetHeader = response.headers?.get?.("RateLimit-Reset");
    const retryAfterSec = resetHeader ? Number(resetHeader) || 15 : 15;
    throw new GamesApiError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Demasiadas solicitudes, espere unos segundos.",
      retryAfterSec,
    });
  }

  const rawText = await response.text();
  let parsed = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch (_e) {
      parsed = null;
    }
  }

  const payload =
    parsed &&
    typeof parsed === "object" &&
    "data" in parsed &&
    parsed.data !== undefined
      ? parsed.data
      : parsed;

  if (payload?.serverTime || parsed?.serverTime) {
    updateClockSkew(payload?.serverTime || parsed?.serverTime);
  }

  if (response.ok && parsed?.success !== false) {
    return {
      status: response.status,
      notModified: false,
      etag,
      data: payload,
      raw: parsed,
    };
  }

  const errorCode = parsed?.code || `HTTP_${response.status}`;
  const errorMessage =
    parsed?.message ||
    (response.status === 403 || response.status === 401
      ? "Sesión inválida o sin permisos."
      : response.status === 404
      ? "El servidor no tiene sorteos creados o activos."
      : "Error al procesar la solicitud.");

  const isAuthError =
    response.status === 401 ||
    (response.status === 403 &&
      errorCode !== "APP_UPDATE_REQUIRED" &&
      errorCode !== "LIMIT_EXCEEDED" &&
      !(Array.isArray(parsed?.violations) && parsed.violations.length > 0));

  // Manejo de errores globales según contrato r2
  if (isAuthError) {
    const authHandler = onAuthError || globalAuthErrorHandler;
    if (authHandler) {
      try {
        authHandler(errorMessage, errorCode);
      } catch (authErr) {
        console.warn("[gamesApiClient] Error en authHandler:", authErr);
      }
    }
  } else if (response.status === 403 && errorCode === "APP_UPDATE_REQUIRED") {
    if (onAppUpdateRequired) onAppUpdateRequired(errorMessage);
  } else if (response.status === 404 && errorCode === "V2_DISABLED") {
    if (onV2Disabled) onV2Disabled(errorMessage);
  }

  throw new GamesApiError({
    status: response.status,
    code: errorCode,
    message: errorMessage,
    details: parsed?.details || null,
    violations: parsed?.violations || null,
    rawBody: parsed,
    isAuthError,
  });
}

/**
 * Formatea el primer mensaje de error amigable en español a partir de GamesApiError
 */
export function formatGamesApiError(err) {
  if (!err) return "Error desconocido";
  if (err.isAuthError || err.status === 403 || err.status === 401) {
    return "⚠️ El usuario no tiene permisos.";
  }
  if (err.status === 404 || err.code === "HTTP_404" || err.code === "V2_DISABLED") {
    return "El servidor no tiene sorteos creados o activos.";
  }
  if (err.code === "INVALID_PLAY" && Array.isArray(err.details) && err.details.length > 0) {
    const first = err.details[0];
    const playNum = typeof first.index === "number" ? ` (Jugada #${first.index + 1})` : "";
    return `${first.message || err.message}${playNum}`;
  }
  if (err.code === "LIMIT_EXCEEDED" && Array.isArray(err.violations) && err.violations.length > 0) {
    return err.violations[0].message || err.message;
  }
  return err.message || "Error en la operación";
}
