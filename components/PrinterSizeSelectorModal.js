import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  FlatList,
  useWindowDimensions,
  Platform,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../context/ThemeContext";

const printerSizes = ["58", "80"];

// Columnas de texto (Fuente A) que caben en cada ancho de papel
const PAPER_COLUMNS = { 58: 32, 80: 48 };

export default function PrinterSizeSelectorModal({
  visible,
  onClose,
  onSelect,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { width } = useWindowDimensions();
  const isWeb = width > 710;
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode
    ? theme.accentTint
    : `${primaryColor}18`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[
          styles.overlay,
          isWeb ? styles.overlayWeb : styles.overlayMobile,
        ]}
        onPress={onClose}
      >
        <Pressable
          style={[styles.modal, isWeb ? styles.modalWeb : styles.modalMobile]}
          onPress={() => {}}
        >
          {!isWeb && <View style={styles.handleBar} />}

          <View style={styles.headerRow}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                <MaterialIcons name="print" size={20} color={accentColor} />
              </View>
              <Text style={styles.title}>TAMAÑO DE PAPEL</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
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
            data={printerSizes}
            keyExtractor={(item) => item}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.item}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <MaterialIcons
                    name="receipt"
                    size={18}
                    color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                  />
                  <Text style={styles.itemText}>{item} mm</Text>
                  <Text style={styles.itemHint}>
                    {PAPER_COLUMNS[item]} caracteres por línea
                  </Text>
                </View>
                <MaterialIcons
                  name="chevron-right"
                  size={20}
                  color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
                />
              </TouchableOpacity>
            )}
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
  },
  modalWeb: {
    width: 360,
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
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  itemHint: {
    fontSize: 12,
    color: "#94A3B8",
  },
  itemText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#334155",
  },
});
