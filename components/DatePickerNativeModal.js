import React, { useState, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
  Animated,
  Easing,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { getServerNow } from "../utils/v2/gamesApiClient";

function DatePickerNativeModalComponent({
  visible,
  value,
  onChange,
  onClose,
  maxDate,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const [selectedDate, setSelectedDate] = useState(
    () => value || getServerNow(),
  );
  const prevVisibleRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onChangeRef.current = onChange;
    onCloseRef.current = onClose;
  }, [onChange, onClose]);

  // Animaciones para iOS bottom sheet
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(340)).current;

  // Sincronizar la fecha inicial ÚNICAMENTE cuando el modal pasa de cerrado a abierto
  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      setSelectedDate(value || getServerNow());
    }
    prevVisibleRef.current = Boolean(visible);
  }, [visible, value]);

  useEffect(() => {
    if (Platform.OS !== "ios") return;

    if (visible) {
      setShowModal(true);
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();

      slideAnim.setValue(340);
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (showModal) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShowModal(false);
      });
    }
  }, [visible]);

  const handleClose = () => {
    if (Platform.OS === "ios") {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShowModal(false);
        onCloseRef.current?.();
      });
    } else {
      onCloseRef.current?.();
    }
  };

  const handleConfirm = () => {
    onChangeRef.current?.(selectedDate);
    handleClose();
  };

  if (!visible && !showModal) return null;

  // En Android: componente directo nativo (el OS maneja su propio dialog de Material Design)
  if (Platform.OS === "android") {
    return (
      <DateTimePicker
        value={selectedDate}
        mode="date"
        display="calendar"
        maximumDate={maxDate || undefined}
        onChange={(event, date) => {
          onCloseRef.current?.();
          if (event?.type !== "dismissed" && date) {
            onChangeRef.current?.(date);
          }
        }}
      />
    );
  }

  // En iOS: Bottom Sheet nativo idéntico a CuentaModal
  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayContainer}>
        {/* Backdrop animado */}
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta Bottom Sheet */}
        <Animated.View
          style={[
            styles.modalCard,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* Barra de arrastre */}
          <View style={styles.handleBar} />

          {/* Encabezado: Ícono + Título + Botón Listo */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: theme.isDarkMode
                      ? theme.accentTint
                      : theme?.secondary || (theme?.primary ? `${theme.primary}18` : "#EFF6FF"),
                  },
                ]}
              >
                <MaterialIcons
                  name="calendar-today"
                  size={18}
                  color={theme.isDarkMode ? theme.accentText : (theme?.primary || "#2563EB")}
                />
              </View>
              <Text style={styles.title}>FECHA</Text>
            </View>

            <View style={styles.headerRight}>
              <TouchableOpacity
                onPress={handleConfirm}
                style={[
                  styles.confirmButton,
                  { backgroundColor: theme?.primary || "#3B82F6" },
                ]}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmText}>Listo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleClose}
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
          </View>

          <View style={styles.divider} />

          {/* Rueda selectora de fecha */}
          <View style={styles.pickerContainer}>
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display="spinner"
              maximumDate={maxDate || undefined}
              textColor={theme.isDarkMode ? theme.colors.text : "#0F172A"}
              onChange={(event, date) => {
                if (date) setSelectedDate(date);
              }}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

// Evitar que re-renders cada segundo del padre (ej. temporizador de cuenta regresiva)
// reinicien la fecha seleccionada mientras el diálogo nativo de Android/iOS está abierto
const DatePickerNativeModal = React.memo(
  DatePickerNativeModalComponent,
  (prevProps, nextProps) => {
    if (prevProps.visible !== nextProps.visible) return false;
    if (nextProps.visible) return true;
    return prevProps.value === nextProps.value;
  },
);

export default DatePickerNativeModal;

const baseStyles = StyleSheet.create({
  overlayContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
  },
  modalCard: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0f172a",
    letterSpacing: 0.3,
  },
  confirmButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  confirmText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 10,
  },
  pickerContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
});
