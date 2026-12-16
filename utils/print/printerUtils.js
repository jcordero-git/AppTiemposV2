// PrinterUtils.js adaptado a react-native-ble-plx para conexión e impresión BLE

import { BleManager, BleErrorCode, LogLevel } from "react-native-ble-plx";
import { Platform, PermissionsAndroid, Alert } from "react-native";
import * as Location from "expo-location";

class PrinterUtils {
  constructor() {
    if (Platform.OS === "web") {
      console.warn("getDeviceList no es compatible con web");
      return null;
    }
    this.manager = new BleManager();
    this.device = null;
    this.serviceUUID = null;
    this.characteristicUUID = null;
    this.deviceId = null;
  }

  createNewManager() {
    this.manager = new BleManager();
    this.manager.setLogLevel(LogLevel.Verbose);
  }

  getDevice() {
    return this.device;
  }

  async initializeBLE() {
    return new Promise((resolve) => {
      const subscription = this.manager.onStateChange((state) => {
        console.log("estado bluetooth", state);
        if (state === "PoweredOn") {
          resolve();
          subscription.remove();
        } else if (state === "PoweredOff") {
          this.onBluetoothPowerOff();
          this.manager.enable().catch((error) => {
            if (error.errorCode === BleErrorCode.BluetoothUnauthorized) {
              this.requestBluetoothPermissions();
            }
          });
        } else if (state === BleErrorCode.BluetoothUnauthorized) {
          this.requestBluetoothPermissions();
        } else {
          console.warn("Unsupported state:", state);
        }
      }, true);
    });
  }

  onBluetoothPowerOff() {
    this.showErrorToast("Bluetooth is turned off");
  }

  requestBluetoothPermissions = async () => {
    if (Platform.OS !== "android") return true;

    if (Platform.Version >= 31) {
      // Android 12+
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      ]);
      return Object.values(granted).every(
        (res) => res === PermissionsAndroid.RESULTS.GRANTED,
      );
    } else {
      // Android 11 o menor
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
  };

  ensureLocationEnabled = async () => {
    const enabled = await Location.hasServicesEnabledAsync();
    if (!enabled) {
      Alert.alert(
        "Ubicación desactivada",
        "Para detectar impresoras, activa la ubicación en los ajustes del dispositivo.",
        [{ text: "OK", style: "cancel" }],
      );
      return false;
    }
    return true;
  };

  async scanDevices(callback) {
    if (Platform.OS === "web") {
      console.warn("getDeviceList no es compatible con web");
      return [];
    }
    await this.requestBluetoothPermissions();

    this.manager.startDeviceScan(null, null, (error, device) => {
      if (error) {
        console.error("Error escaneando:", error);
        return;
      }
      if (device?.name) {
        console.log("Encontrado:", device.name);
        callback(device);
      }
    });

    window.setTimeout(() => this.manager.stopDeviceScan(), 10000);
  }

  async connectToDevice(deviceId) {
    try {
      this.device = await this.manager.connectToDevice(deviceId, {
        autoConnect: false,
      });
      this.deviceId = deviceId;

      await this.device.discoverAllServicesAndCharacteristics();
      const services = await this.manager.servicesForDevice(this.device.id);

      for (const service of services) {
        const characteristics = await service.characteristics();
        for (const c of characteristics) {
          if (c.isWritableWithResponse) {
            this.serviceUUID = service.uuid;
            this.characteristicUUID = c.uuid;
            console.log("Servicio:", this.serviceUUID);
            console.log("Característica:", this.characteristicUUID);
            await new Promise((resolve) => window.setTimeout(resolve, 1000)); // Esperar 1 segundo
            return true;
          }
        }
      }

      console.log("✅ Servicio y característica confirmados.");
      await new Promise((resolve) => window.setTimeout(resolve, 1000)); // Esperar 1 segundo
      return true;
    } catch (err) {
      console.error("🚫 Error en connectToDevice:", err);
      return false;
    }
  }

  async sendInChunks(dataBuffer, defaultChunkSize = 100) {
    try {
      const Device = require("expo-device");
      // Detección de Android 7.1 o inferior
      let isOldAndroid = false;

      if (Platform.OS === "android" && Device.osVersion) {
        const [major, minor] = Device.osVersion.split(".").map(Number);
        if (major < 8 || (major === 7 && minor <= 1)) {
          isOldAndroid = true;
          console.warn(
            "⚠️ Dispositivo con Android 7.1 o menor detectado. Enviando todo el contenido sin fragmentar.",
          );
        }
      }

      const base64Data = dataBuffer.toString("base64");

      if (isOldAndroid) {
        // ENVÍO COMPLETO SIN FRAGMENTAR
        this.device.writeCharacteristicWithoutResponseForService(
          this.serviceUUID,
          this.characteristicUUID,
          base64Data,
        );
        console.log("✅ Impresión completa sin fragmentación.");
      } else {
        // ENVÍO EN FRAGMENTOS
        const chunkSize = defaultChunkSize;
        const delay = 200;
        const totalLength = base64Data.length;

        for (let i = 0; i < totalLength; i += chunkSize) {
          const chunk = base64Data.slice(i, i + chunkSize);

          await this.device.writeCharacteristicWithResponseForService(
            this.serviceUUID,
            this.characteristicUUID,
            chunk,
          );

          await new Promise((resolve) => window.setTimeout(resolve, delay));
        }

        console.log("✅ Impresión completada en fragmentos.");
      }

      await new Promise((resolve) => window.setTimeout(resolve, 1000));
    } catch (error) {
      if (error.message?.includes("timed out")) {
        console.warn(
          "⚠️ BLE timeout después de enviar datos. Probablemente la impresora respondió lento.",
        );
      } else {
        console.error("❌ Error al imprimir:", error);
        throw new Error("Error al imprimir:");
      }
    }
  }

  async printBuffer(dataBuffer) {
    if (!this.device || !this.serviceUUID || !this.characteristicUUID) {
      throw new Error("No hay dispositivo conectado correctamente");
    }

    console.log("entro al print Buffer");
    const base64Data = dataBuffer.toString("base64");
    console.log("base64Data", base64Data);
    try {
      await this.device.writeCharacteristicWithoutResponseForService(
        this.serviceUUID,
        this.characteristicUUID,
        base64Data,
      );
    } catch (err) {
      console.error("Error al imprimir:", err);
    }
  }

  async disconnect() {
    if (this.device) {
      try {
        await this.manager.cancelDeviceConnection(this.device.id);
        await this.device.cancelConnection();
        this.device = null;
        this.deviceId = null;
      } catch (_err) {
        console.log("device disconected - disconect");
      }
    }
  }

  async isConnected(deviceId) {
    try {
      const device = await this.manager.devices([deviceId]);
      if (device.length > 0) {
        return await device[0].isConnected();
      }
    } catch (e) {
      console.warn("Error al verificar conexión:", e);
    }
    return false;
  }

  async safePrint(dataBuffer) {
    try {
      if (!this.device || !(await this.device.isConnected())) {
        console.log("❗ Dispositivo no conectado, reconectando...");
        if (this.deviceId) {
          await this.connectToDevice(this.deviceId);
        } else {
          throw new Error("No se conoce el deviceId para reconectar.");
        }
      }

      await this.sendInChunks(dataBuffer);
    } catch (err) {
      console.error("❌ Error al imprimir:", err);
      throw new Error("Error al imprimir");
    }
  }
}

export default new PrinterUtils();
