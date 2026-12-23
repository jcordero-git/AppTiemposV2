import { Platform, NativeModules, DeviceEventEmitter } from "react-native";

const EVENT_CAPTURE_READY = "ScreenCapture:onCaptureReady";
const EVENT_STATE_CHANGED = "ScreenCapture:onServiceStateChanged";

const nativeModule =
  Platform.OS === "android" ? NativeModules.ScreenCaptureBubble || null : null;

export const isScreenCaptureSupported = Boolean(
  Platform.OS === "android" && nativeModule,
);

export const DEFAULT_CAPTURE_STATUS = {
  overlayGranted: false,
  notificationsGranted: false,
  bubbleRunning: false,
  paused: false,
  autoHideInApp: true,
  ocrProcessing: false,
};

export async function getScreenCaptureStatus() {
  if (!isScreenCaptureSupported) {
    return { ...DEFAULT_CAPTURE_STATUS };
  }
  try {
    const res = await nativeModule.getStatus();
    return { ...DEFAULT_CAPTURE_STATUS, ...(res || {}) };
  } catch (_e) {
    return { ...DEFAULT_CAPTURE_STATUS };
  }
}

export function requestOverlayPermission() {
  if (!isScreenCaptureSupported) return;
  nativeModule.requestOverlayPermission();
}

export async function requestNotificationPermission() {
  if (!isScreenCaptureSupported) return false;
  try {
    return Boolean(await nativeModule.requestNotificationPermission());
  } catch (_e) {
    return false;
  }
}

export async function startFloatingBubble(options = {}) {
  if (!isScreenCaptureSupported) return false;
  return Boolean(await nativeModule.startBubble(options));
}

export async function stopFloatingBubble() {
  if (!isScreenCaptureSupported) return false;
  return Boolean(await nativeModule.stopBubble());
}

export function updateFloatingBubblePreferences(options = {}) {
  if (!isScreenCaptureSupported) return;
  try {
    nativeModule.updatePreferences(options);
  } catch (_e) {
    // ignore
  }
}

export function triggerOcrCapture() {
  if (!isScreenCaptureSupported) return;
  nativeModule.triggerOcrCapture();
}

export async function consumePendingScreenCapture() {
  if (!isScreenCaptureSupported) return null;
  try {
    return (await nativeModule.consumePendingCapture()) || null;
  } catch (_e) {
    return null;
  }
}

export function subscribeCaptureReady(callback) {
  if (!isScreenCaptureSupported || typeof callback !== "function") {
    return { remove: () => {} };
  }
  return DeviceEventEmitter.addListener(EVENT_CAPTURE_READY, callback);
}

export function subscribeServiceStateChanged(callback) {
  if (!isScreenCaptureSupported || typeof callback !== "function") {
    return { remove: () => {} };
  }
  return DeviceEventEmitter.addListener(EVENT_STATE_CHANGED, callback);
}
