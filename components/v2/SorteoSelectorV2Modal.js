import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Switch,
  Platform,
  Animated,
  Easing,
  ActivityIndicator,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { filterOpenDraws, isDrawOpen, useV2Catalog } from "../../context/V2CatalogContext";
import mFechaSeleccionada from "../../models/mFechaSeleccionadaSingleton";

const GAME_TYPE_META = {
  TIEMPOS_V2: {
    label: "TIEMPOS",
    bg: "#EFF6FF",
    text: "#1D4ED8",
    border: "#BFDBFE",
  },
  MONAZOS: {
    label: "3 MONAZOS",
    bg: "#FEF3C7",
    text: "#B45309",
    border: "#FDE68A",
  },
  LOTTO: {
    label: "LOTTO",
    bg: "#ECFDF5",
    text: "#047857",
    border: "#A7F3D0",
  },
};

const GAME_TYPE_META_DARK = {
  TIEMPOS_V2: {
    label: "TIEMPOS",
    bg: "rgba(59, 130, 246, 0.16)",
    text: "#60A5FA",
    border: "rgba(59, 130, 246, 0.35)",
  },
  MONAZOS: {
    label: "3 MONAZOS",
    bg: "rgba(245, 158, 11, 0.16)",
    text: "#FBBF24",
    border: "rgba(245, 158, 11, 0.35)",
  },
  LOTTO: {
    label: "LOTTO",
    bg: "rgba(34, 197, 94, 0.14)",
    text: "#34D399",
    border: "rgba(34, 197, 94, 0.35)",
  },
};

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

