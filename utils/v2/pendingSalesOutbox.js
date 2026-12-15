import AsyncStorage from "@react-native-async-storage/async-storage";

const OUTBOX_STORAGE_KEY = "@v2_pending_sales_outbox";

export function generateUuidV4() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function getOutboxItems() {
  try {
    const raw = await AsyncStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn("Error leyendo outbox V2:", e);
    return [];
  }
}

export async function saveOutboxItem({ clientRef, body, sorteoId }) {
  try {
    const items = await getOutboxItems();
    const filtered = items.filter((item) => item.clientRef !== clientRef);
    const next = [
      ...filtered,
      {
        clientRef,
        body,
        sorteoId,
        createdAt: new Date().toISOString(),
      },
    ];
    await AsyncStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(next));
    return clientRef;
  } catch (e) {
    console.warn("Error guardando en outbox V2:", e);
    return clientRef;
  }
}

export async function removeOutboxItem(clientRef) {
  if (!clientRef) return;
  try {
    const items = await getOutboxItems();
    const next = items.filter((item) => item.clientRef !== clientRef);
    await AsyncStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(next));
  } catch (e) {
    console.warn("Error removiendo de outbox V2:", e);
  }
}

export async function clearOutbox() {
  try {
    await AsyncStorage.removeItem(OUTBOX_STORAGE_KEY);
  } catch (e) {
    console.warn("Error limpiando outbox V2:", e);
  }
}
