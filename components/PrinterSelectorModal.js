import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
  Alert,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import PrinterUtils from "../utils/print/printerUtils";
import { useSnackbar } from "../context/SnackbarContext"; // Ajusta el path

export default function PrinterSelectorModal({ visible, onClose, onSelect }) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const [printerItems, setPrinterItems] = useState([]);
  const scanningRef = useRef(false);
  const { showSnackbar, showConfirm } = useSnackbar();
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode
    ? theme.accentTint
    : `${primaryColor}18`;

  useEffect(() => {
    if (Platform.OS !== "web" && visible) {
      startScan();
    } else {
      stopScan();
      setPrinterItems([]);
    }
    return () => {
      stopScan();
    };
  }, [visible]);

  // const startScan = async () => {
  //   if (scanningRef.current) return; // evitar escaneo múltiple
  //   scanningRef.current = true;
  //   setPrinterItems([]);

  //   try {
  //     await PrinterUtils.requestBluetoothPermissions();

  //     // Escanea y agrega dispositivos según se detecten
  //     PrinterUtils.manager.startDeviceScan(null, null, (error, device) => {
  //       if (error) {
  //         console.error("Error escaneando:", error);
  //         scanningRef.current = false;
  //         return;
  //       }
  //       if (device?.name) {
  //         setPrinterItems((prev) => {
  //           // Evitar duplicados
  //           if (prev.find((d) => d.id === device.id)) return prev;
  //           return [...prev, device];
  //         });
  //       }
  //     });

  //     // Detener escaneo tras 10 segundos
  //     window.setTimeout(() => {
  //       stopScan();
  //     }, 10000);
  //   } catch (err) {
  //     console.error("Permisos denegados o error:", err);
  //     scanningRef.current = false;
  //   }
  // };

  const startScan = async () => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setPrinterItems([]);

    try {
      const permissionsOk = await PrinterUtils.requestBluetoothPermissions();
      if (!permissionsOk) {
        // Alert.alert(
        //   "Permisos requeridos",
        //   "Debes conceder permisos de Bluetooth y ubicación.",
        // );
        showSnackbar("Debes conceder permisos de Bluetooth y ubicación.", 2);
        scanningRef.current = false;
        return;
      }

      const locationOk = await PrinterUtils.ensureLocationEnabled();
      if (!locationOk) {
        scanningRef.current = false;
        onClose();
        return;
      }

      PrinterUtils.manager.startDeviceScan(
        [], // Filtro vacío: mejor compatibilidad en Huawei
        { allowDuplicates: false },
        (error, device) => {
          if (error) {
            console.error("Error escaneando:", error);
            showSnackbar("Verifique que el Bluetooth está encendido.", 3);
            onClose();
            scanningRef.current = false;
            return;
          }
          if (device?.name) {
            setPrinterItems((prev) => {
              if (prev.find((d) => d.id === device.id)) return prev;
              return [...prev, device];
            });
          }
        },
      );

      // Detener escaneo después de 20 segundos
      window.setTimeout(() => {
        stopScan();
      }, 20000);
    } catch (err) {
      console.error("Error en escaneo:", err);
      scanningRef.current = false;
    }
  };

  const stopScan = () => {
    if (scanningRef.current) {
      PrinterUtils.manager.stopDeviceScan();
      scanningRef.current = false;
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        stopScan();
        onClose();
      }}
    >
      <Pressable
        style={[
          styles.overlay,
          isWeb ? styles.overlayWeb : styles.overlayMobile,
        ]}
        onPress={() => {
          stopScan();
          onClose();
        }}
      >
        <Pressable
          style={[
            styles.modal,
            isWeb ? styles.modalWeb : styles.modalMobile,
          ]}
          onPress={() => {}}
        >
          {!isWeb && <View style={styles.handleBar} />}

          <View style={styles.headerRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                <MaterialIcons name="bluetooth-searching" size={20} color={accentColor} />
              </View>
              <Text style={styles.title}>IMPRESORAS DISPONIBLES</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                stopScan();
                onClose();
              }}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons
                name="close"
                size={18}
                color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
              />
            </TouchableOpacity>
          </View>

          <FlatList
            data={printerItems}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.item}
                onPress={() => {
                  stopScan();
                  onSelect(item);
                  onClose();
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <MaterialIcons
                    name="print"
                    size={20}
                    color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                  />
                  <View>
                    <Text style={styles.itemName}>
                      {item.name || "Impresora sin nombre"}
                    </Text>
                    <Text style={styles.itemId}>{item.id}</Text>
                  </View>
                </View>
                <MaterialIcons
                  name="chevron-right"
                  size={20}
                  color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
                />
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <View style={{ paddingVertical: 24, alignItems: "center" }}>
                {scanningRef.current ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <ActivityIndicator size="small" color={accentColor} />
                    <Text
                      style={{
                        color: theme.isDarkMode ? theme.colors.textSecondary : "#64748B",
                        fontSize: 14,
                      }}
                    >
                      Buscando impresoras cercanas...
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={{
                      color: theme.isDarkMode ? theme.colors.textMuted : "#94A3B8",
                      fontSize: 14,
                    }}
                  >
                    No se encontraron impresoras
                  </Text>
                )}
              </View>
            }
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  overlayWeb: {
    justifyContent: "center",
    alignItems: "center",
  },
  overlayMobile: {
    justifyContent: "flex-end",
    alignItems: "center",
  },
  modal: {
    backgroundColor: "#fff",
    padding: 16,
    maxHeight: "75%",
  },
  modalWeb: {
    width: 400,
    maxWidth: "92%",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
  modalMobile: {
    width: "100%",
    maxWidth: 480,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingBottom: Platform.OS === "ios" ? 36 : 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 10,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  item: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  itemName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1E293B",
  },
  itemId: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
});
