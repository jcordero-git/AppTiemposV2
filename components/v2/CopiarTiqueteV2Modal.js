import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  ActivityIndicator,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import {
  isDrawOpen,
  filterOpenDraws,
  useV2Catalog,
} from "../../context/V2CatalogContext";
import { getServerNow } from "../../utils/v2/gamesApiClient";
import DatePickerWeb from "../DatePickerWeb";
import DatePickerNativeModal from "../DatePickerNativeModal";

function formatClosesAtHour(closesAtIso) {
  if (!closesAtIso) return "Sin hora";
  const dt = new Date(closesAtIso);
  if (Number.isNaN(dt.getTime())) return String(closesAtIso);
  const h = dt.getHours();
  const m = String(dt.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${ampm}`;
}

function toDateString(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateDisplay(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return "";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function resolveDrawDay(draw) {
  if (draw?.drawDay && typeof draw.drawDay === "string") {
    const match = draw.drawDay.match(/\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }
  if (draw?.closesAt) {
    const d = new Date(draw.closesAt);
    if (!Number.isNaN(d.getTime())) {
      return toDateString(d);
    }
  }
  return toDateString(getServerNow());
}

export default function CopiarTiqueteV2Modal({
  visible,
  onClose,
  ticketInfo,
  sorteos: sorteosProp = [],
  initialSorteo = null,
  initialDate = null,
  initialDrawIds = [],
  onConfirmCopy,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const {
    sorteos: contextSorteos = [],
    apiCall,
    refreshCatalog,
  } = useV2Catalog() || {};

  const allSorteos =
    Array.isArray(sorteosProp) && sorteosProp.length > 0
      ? sorteosProp
      : contextSorteos;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const dialogTop = Platform.OS === "web" ? 74 : 42;
  const webDialogMaxHeight =
    Platform.OS === "web" ? Math.max(height - 96, 360) : Math.max(height - 56, 320);

  const [targetDate, setTargetDate] = useState(() => getServerNow());
  const [showNativeDatePicker, setShowNativeDatePicker] = useState(false);
  const [targetSorteoId, setTargetSorteoId] = useState(null);
  const [selectedDrawIds, setSelectedDrawIds] = useState([]);
  const [fetchedDayDraws, setFetchedDayDraws] = useState([]);
  const [loadingDraws, setLoadingDraws] = useState(false);
  const preferredInitialDrawIdRef = useRef(null);

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-380)).current;

  const targetDateStr = useMemo(() => toDateString(targetDate), [targetDate]);

  // Filtrar sorteos compatibles por tipo de juego
  const targetGameType =
    ticketInfo?.gameType || initialSorteo?.gameType || "TIEMPOS_V2";

  // Determinar si un sorteo tiene ediciones abiertas en targetDateStr según upcomingDraws
  const hasOpenDrawsOnDate = (sorteoObj, dateStr) => {
    if (!sorteoObj || !Array.isArray(sorteoObj.upcomingDraws)) return false;
    return sorteoObj.upcomingDraws.some(
      (d) => resolveDrawDay(d) === dateStr && isDrawOpen(d),
    );
  };

  const compatibleSorteos = useMemo(() => {
    const list = allSorteos.filter(
      (s) => (s.gameType || "TIEMPOS_V2") === targetGameType,
    );
    const base = list.length > 0 ? list : allSorteos;
    return [...base].sort((a, b) => {
      const openA = hasOpenDrawsOnDate(a, targetDateStr) ? 1 : 0;
      const openB = hasOpenDrawsOnDate(b, targetDateStr) ? 1 : 0;
      if (openA !== openB) return openB - openA;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }, [allSorteos, targetGameType, targetDateStr]);

  // Inicializar fecha destino y sorteo destino al abrir el modal:
  // - Para captura de pantalla (isScreenCapture): respeta fecha (>= hoy), sorteo y edición activos en VentaV2Screen.
  // - Para copiar/precargar tiquete: mantiene el comportamiento existente (fecha = hoy y primer sorteo compatible abierto hoy).
  useEffect(() => {
    if (!visible) return;
    if (refreshCatalog) {
      refreshCatalog(false);
    }
    const todayDate = getServerNow();
    const todayDateStr = toDateString(todayDate);

    const list = allSorteos.filter(
      (s) => (s.gameType || "TIEMPOS_V2") === targetGameType,
    );
    const pool = list.length > 0 ? list : allSorteos;

    const sourceSorteo = pool.find(
      (s) => String(s.id) === String(ticketInfo?.sourceSorteoId),
    );
    const activeSorteo = pool.find(
      (s) => String(s.id) === String(initialSorteo?.id),
    );

    if (ticketInfo?.isScreenCapture) {
      const initialDateStr = toDateString(initialDate);
      const useInitialDate =
        Boolean(initialDateStr) && initialDateStr >= todayDateStr;
      const chosenDate = useInitialDate ? initialDate : todayDate;
      const chosenDateStr = useInitialDate ? initialDateStr : todayDateStr;
      setTargetDate(chosenDate);

      const firstOpenOnChosen = pool.find((s) =>
        hasOpenDrawsOnDate(s, chosenDateStr),
      );
      const chosenSorteo =
        sourceSorteo || activeSorteo || firstOpenOnChosen || pool[0] || null;
      setTargetSorteoId(chosenSorteo?.id ?? null);

      const firstInitialDraw =
        Array.isArray(initialDrawIds) && initialDrawIds.length > 0
          ? initialDrawIds[0]
          : null;
      preferredInitialDrawIdRef.current =
        firstInitialDraw !== null && firstInitialDraw !== undefined
          ? String(firstInitialDraw)
          : null;
      setSelectedDrawIds(
        firstInitialDraw !== null && firstInitialDraw !== undefined
          ? [firstInitialDraw]
          : [],
      );
      return;
    }

    preferredInitialDrawIdRef.current = null;
    setTargetDate(todayDate);

    const firstOpenCompatible = pool.find((s) =>
      hasOpenDrawsOnDate(s, todayDateStr),
    );

    let chosen = null;
    if (sourceSorteo && hasOpenDrawsOnDate(sourceSorteo, todayDateStr)) {
      chosen = sourceSorteo;
    } else if (activeSorteo && hasOpenDrawsOnDate(activeSorteo, todayDateStr)) {
      chosen = activeSorteo;
    } else if (firstOpenCompatible) {
      chosen = firstOpenCompatible;
    } else {
      chosen = sourceSorteo || activeSorteo || pool[0] || null;
    }

    setTargetSorteoId(chosen?.id ?? null);
  }, [visible, ticketInfo?.sourceSorteoId, ticketInfo?.isScreenCapture]);

  const selectedTargetSorteo = useMemo(() => {
    return (
      compatibleSorteos.find((s) => String(s.id) === String(targetSorteoId)) ||
      compatibleSorteos[0] ||
      null
    );
  }, [compatibleSorteos, targetSorteoId]);

  // Consultar ediciones (/draws) para el sorteo y fecha seleccionados
  useEffect(() => {
    let active = true;
    if (!visible || !selectedTargetSorteo?.id || !targetDateStr || !apiCall) {
      setFetchedDayDraws([]);
      setLoadingDraws(false);
      return;
    }
    setLoadingDraws(true);
    apiCall({
      path: "/draws",
      query: { drawDay: targetDateStr, sorteoId: selectedTargetSorteo.id },
      silent: true,
    })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data?.draws) ? res.data.draws : [];
        setFetchedDayDraws(list);
      })
      .catch(() => {
        if (active) setFetchedDayDraws([]);
      })
      .finally(() => {
        if (active) setLoadingDraws(false);
      });

    return () => {
      active = false;
    };
  }, [visible, selectedTargetSorteo?.id, targetDateStr, apiCall]);

  // Combinar todos los draws del día para targetDateStr
  const allDrawsForTarget = useMemo(() => {
    if (!selectedTargetSorteo || !targetDateStr) return [];
    const map = new Map();
    (fetchedDayDraws || []).forEach((d) => {
      if (d && d.id && resolveDrawDay(d) === targetDateStr) {
        map.set(d.id, { ...d });
      }
    });
    (selectedTargetSorteo.upcomingDraws || []).forEach((d) => {
      if (d && d.id && resolveDrawDay(d) === targetDateStr) {
        const existing = map.get(d.id);
        map.set(d.id, existing ? { ...existing, ...d } : { ...d });
      }
    });
    return Array.from(map.values());
  }, [selectedTargetSorteo, targetDateStr, fetchedDayDraws]);

  // Filtrar solo las ediciones abiertas de targetDateStr
  const openDrawsForTarget = useMemo(() => {
    return filterOpenDraws(allDrawsForTarget);
  }, [allDrawsForTarget]);

  // Pre-seleccionar automáticamente una única edición abierta disponible
  // (priorizando la edición activa de VentaV2Screen cuando proviene de captura)
  useEffect(() => {
    if (!visible) return;
    if (openDrawsForTarget.length > 0) {
      const preferredId = preferredInitialDrawIdRef.current;
      if (preferredId) {
        const matchedPreferred = openDrawsForTarget.find(
          (d) => String(d.id) === preferredId,
        );
        if (matchedPreferred) {
          setSelectedDrawIds([matchedPreferred.id]);
          return;
        }
      }
      setSelectedDrawIds((prev) => {
        const validPrev = (prev || []).filter((id) =>
          openDrawsForTarget.some((d) => String(d.id) === String(id)),
        );
        if (validPrev.length > 0) return [validPrev[0]];
        return [openDrawsForTarget[0].id];
      });
    } else {
      setSelectedDrawIds([]);
    }
  }, [visible, openDrawsForTarget]);

  // Animación de entrada/salida en móvil
  useEffect(() => {
    if (visible) {
      setShowModal(true);
      if (!isWeb) {
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        slideAnim.setValue(-380);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showModal && !isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -400,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
      });
    } else {
      setShowModal(false);
    }
  }, [visible, isWeb]);

  const handleClose = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -400,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
        onClose?.();
      });
    } else {
      setShowModal(false);
      onClose?.();
    }
  };

  const selectSingleDraw = (drawId) => {
    preferredInitialDrawIdRef.current = null;
    setSelectedDrawIds([drawId]);
  };

  const handleDateChange = (newDate) => {
    if (!newDate) return;
    preferredInitialDrawIdRef.current = null;
    setTargetDate(newDate);
  };

  const canConfirm =
    Boolean(selectedTargetSorteo) &&
    selectedDrawIds.length === 1 &&
    openDrawsForTarget.length > 0 &&
    !loadingDraws;

  const handleConfirm = () => {
    if (!canConfirm || !onConfirmCopy) return;
    const chosenDraw = openDrawsForTarget.find(
      (d) => String(d.id) === String(selectedDrawIds[0]),
    );
    if (!chosenDraw) return;

    onConfirmCopy({
      targetSorteo: selectedTargetSorteo,
      targetDate,
      targetDrawIds: [chosenDraw.id],
      targetDraws: [chosenDraw],
      allTargetDayDraws: allDrawsForTarget,
      ticketInfo,
    });
  };

  const isScreenCapture = Boolean(ticketInfo?.isScreenCapture);
  const titleText = isScreenCapture
    ? "REGISTRAR JUGADAS EN..."
    : ticketInfo?.isPrecargar
      ? "PRECARGAR TIQUETE A..."
      : "COPIAR TIQUETE A...";
  const actionIconName = isScreenCapture ? "document-scanner" : "content-copy";
  const confirmLabelWeb = isScreenCapture
    ? "REGISTRAR JUGADAS"
    : "COPIAR JUGADAS";
  const confirmLabelMobile = isScreenCapture
    ? "Registrar Jugadas"
    : "Copiar Jugadas";

  const extractedPlaysList = useMemo(
    () => (Array.isArray(ticketInfo?.playsToCopy) ? ticketInfo.playsToCopy : []),
    [ticketInfo?.playsToCopy],
  );
  const extractedTotalAmount = useMemo(
    () =>
      extractedPlaysList.reduce(
        (sum, p) =>
          sum +
          Number(p?.amount || 0) +
          Number(p?.reventadosAmount || 0) +
          Number(p?.megaAmount || 0),
        0,
      ),
    [extractedPlaysList],
  );

  const renderBodyContent = () => (
    <ScrollView
      style={{ maxHeight: isWeb ? webDialogMaxHeight - 135 : height * 0.68 }}
      contentContainerStyle={styles.bodyContainer}
      showsVerticalScrollIndicator={true}
      keyboardShouldPersistTaps="handled"
    >
      {/* Resumen del tiquete origen / jugadas extraídas */}
      {ticketInfo && (
        <View style={styles.summaryBanner}>
          <MaterialIcons name={actionIconName} size={18} color={accentColor} />
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle} numberOfLines={1}>
              {isScreenCapture
                ? "Jugadas extraídas de pantalla"
                : ticketInfo.code
                  ? `Tiquete ${ticketInfo.code}`
                  : "Tiquete seleccionado"}
              {ticketInfo.clientName ? ` • ${ticketInfo.clientName}` : ""}
            </Text>
            <Text style={styles.summarySub}>
              {ticketInfo.playsCount || extractedPlaysList.length}{" "}
              {isScreenCapture
                ? `jugada(s) · Total ₡${extractedTotalAmount.toLocaleString("en-US")}`
                : "jugada(s) lista(s) para copiar"}
            </Text>
            {isScreenCapture && extractedPlaysList.length > 0 && (
              <View style={styles.extractedChipsRow}>
                {extractedPlaysList.slice(0, 10).map((p, idx) => (
                  <View key={`${p.selection}_${idx}`} style={styles.extractedChip}>
                    <Text style={styles.extractedChipNum}>#{p.selection}</Text>
                    <Text style={styles.extractedChipAmt}>
                      ₡{Number(p.amount || 0).toLocaleString("en-US")}
                      {Number(p.reventadosAmount || 0) > 0
                        ? ` +R${Number(p.reventadosAmount)}`
                        : ""}
                    </Text>
                  </View>
                ))}
                {extractedPlaysList.length > 10 && (
                  <View style={styles.extractedChip}>
                    <Text style={styles.extractedChipAmt}>
                      +{extractedPlaysList.length - 10} más
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      )}

      {/* 1. Selector de Fecha */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>1. FECHA DESTINO</Text>
        {Platform.OS === "web" ? (
          <DatePickerWeb
            value={targetDate}
            label=""
            isDropdown={true}
            leftPosition={false}
            onChange={handleDateChange}
          />
        ) : (
          <Pressable
            style={styles.dateSelectorBtn}
            onPress={() => setShowNativeDatePicker(true)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.dateSelectorValue}>
                {formatDateDisplay(targetDate)}
              </Text>
            </View>
            <MaterialIcons
              name="calendar-today"
              size={18}
              color={theme.isDarkMode ? theme.colors.icon : "#475569"}
            />
          </Pressable>
        )}
      </View>

      {/* 2. Selector de Sorteo (Chips en varias filas, ordenados y con mismo ancho) */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>2. SORTEO DESTINO</Text>
        <View style={styles.sorteosGridContainer}>
          {compatibleSorteos.map((s) => {
            const isSelected = String(s.id) === String(selectedTargetSorteo?.id);
            const isOpenOnDay = hasOpenDrawsOnDate(s, targetDateStr);
            return (
              <TouchableOpacity
                key={s.id}
                activeOpacity={0.75}
                onPress={() => {
                  preferredInitialDrawIdRef.current = null;
                  setTargetSorteoId(s.id);
                }}
                style={[
                  styles.sorteoChip,
                  isSelected && {
                    backgroundColor: primaryColor,
                    borderColor: theme.isDarkMode
                      ? theme.colors.borderStrong
                      : primaryColor,
                  },
                  !isOpenOnDay && !isSelected && styles.sorteoChipClosed,
                ]}
              >
                <Text
                  style={[
                    styles.sorteoChipName,
                    isSelected && { color: "#FFFFFF" },
                    !isOpenOnDay &&
                      !isSelected && {
                        color: theme.isDarkMode
                          ? theme.colors.textMuted
                          : "#64748B",
                      },
                  ]}
                  numberOfLines={1}
                >
                  {s.name}
                </Text>
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: isOpenOnDay
                        ? isSelected
                          ? "#A7F3D0"
                          : "#10B981"
                        : "#94A3B8",
                    },
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 3. Selector de Edición */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>
          3. EDICIÓN ABIERTA ({selectedTargetSorteo?.name || "Sorteo"})
        </Text>
        {loadingDraws ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator size="small" color={accentColor} />
            <Text style={styles.emptyBoxText}>
              Consultando ediciones disponibles...
            </Text>
          </View>
        ) : openDrawsForTarget.length === 0 ? (
          <View style={styles.emptyBoxWarning}>
            <MaterialIcons
              name="event-busy"
              size={22}
              color={theme.isDarkMode ? "#FBBF24" : "#B45309"}
            />
            <Text style={styles.emptyBoxWarningText}>
              No hay ediciones abiertas para{" "}
              {selectedTargetSorteo?.name || "este sorteo"} en la fecha{" "}
              {formatDateDisplay(targetDate)}. Seleccione otro sorteo o fecha.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {openDrawsForTarget.map((d) => {
              const isSelected = selectedDrawIds.some(
                (id) => String(id) === String(d.id),
              );
              const label = d.label || formatClosesAtHour(d.closesAt);
              const closeHour = formatClosesAtHour(d.closesAt);
              return (
                <TouchableOpacity
                  key={d.id}
                  activeOpacity={0.75}
                  onPress={() => selectSingleDraw(d.id)}
                  style={[
                    styles.drawRowCard,
                    isSelected && {
                      borderColor: theme.isDarkMode
                        ? theme.colors.borderStrong
                        : primaryColor,
                      backgroundColor: theme.isDarkMode
                        ? theme.accentTint
                        : `${primaryColor}10`,
                    },
                  ]}
                >
                  <MaterialIcons
                    name={
                      isSelected
                        ? "radio-button-checked"
                        : "radio-button-unchecked"
                    }
                    size={22}
                    color={
                      isSelected
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.textMuted
                          : "#94A3B8"
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.drawRowTitle,
                        isSelected && {
                          color: accentColor,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      {label}
                    </Text>
                    <Text style={styles.drawRowSub}>
                      Cierra: {closeHour} • Fecha:{" "}
                      {formatDateDisplay(targetDate)}
                    </Text>
                  </View>
                  <View style={styles.openPill}>
                    <Text style={styles.openPillText}>Abierto</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {Platform.OS !== "web" && (
        <DatePickerNativeModal
          visible={showNativeDatePicker}
          value={targetDate}
          onClose={() => setShowNativeDatePicker(false)}
          onChange={handleDateChange}
        />
      )}
    </ScrollView>
  );

  // Versión Web (Arriba a la derecha, misma posición que Jugadas Rápidas)
  if (isWeb) {
    if (!visible) return null;
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <Dialog
          visible={visible}
          onDismiss={onClose}
          style={[
            styles.dialogWebBase,
            theme.isDarkMode && {
              borderWidth: 1,
              borderColor: theme.colors.border,
            },
            {
              position: "absolute",
              right: 0,
              top: dialogTop,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              width: 420,
              maxHeight: webDialogMaxHeight,
              elevation: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content style={{ paddingBottom: 4 }}>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
                >
                  <MaterialIcons
                    name={actionIconName}
                    size={20}
                    color={accentColor}
                  />
                </View>
                <Text style={styles.webTitle}>{titleText}</Text>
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

            {renderBodyContent()}
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              mode="contained"
              buttonColor={
                canConfirm
                  ? theme.isDarkMode
                    ? "#2B2B34"
                    : "#0F172A"
                  : theme.isDarkMode
                    ? theme.colors.surfaceMuted
                    : "#CBD5E1"
              }
              textColor={
                canConfirm
                  ? "#FFFFFF"
                  : theme.isDarkMode
                    ? theme.colors.textMuted
                    : "#64748B"
              }
              style={{ borderRadius: 8, marginBottom: 10 }}
              onPress={handleConfirm}
              disabled={!canConfirm}
            >
              {confirmLabelWeb}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Modal>
    );
  }

  if (!visible && !showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayMobileContainer}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* Encabezado */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons
                  name={actionIconName}
                  size={18}
                  color={accentColor}
                />
              </View>
              <Text style={styles.mobileTitle}>{titleText}</Text>
            </View>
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

          <View style={styles.divider} />

          {renderBodyContent()}

          {/* Botones de Acción */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={[
                styles.confirmBtn,
                {
                  backgroundColor: canConfirm
                    ? theme.isDarkMode
                      ? "#2B2B34"
                      : "#0F172A"
                    : theme.isDarkMode
                      ? theme.colors.surfaceMuted
                      : "#CBD5E1",
                },
              ]}
              disabled={!canConfirm}
              onPress={handleConfirm}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name={actionIconName}
                size={16}
                color={
                  canConfirm
                    ? "#FFFFFF"
                    : theme.isDarkMode
                      ? theme.colors.textMuted
                      : "#64748B"
                }
              />
              <Text
                style={[
                  styles.confirmBtnText,
                  !canConfirm && {
                    color: theme.isDarkMode
                      ? theme.colors.textMuted
                      : "#64748B",
                  },
                ]}
              >
                {confirmLabelMobile}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    marginHorizontal: 20,
    overflow: "hidden",
  },
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    borderRadius: 8,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  webTitle: {
    fontWeight: "bold",
    color: "#0F172A",
    fontSize: 17,
  },
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-start",
    alignItems: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
  },
  modalCardMobile: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 14,
    marginBottom: 4,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 10,
  },
  bodyContainer: {
    gap: 12,
    paddingBottom: 4,
  },
  summaryBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  summarySub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  sectionBlock: {
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.4,
  },
  dateSelectorBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 12,
    height: 42,
  },
  dateSelectorValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  sorteosGridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  sorteoChip: {
    width: "48.5%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  sorteoChipClosed: {
    backgroundColor: "#F1F5F9",
    borderColor: "#E2E8F0",
  },
  sorteoChipName: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  drawRowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  drawRowTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  drawRowSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  openPill: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  openPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#15803D",
  },
  emptyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emptyBoxText: {
    fontSize: 13,
    color: "#64748B",
  },
  emptyBoxWarning: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  emptyBoxWarningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#92400E",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569",
  },
  confirmBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    justifyContent: "center",
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  extractedChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 6,
  },
  extractedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  extractedChipNum: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
  },
  extractedChipAmt: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
});