function formatDrawDateAndHour(draw) {
  if (!draw) return "Sin hora";
  let datePart = "";
  if (draw.drawDay) {
    const match = String(draw.drawDay).match(/(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      datePart = `${match[3]}/${match[2]}`;
    } else {
      datePart = draw.drawDay;
    }
  } else if (draw.closesAt) {
    const d = new Date(draw.closesAt);
    if (!Number.isNaN(d.getTime())) {
      datePart = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
  }

  const hourPart = formatClosesAtHour(draw.closesAt);
  if (datePart && hourPart && hourPart !== "Sin hora") {
    return `${datePart} • ${hourPart}`;
  }
  return hourPart || datePart || "Sin hora";
}

function resolveDrawDay(draw) {
  if (draw?.drawDay && typeof draw.drawDay === "string") {
    const match = draw.drawDay.match(/\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }
  if (draw?.closesAt) {
    const d = new Date(draw.closesAt);
    if (!Number.isNaN(d.getTime())) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }
  return "";
}

function toDateString(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) {
    if (typeof date === "string") {
      const match = date.match(/\d{4}-\d{2}-\d{2}/);
      if (match) return match[0];
    }
    return "";
  }
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateHeader(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return String(date);
  const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const dayName = days[dt.getDay()];
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  return `${dayName} ${dd}/${mm}`;
}

export default function SorteoSelectorV2Modal({
  visible,
  onClose,
  sorteos: sorteosProp = [],
  selectedSorteo = null,
  selectedDrawIds = [],
  onSelectSorteo,
  onSelectDrawIds,
  selectedDate = null,
  draws: drawsProp = null,
}) {
  const { theme, desktopDrawerOffset = 0 } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const {
    sorteos: contextSorteos = [],
    refreshCatalog,
    loadingCatalog,
    catalogError,
    apiCall,
  } = useV2Catalog() || {};

  const sorteos =
    Array.isArray(sorteosProp) && sorteosProp.length > 0
      ? sorteosProp
      : contextSorteos;

  const targetDate = selectedDate || mFechaSeleccionada.getFecha();
  const targetDateStr = useMemo(() => toDateString(targetDate), [targetDate]);
  const formattedHeaderDate = useMemo(
    () => formatDateHeader(targetDate),
    [targetDate],
  );

  // Switch "Todos": false por defecto para mostrar sólo sorteos con ediciones abiertas del día
  const [showAll, setShowAll] = useState(false);

  // Sorteos / Ediciones del día obtenidos desde GET /api/v2/games/draws (incluye abiertas y cerradas)
  const [dayDraws, setDayDraws] = useState([]);
  const [loadingDraws, setLoadingDraws] = useState(false);

  // Consultar todas las ediciones de la fecha seleccionada
  useEffect(() => {
    let active = true;
    if (!visible || !targetDateStr || !apiCall) {
      setDayDraws([]);
      return;
    }

    setLoadingDraws(true);
    apiCall({
      path: "/draws",
      query: { drawDay: targetDateStr },
      silent: true,
    })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data?.draws) ? res.data.draws : [];
        setDayDraws(list);
      })
      .catch((err) => {
        if (!active) return;
        console.warn("[SorteoSelectorV2Modal] Error fetching /draws:", err);
        setDayDraws([]);
      })
      .finally(() => {
        if (active) setLoadingDraws(false);
      });

    return () => {
      active = false;
    };
  }, [visible, targetDateStr, apiCall]);

  // Si el sorteo actualmente seleccionado solo tiene ediciones cerradas para esta fecha,
  // activar automáticamente "showAll" para que sea visible
  useEffect(() => {
    if (visible && selectedSorteo?.id && targetDateStr) {
      const drawsForSelected = [
        ...dayDraws.filter(
          (d) =>
            d &&
            (d.sorteoId === selectedSorteo.id ||
              d.sorteo_id === selectedSorteo.id ||
              d.gameId === selectedSorteo.id),
        ),
        ...(Array.isArray(selectedSorteo.upcomingDraws)
          ? selectedSorteo.upcomingDraws.filter(
              (d) => resolveDrawDay(d) === targetDateStr,
            )
          : []),
      ];
      if (drawsForSelected.length > 0 && !drawsForSelected.some(isDrawOpen)) {
        setShowAll(true);
      }
    }
  }, [visible, selectedSorteo?.id, dayDraws, targetDateStr]);

  // Actualizar catálogo en background al abrir el modal (sin forzar reseteo)
  useEffect(() => {
    if (visible && refreshCatalog) {
      refreshCatalog(false);
    }
  }, [visible]);

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-360)).current;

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

        slideAnim.setValue(-360);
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
          toValue: -380,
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
          toValue: -380,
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
        if (onClose) onClose();
      });
    } else if (onClose) {
      onClose();
    }
  };

  const getEditionsOnDateForSorteo = (item) => {
    const itemDayDraws = (dayDraws || []).filter(
      (d) =>
        d &&
        (d.sorteoId === item.id ||
          d.sorteo_id === item.id ||
          d.gameId === item.id),
    );
    const itemUpcomingOnDate = Array.isArray(item?.upcomingDraws)
      ? item.upcomingDraws.filter(
          (d) => !targetDateStr || resolveDrawDay(d) === targetDateStr,
        )
      : [];

    const map = new Map();
    itemDayDraws.forEach((d) => map.set(d.id, d));
    itemUpcomingOnDate.forEach((d) => map.set(d.id, d));
    return Array.from(map.values()).sort((a, b) => {
      const tA = new Date(a?.closesAt || a?.drawAt || 0).getTime();
      const tB = new Date(b?.closesAt || b?.drawAt || 0).getTime();
      return (Number.isNaN(tA) ? Infinity : tA) - (Number.isNaN(tB) ? Infinity : tB);
    });
  };

  const sorteosFiltrados = useMemo(() => {
    const list = Array.isArray(sorteos) ? sorteos : [];

    const filtered = !targetDateStr
      ? [...list]
      : list.filter((item) => {
          const allEditionsOnDate = getEditionsOnDateForSorteo(item);

          // Ocultar siempre sorteos que NO tengan ninguna edición configurada para el día seleccionado
          if (allEditionsOnDate.length === 0) {
            return false;
          }

          // Si "Todos" está desactivado, mostrar solo si tiene al menos una edición abierta
          if (!showAll) {
            return allEditionsOnDate.some(isDrawOpen);
          }

          // Si "Todos" está activado, mostrar todos los sorteos que tengan ediciones (abiertas o cerradas)
          return true;
        });

    const getDrawTimeMs = (draw) => {
      if (!draw) return Infinity;
      const ms = new Date(draw.closesAt || draw.drawAt || 0).getTime();
      return Number.isNaN(ms) ? Infinity : ms;
    };

    return filtered.sort((a, b) => {
      const editionsA = getEditionsOnDateForSorteo(a);
      const editionsB = getEditionsOnDateForSorteo(b);
      const openA = editionsA.filter(isDrawOpen);
      const openB = editionsB.filter(isDrawOpen);

      const nextOpenTimeA = openA.length > 0 ? getDrawTimeMs(openA[0]) : Infinity;
      const nextOpenTimeB = openB.length > 0 ? getDrawTimeMs(openB[0]) : Infinity;

      if (nextOpenTimeA !== nextOpenTimeB) {
        return nextOpenTimeA - nextOpenTimeB;
      }

      const firstTimeA = editionsA.length > 0 ? getDrawTimeMs(editionsA[0]) : Infinity;
      const firstTimeB = editionsB.length > 0 ? getDrawTimeMs(editionsB[0]) : Infinity;
      return firstTimeA - firstTimeB;
    });
  }, [sorteos, targetDateStr, dayDraws, showAll]);

  const renderEmptyState = () => {
    if (loadingCatalog || loadingDraws) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="small" color={accentColor} />
          <Text style={styles.emptyText}>Cargando sorteos...</Text>
        </View>
      );
    }
    const hasCatalogError = Boolean(catalogError);
    return (
      <View style={styles.emptyContainer}>
        <MaterialIcons
          name={hasCatalogError ? "error-outline" : "event-busy"}
          size={42}
          color={
            hasCatalogError
              ? theme.isDarkMode
                ? "#F87171"
                : "#EF4444"
              : theme.isDarkMode
                ? theme.colors.borderStrong
                : "#CBD5E1"
          }
        />
        <Text
          style={[
            styles.emptyText,
            hasCatalogError && {
              color: theme.isDarkMode ? "#F87171" : "#DC2626",
              fontWeight: "600",
              textAlign: "center",
              marginHorizontal: 16,
            },
          ]}
        >
          {catalogError ||
            (!showAll
              ? "No hay sorteos con ediciones abiertas para esta fecha"
              : "No hay sorteos con ediciones para esta fecha")}
        </Text>
        {!showAll && Array.isArray(sorteos) && sorteos.length > 0 && !hasCatalogError && (
          <TouchableOpacity
            onPress={() => setShowAll(true)}
            style={[styles.retryButton, { borderColor: accentColor }]}
            activeOpacity={0.75}
          >
            <Text style={[styles.retryText, { color: accentColor }]}>
              Ver sorteos cerrados (Todos)
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => refreshCatalog && refreshCatalog(true)}
          style={[styles.retryButton, { borderColor: accentColor, marginTop: 8 }]}
          activeOpacity={0.75}
        >
          <MaterialIcons name="refresh" size={16} color={accentColor} />
          <Text style={[styles.retryText, { color: accentColor }]}>
            Reintentar
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderSorteoItem = ({ item }) => {
    const isSelected = selectedSorteo?.id === item.id;
    const metaMap = theme.isDarkMode ? GAME_TYPE_META_DARK : GAME_TYPE_META;
    const meta = metaMap[item.gameType] || metaMap.TIEMPOS_V2;

    const betTypes = Array.isArray(item.betTypes) ? item.betTypes : [];
    const allExtras = betTypes.flatMap((b) => (Array.isArray(b.extras) ? b.extras : []));
    const hasRev = allExtras.some((e) => e.code === "REVENTADOS");
    const hasMega = allExtras.some((e) => e.code === "MEGA");
    const hasMultiX = allExtras.some((e) => e.code === "MULTIPLIER");
    const hasRevancha = allExtras.some((e) => e.code === "REVANCHA");
    const isMultiDraw = Boolean(item.multiDraw?.enabled && (Number(item.multiDraw?.maxDraws) || 1) > 1);

    // Determinar si el sorteo tiene ediciones abiertas o cerradas en la fecha
    const allEditionsOnDate = getEditionsOnDateForSorteo(item);
    const isOpen = allEditionsOnDate.some(isDrawOpen);

    return (
      <TouchableOpacity
        style={[
          styles.sorteoRowCard,
          isSelected && {
            backgroundColor: isOpen
              ? primaryColor
              : theme.isDarkMode
                ? "#32323D"
                : "#475569",
            borderColor: isOpen
              ? theme.isDarkMode
                ? theme.colors.borderStrong
                : primaryColor
              : theme.isDarkMode
                ? "#474757"
                : "#334155",
          },
          !isOpen && !isSelected && styles.sorteoRowCardClosed,
        ]}
        activeOpacity={0.75}
        onPress={() => {
          let chosenDrawIds = null;
          let chosenDraws = null;
          const openOnDate = allEditionsOnDate.filter(isDrawOpen);
          if (openOnDate.length > 0) {
            chosenDrawIds = [openOnDate[0].id];
            chosenDraws = [openOnDate[0]];
          } else if (allEditionsOnDate.length > 0) {
            chosenDrawIds = [allEditionsOnDate[0].id];
            chosenDraws = [allEditionsOnDate[0]];
          }

          if (onSelectDrawIds && chosenDrawIds) {
            onSelectDrawIds(chosenDrawIds, chosenDraws);
          }
          if (onSelectSorteo) {
            onSelectSorteo(item, chosenDrawIds, chosenDraws);
          }
          handleClose();
        }}
      >
        <View style={styles.sorteoRowLeft}>
          <View style={styles.sorteoTitleRow}>
            <Text
              style={[
                styles.sorteoNameText,
                isSelected && { color: "#FFFFFF" },
                !isOpen && !isSelected && styles.sorteoNameTextClosed,
              ]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
          </View>

          <View style={styles.badgesRow}>
            <View
              style={[
                styles.gameTypeBadge,
                isSelected
                  ? {
                      backgroundColor: "rgba(255,255,255,0.22)",
                      borderColor: "rgba(255,255,255,0.45)",
                    }
                  : {
                      backgroundColor: meta.bg,
                      borderColor: meta.border,
                    },
              ]}
            >
              <Text
                style={[
                  styles.gameTypeBadgeText,
                  { color: isSelected ? "#FFFFFF" : meta.text },
                ]}
              >
                {meta.label}
              </Text>
            </View>

            {hasRev && (
              <View
                style={[
                  styles.featureChip,
                  styles.chipRev,
                  isSelected && {
                    backgroundColor: "rgba(255,255,255,0.20)",
                    borderColor: "rgba(255,255,255,0.40)",
                  },
                ]}
              >
                <Text style={styles.chipEmoji}>💣</Text>
                <Text
                  style={[
                    styles.chipRevText,
                    isSelected && { color: "#FFFFFF" },
                  ]}
                >
                  Reventados
                </Text>
              </View>
            )}

            {hasMega && (
              <View
                style={[
                  styles.featureChip,
                  styles.chipMega,
                  isSelected && {
                    backgroundColor: "rgba(255,255,255,0.20)",
                    borderColor: "rgba(255,255,255,0.40)",
                  },
                ]}
              >
                <Text style={styles.chipEmoji}>⚡</Text>
                <Text
                  style={[
                    styles.chipMegaText,
                    isSelected && { color: "#FFFFFF" },
                  ]}
                >
                  Mega
                </Text>
              </View>
            )}

            {hasMultiX && (
              <View
                style={[
                  styles.featureChip,
                  styles.chipMultiX,
                  isSelected && {
                    backgroundColor: "rgba(255,255,255,0.20)",
                    borderColor: "rgba(255,255,255,0.40)",
                  },
                ]}
              >
                <Text style={styles.chipEmoji}>✖️</Text>
                <Text
                  style={[
                    styles.chipMultiXText,
                    isSelected && { color: "#FFFFFF" },
                  ]}
                >
                  Multi-X
                </Text>
              </View>
            )}

            {hasRevancha && (
              <View
                style={[
                  styles.featureChip,
                  styles.chipRevancha,
                  isSelected && {
                    backgroundColor: "rgba(255,255,255,0.20)",
                    borderColor: "rgba(255,255,255,0.40)",
                  },
                ]}
              >
                <Text style={styles.chipEmoji}>🏆</Text>
                <Text
                  style={[
                    styles.chipRevanchaText,
                    isSelected && { color: "#FFFFFF" },
                  ]}
                >
                  Revancha
                </Text>
              </View>
            )}

            {isMultiDraw && (
              <View
                style={[
                  styles.featureChip,
                  styles.chipMultiDraw,
                  theme.isDarkMode &&
                    !isSelected && {
                      borderColor: "rgba(168, 85, 247, 0.35)",
                    },
                  isSelected && {
                    backgroundColor: "rgba(255,255,255,0.20)",
                    borderColor: "rgba(255,255,255,0.40)",
                  },
                ]}
              >
                <Text style={styles.chipEmoji}>🎟️</Text>
                <Text
                  style={[
                    styles.chipMultiDrawText,
                    isSelected && { color: "#FFFFFF" },
                  ]}
                >
                  Multi {item.multiDraw.maxDraws}x
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Lado derecho: Label de Estado + Icono de Selected al estilo Ediciones */}
        <View style={styles.sorteoRowRight}>
          <View
            style={[
              styles.statusBadge,
              isOpen ? styles.statusOpenBadge : styles.statusClosedBadge,
              isSelected && {
                backgroundColor: isOpen
                  ? "rgba(255,255,255,0.22)"
                  : "rgba(255,255,255,0.25)",
                borderColor: "#FFFFFF",
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                isOpen ? styles.statusOpenText : styles.statusClosedText,
                isSelected && { color: "#FFFFFF" },
              ]}
            >
              {isOpen ? "ABIERTO" : "CERRADO"}
            </Text>
          </View>

          {isSelected ? (
            <View
              style={[
                styles.selectedCircle,
                !isOpen && {
                  backgroundColor: theme.isDarkMode
                    ? theme.colors.surface
                    : "#FFFFFF",
                },
              ]}
            >
              <MaterialIcons
                name="check"
                size={15}
                color={
                  theme.isDarkMode
                    ? theme.accentText
                    : isOpen
                      ? primaryColor
                      : "#475569"
                }
              />
            </View>
          ) : isOpen ? (
            <View style={styles.unselectedCircle} />
          ) : (
            <View
              style={[
                styles.unselectedCircle,
                {
                  borderColor: theme.isDarkMode
                    ? theme.colors.borderStrong
                    : "#CBD5E1",
                  backgroundColor: theme.isDarkMode
                    ? theme.colors.surfaceSubtle
                    : "#F1F5F9",
                },
              ]}
            />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH = Platform.OS === "web" ? height * 0.85 : height - 56;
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
              left: desktopDrawerOffset,
              top: dialogTop,
              width: Math.min(420, Math.max(300, width - desktopDrawerOffset - 40)),
              maxHeight: dialogMaxH,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              elevation: 10,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: iconBgColor },
                  ]}
                >
                  <MaterialIcons name="event" size={20} color={accentColor} />
                </View>
                <Text style={styles.webTitle}>
                  SORTEOS{formattedHeaderDate ? ` • ${formattedHeaderDate}` : ""}
                </Text>
                {(loadingCatalog || loadingDraws) && (
                  <ActivityIndicator size="small" color={accentColor} style={{ marginLeft: 6 }} />
                )}
              </View>

              <View style={styles.toggleRow}>
                <Switch
                  value={showAll}
                  onValueChange={setShowAll}
                  trackColor={{
                    false: theme.isDarkMode ? "#383844" : "#CBD5E1",
                    true: theme.isDarkMode ? "#4B4B5C" : primaryColor,
                  }}
                  thumbColor="#FFFFFF"
                />
                <TouchableOpacity
                  onPress={onClose}
                  style={[styles.closeButton, { marginLeft: 10 }]}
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

            <ScrollView
              style={[
                styles.sorteosScrollArea,
                { maxHeight: height * 0.52 },
              ]}
              contentContainerStyle={{ paddingBottom: 6 }}
              nestedScrollEnabled={true}
              showsVerticalScrollIndicator={true}
            >
              {sorteosFiltrados.length === 0
                ? renderEmptyState()
                : sorteosFiltrados.map((item) => (
                    <View key={String(item.id)}>
                      {renderSorteoItem({ item })}
                    </View>
                  ))}
            </ScrollView>
          </Dialog.Content>
        </Dialog>
      </Modal>
    );
  }

  if (!showModal) return null;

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
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons name="event" size={19} color={accentColor} />
              </View>
              <Text style={styles.mobileTitle} numberOfLines={1}>
                SORTEOS{formattedHeaderDate ? ` • ${formattedHeaderDate}` : ""}
              </Text>
              {(loadingCatalog || loadingDraws) && (
                <ActivityIndicator size="small" color={accentColor} style={{ marginLeft: 6 }} />
              )}
            </View>

            <View style={styles.mobileHeaderRight}>
              <View style={styles.toggleRow}>
                <Switch
                  value={showAll}
                  onValueChange={setShowAll}
                  trackColor={{
                    false: theme.isDarkMode ? "#383844" : "#CBD5E1",
                    true: theme.isDarkMode ? "#4B4B5C" : primaryColor,
                  }}
                  thumbColor="#FFFFFF"
                />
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
          </View>

          <View style={styles.divider} />

          <ScrollView
            style={[
              styles.sorteosScrollArea,
              { maxHeight: height * 0.52 },
            ]}
            contentContainerStyle={{ paddingBottom: 6 }}
            nestedScrollEnabled={true}
            showsVerticalScrollIndicator={true}
          >
            {sorteosFiltrados.length === 0
              ? renderEmptyState()
              : sorteosFiltrados.map((item) => (
                  <View key={String(item.id)}>
                    {renderSorteoItem({ item })}
                  </View>
                ))}
          </ScrollView>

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
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 8,
    borderRadius: 8,
  },
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-start",
    alignItems: "center",
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
      overflow: "hidden",
    }),
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
    }),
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
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mobileHeaderRight: {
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
  mobileTitle: {
    fontSize: 17,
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
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
  sorteoRowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    minHeight: 48,
  },
  sorteoRowCardClosed: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    opacity: 0.85,
  },
  sorteoRowLeft: {
    flex: 1,
    paddingRight: 8,
  },
  sorteoTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  itemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sorteoNameText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
    flex: 1,
    letterSpacing: 0.2,
  },
  sorteoNameTextClosed: {
    color: "#64748B",
  },
  badgesRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  gameTypeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  gameTypeBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  statusOpenBadge: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  statusClosedBadge: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  statusOpenText: {
    color: "#047857",
  },
  statusClosedText: {
    color: "#64748B",
  },
  multiBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  multiBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#7E22CE",
  },
  featureChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    gap: 3,
  },
  chipEmoji: {
    fontSize: 10,
    lineHeight: 12,
  },
  chipRev: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  chipRevText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#DC2626",
  },
  chipMega: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  chipMegaText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#2563EB",
  },
  chipMultiX: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0",
  },
  chipMultiXText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#16A34A",
  },
  chipRevancha: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
  },
  chipRevanchaText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#D97706",
  },
  chipMultiDraw: {
    backgroundColor: "#F3E8FF",
    borderColor: "#E9D5FF",
  },
  chipMultiDrawText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#7E22CE",
  },
  sorteoRowRight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  selectedCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  unselectedCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  timeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  timeBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  noDrawText: {
    fontSize: 11,
    color: "#94A3B8",
  },
  sorteosScrollArea: {
    width: "100%",
  },
  drawsScrollArea: {
    width: "100%",
  },
  multiDrawBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  multiDrawHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  multiDrawTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  multiDrawHint: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
    marginBottom: 8,
  },
  drawsListWrap: {
    flexDirection: "column",
    width: "100%",
    gap: 6,
  },
  drawRowCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    marginBottom: 6,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  drawRowCardClosed: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    opacity: 0.55,
    marginBottom: 6,
    ...(Platform.OS === "web" ? { cursor: "not-allowed" } : {}),
  },
  drawRowLeft: {
    flex: 1,
    paddingRight: 8,
  },
  drawRowTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  drawRowLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    flex: 1,
  },
  drawRowLabelClosed: {
    color: "#94A3B8",
  },
  drawRowSub: {
    fontSize: 11,
    fontWeight: "500",
    color: "#64748B",
    marginTop: 2,
    marginLeft: 21,
  },
  drawRowSubClosed: {
    color: "#94A3B8",
  },
  drawRowRight: {
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  selectedCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  unselectedCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  closedBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "#E2E8F0",
  },
  closedBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  mobileActionsRow: {
    marginTop: 14,
    marginBottom: 6,
    width: "100%",
  },
  mobileApplyButton: {
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileApplyButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 14,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  retryText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
