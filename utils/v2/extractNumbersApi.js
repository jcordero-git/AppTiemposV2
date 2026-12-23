/* global AbortController, setTimeout, clearTimeout */
import { resolveBackendUrl } from "./gamesApiClient";
import { convertNumero } from "../numeroUtils";

const SCREEN_UI_NOISE_EXACT = new Set([
  "hoy",
  "ayer",
  "today",
  "yesterday",
  "en línea",
  "en linea",
  "online",
  "escribiendo...",
  "typing...",
  "reenviado",
  "reenviado muchas veces",
  "forwarded",
  "editado",
  "edited",
  "mensaje",
  "message",
  "escribe un mensaje",
  "escribir mensaje",
  "whatsapp",
  "chats",
  "estados",
  "llamadas",
  "buscar",
  "apk",
  "pdf",
  "foto",
  "imagen",
  "sticker",
  "audio",
  "video",
  "documento",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "lunes",
  "martes",
  "miércoles",
  "miercoles",
  "jueves",
  "viernes",
  "sábado",
  "sabado",
  "domingo",
]);

const TIME_ONLY_LINE = /^\s*\d{1,2}:\d{2}(?:\s?[ap]\.?\s?m\.?)?(?:\s*[v✓✔!•|]+)?\s*$/i;
const STATUS_BAR_LINE = /^\s*\d{1,2}:\d{2}\s+\d{1,3}%?\s*$/;
const FILE_META_LINE = /^\s*(?:apk\s+)?[\w.-]+\.(?:apk|pdf|jpg|jpeg|png|mp4|zip)\s*$|^\s*\d+(?:[.,]\d+)?\s*(?:kb|mb|gb)\b.*$/i;
const URL_LINE = /^\s*https?:\/\/\S+\s*$/i;
const INLINE_TIMESTAMP_REGEX =
  /\[\s*\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s*\d{1,2}:\d{2}(?:\s?[ap]\.?\s?m\.?)?\s*\]|\b\d{1,2}:\d{2}(?:\s?[ap]\.?\s?m\.?)?(?!\w)/gi;

/**
 * Limpia ruido obvio de la interfaz de pantalla (barra de estado, nombres de archivo,
 * timestamps, URLs y etiquetas de WhatsApp) antes de enviar texto OCR a /api/ai/extract-numbers.
 */
export function sanitizeOcrTextForAi(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/\u200e|\u200f|\u202a|\u202c/g, "").trim())
    .filter(Boolean);

  const cleanedLines = [];
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (SCREEN_UI_NOISE_EXACT.has(lower)) continue;
    if (TIME_ONLY_LINE.test(line)) continue;
    if (STATUS_BAR_LINE.test(line)) continue;
    if (FILE_META_LINE.test(line)) continue;
    if (URL_LINE.test(line)) continue;

    const withoutTs = line.replace(INLINE_TIMESTAMP_REGEX, " ").replace(/\s+/g, " ").trim();
    if (!withoutTs) continue;
    if (SCREEN_UI_NOISE_EXACT.has(withoutTs.toLowerCase())) continue;

    cleanedLines.push(withoutTs);
  }

  return cleanedLines.join("\n").trim();
}

/**
 * Convierte la respuesta cruda [{ numero, monto }] de /api/ai/extract-numbers
 * al arreglo de jugadas esperado por handleAddPlay en VentaV2Screen.
 */
export function mapAiExtractedItemsToPlays(items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const plays = [];
  for (const item of items) {
    const numInt = parseInt(`${item?.numero}`, 10);
    const amtInt = parseInt(`${item?.monto}`, 10);
    if (isNaN(numInt) || numInt < 0 || numInt > 99) continue;
    if (isNaN(amtInt) || amtInt <= 0) continue;

    const revRaw = item?.reventado ?? item?.montoReventado ?? item?.reventadosAmount;
    const revInt = revRaw !== undefined && revRaw !== null ? parseInt(`${revRaw}`, 10) : 0;

    plays.push({
      betType: "EXACTO",
      selection: convertNumero(numInt),
      amount: amtInt,
      reventadosAmount: !isNaN(revInt) && revInt > 0 ? revInt : 0,
      galloTapado: false,
    });
  }
  return plays;
}

/**
 * Reutiliza el endpoint existente POST /api/ai/extract-numbers para extraer
 * números y montos de un mensaje de texto o captura OCR.
 */
export async function extractNumbersWithAi({
  message,
  userData,
  logout,
  showSnackbar,
  sanitizeForScreenCapture = false,
  silentErrors = false,
}) {
  const backendUrl = resolveBackendUrl(userData);
  if (!backendUrl) {
    if (!silentErrors && showSnackbar) {
      showSnackbar("No se encontró la URL del servidor.", 3);
    }
    return { ok: false, items: null, plays: [], errorMessage: "URL no encontrada" };
  }

  if (!userData?.token) {
    if (!silentErrors && showSnackbar) {
      showSnackbar("⚠️ Sesión no válida.", 3);
    }
    if (logout) logout();
    return { ok: false, items: null, plays: [], unauthorized: true };
  }

  const preparedMessage = sanitizeForScreenCapture
    ? sanitizeOcrTextForAi(message)
    : String(message || "").trim();

  if (!preparedMessage) {
    return { ok: true, items: [], plays: [] };
  }

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch (_e) {
          // ignore
        }
      }, 15000)
    : null;

  try {
    const response = await fetch(
      `${backendUrl}/api/ai/extract-numbers?token=${userData.token}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ message: preparedMessage }),
        ...(controller ? { signal: controller.signal } : {}),
      },
    );
    if (timeoutId) clearTimeout(timeoutId);

    const data = await response.json();
    if (response.status === 401 || response.status === 403) {
      if (!silentErrors && showSnackbar) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
      }
      if (logout) logout();
      return { ok: false, items: null, plays: [], unauthorized: true };
    }

    if (data?.success === false) {
      const msg =
        data?.message || "Error al extraer los números y montos del mensaje.";
      if (!silentErrors && showSnackbar) {
        showSnackbar(msg, 3);
      }
      return { ok: false, items: null, plays: [], errorMessage: msg };
    }

    if (response.ok && data && Object.keys(data).length > 0) {
      const items = Array.isArray(data.data) ? data.data : [];
      const plays = mapAiExtractedItemsToPlays(items);
      return { ok: true, items, plays };
    }

    if (!silentErrors && showSnackbar) {
      showSnackbar("Error al extraer los números y montos del mensaje.", 3);
    }
    return {
      ok: false,
      items: null,
      plays: [],
      errorMessage: "Respuesta inválida del servidor",
    };
  } catch (error) {
    if (timeoutId) clearTimeout(timeoutId);
    console.error("error al extraer los numeros y montos del mensaje.", error);
    const isAbort = error?.name === "AbortError";
    const errMsg = isAbort
      ? "Tiempo de espera agotado al consultar la extracción."
      : error?.message || "Error de conexión";
    if (!silentErrors && showSnackbar) {
      showSnackbar(
        isAbort
          ? errMsg
          : "Error al extraer los números y montos del mensaje.",
        3,
      );
    }
    return {
      ok: false,
      items: null,
      plays: [],
      errorMessage: errMsg,
    };
  }
}
