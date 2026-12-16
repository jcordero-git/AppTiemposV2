import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Modal,
  View,
  Text,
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
import { isDrawOpen, filterOpenDraws, useV2Catalog } from "../../context/V2CatalogContext";
import { getServerNow } from "../../utils/v2/gamesApiClient";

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

function parseEditionLabel(label, closesAt) {
  const defaultHour = formatClosesAtHour(closesAt);
  if (!label) {
    return { name: "Edición", hour: defaultHour !== "Sin hora" ? defaultHour : "" };
  }
  const trimmed = String(label).trim();
  const match = trimmed.match(/^(.*?)(?:\s+(\d{1,2}:\d{2}\s*(?:am|pm|AM|PM)?))$/i);
  if (match && match[1].trim()) {
    return {
      name: match[1].trim(),
      hour: match[2].trim(),
    };
  }
  return {
    name: trimmed,
    hour: defaultHour !== "Sin hora" ? defaultHour : "",
  };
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
  const now = getServerNow();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

function formatDateHeader(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return String(date);
  const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const dayName = days[dt.getDay()];
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dayName} ${dd}/${mm}/${yyyy}`;
}

export default function EdicionSelectorV2Modal({
  visible,
  onClose,
  selectedSorteo: selectedSorteoProp,
  selectedDate,
  selectedDrawIds = [],
  onSelectDrawIds,
  primaryColor: propPrimaryColor,
  draws: drawsProp = null,
  allowMultiSelect = true,
}) {
  const { theme, desktopDrawerOffset = 0 } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = propPrimaryColor || theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const {
    sorteos = [],
    selectedSorteo: contextSelectedSorteo,
    refreshCatalog,
    loadingCatalog,
    apiCall,
  } = useV2Catalog() || {};

  // Actualizar catálogo de sorteos y ediciones en background cuando se abre el modal (sin forzar reseteo)
  useEffect(() => {
    if (visible && refreshCatalog) {
      refreshCatalog(false);
    }
  }, [visible]);

  // Resolver el sorteo más actualizado desde el catálogo global
  const targetSorteoId = selectedSorteoProp?.id || contextSelectedSorteo?.id;
  const selectedSorteo = useMemo(() => {
    if (!targetSorteoId) return selectedSorteoProp || contextSelectedSorteo || null;
    return (
      sorteos.find((s) => s.id === targetSorteoId) ||
      selectedSorteoProp ||
      contextSelectedSorteo ||
      null
    );
  }, [sorteos, targetSorteoId, selectedSorteoProp, contextSelectedSorteo]);

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Por defecto 'Todos' es false para ocultar ediciones pasadas cuyo closesAt ya venció
  const [showAll, setShowAll] = useState(false);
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

  const isMultiDrawSorteo = Boolean(
    allowMultiSelect &&
      selectedSorteo?.multiDraw?.enabled &&
      (Number(selectedSorteo?.multiDraw?.maxDraws) || 1) > 1,
  );

  const maxDraws = isMultiDrawSorteo
    ? Math.max(1, Number(selectedSorteo?.multiDraw?.maxDraws || 1))
    : 1;

  // Filtrar ediciones por la fecha seleccionada
  const dateStr = useMemo(() => toDateString(selectedDate), [selectedDate]);

  // Sorteos / Ediciones del día obtenidos desde GET /api/v2/games/draws (incluye abiertas y cerradas)
  const [dayDraws, setDayDraws] = useState([]);
  const [loadingDraws, setLoadingDraws] = useState(false);

  useEffect(() => {
    let active = true;
    if (!visible || !selectedSorteo?.id || !dateStr || !apiCall) {
      setDayDraws([]);
      return;
    }

    setLoadingDraws(true);
    apiCall({
      path: "/draws",
      query: { drawDay: dateStr, sorteoId: selectedSorteo.id },
      silent: true,
    })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data?.draws) ? res.data.draws : [];
        setDayDraws(list);
      })
      .catch((err) => {
        if (!active) return;
        console.warn("[EdicionSelectorV2Modal] Error fetching /draws:", err);
        setDayDraws([]);
      })
      .finally(() => {
        if (active) setLoadingDraws(false);
      });

    return () => {
      active = false;
    };
  }, [visible, selectedSorteo?.id, dateStr, apiCall]);

  // Lista unificada de todas las ediciones del día (tanto abiertas como cerradas)
  const allDrawsForDate = useMemo(() => {
    const fromCatalog = Array.isArray(selectedSorteo?.upcomingDraws)
      ? selectedSorteo.upcomingDraws.filter((d) => resolveDrawDay(d) === dateStr)
      : [];

    const map = new Map();

    const externalList =
      Array.isArray(dayDraws) && dayDraws.length > 0
        ? dayDraws
        : Array.isArray(drawsProp) && drawsProp.length > 0
        ? drawsProp.filter((d) => resolveDrawDay(d) === dateStr)
        : [];

    externalList.forEach((d) => {
      if (d && d.id) {
        map.set(d.id, { ...d });
      }
    });

    fromCatalog.forEach((d) => {
      if (d && d.id) {
        const existing = map.get(d.id);
        map.set(d.id, existing ? { ...existing, ...d } : { ...d });
      }
    });

    const combined = Array.from(map.values());
    combined.sort((a, b) => {
      const timeA = new Date(a.drawAt || a.closesAt || 0).getTime();
      const timeB = new Date(b.drawAt || b.closesAt || 0).getTime();
      return timeA - timeB;
    });

    return combined;
  }, [dayDraws, drawsProp, selectedSorteo?.upcomingDraws, dateStr]);

  // Si showAll es false, se muestran solo las abiertas; si es true, se muestran todas (cerradas y abiertas)
  const displayedDraws = useMemo(() => {
    if (showAll) return allDrawsForDate;
    return allDrawsForDate.filter(isDrawOpen);
  }, [allDrawsForDate, showAll]);

  // Si la edición actualmente seleccionada está cerrada, activar automáticamente 'showAll' para que sea visible
  useEffect(() => {
    if (visible && Array.isArray(selectedDrawIds) && selectedDrawIds.length > 0) {
      const hasClosedSelected = selectedDrawIds.some((id) => {
        const found = allDrawsForDate.find((d) => d.id === id);
        return found ? !isDrawOpen(found) : false;
      });
      if (hasClosedSelected) {
        setShowAll(true);
      }
    }
  }, [visible, selectedDrawIds, allDrawsForDate]);

  const handleToggleDraw = (draw) => {
    if (!draw || !onSelectDrawIds) return;

    const isOpen = isDrawOpen(draw);
    const drawId = draw.id;

    // En modo selección única o si la edición está cerrada, seleccionarla directamente y cerrar
    if (!allowMultiSelect || !isOpen) {
      onSelectDrawIds([drawId], [draw]);
      handleClose();
      return;
    }

    const isSelected = (selectedDrawIds || []).some(
      (id) => String(id) === String(drawId),
    );

    if (isSelected) {
      if (selectedDrawIds.length > 1) {
        onSelectDrawIds(
          selectedDrawIds.filter((id) => String(id) !== String(drawId)),
        );
      } else if (!isMultiDrawSorteo || maxDraws === 1) {
        handleClose();
      }
    } else {
      if (!isMultiDrawSorteo || maxDraws === 1) {
        onSelectDrawIds([drawId], [draw]);
        handleClose();
      } else if (selectedDrawIds.length < maxDraws) {
        onSelectDrawIds([...selectedDrawIds, drawId]);
      }
    }
  };

  const handleSelectOnlyDraw = (draw) => {
    if (!draw || !onSelectDrawIds) return;
    onSelectDrawIds([draw.id], [draw]);
    handleClose();
  };

  const formattedHeaderDate = useMemo(
    () => formatDateHeader(selectedDate),
    [selectedDate],
  );

  const renderContent = () => (
    <>
      <View style={styles.headerInfoRow}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={styles.subtitleText} numberOfLines={1}>
              {selectedSorteo?.name || "Sorteo"} • {formattedHeaderDate}
            </Text>
            {loadingCatalog || loadingDraws ? (
              <ActivityIndicator size="small" color={accentColor} />
            ) : null}
          </View>
          <Text style={styles.hintText}>
            {isMultiDrawSorteo
              ? `Multi-Sorteo (${selectedDrawIds.length}/${maxDraws}) - Seleccione las ediciones a incluir`
              : allowMultiSelect
              ? "Seleccione la edición a consultar o jugar"
              : "Seleccione la edición a consultar"}
          </Text>
        </View>
      </View>

      <ScrollView
        style={[
          styles.scrollArea,
          { maxHeight: isWeb ? height * 0.48 : height * 0.45 },
        ]}
        contentContainerStyle={{ paddingBottom: 8 }}
        nestedScrollEnabled={true}
        showsVerticalScrollIndicator={true}
      >
        {displayedDraws.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons
              name="event-busy"
              size={38}
              color={theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"}
            />
            <Text style={styles.emptyText}>
              {!selectedSorteo
                ? "No hay un sorteo seleccionado o el servidor no tiene sorteos creados."
                : !showAll
                ? "No hay ediciones abiertas para esta fecha"
                : "No hay ediciones configuradas para esta fecha"}
            </Text>
            {!showAll && allDrawsForDate.length > 0 && (
              <TouchableOpacity
                onPress={() => setShowAll(true)}
                style={[styles.retryButton, { borderColor: accentColor }]}
                activeOpacity={0.75}
              >
                <Text style={[styles.retryText, { color: accentColor }]}>
                  Ver ediciones cerradas (Todos)
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          displayedDraws.map((draw) => {
            const isOpen = isDrawOpen(draw);
            const isSelected = (selectedDrawIds || []).some(
              (id) => String(id) === String(draw.id),
            );
            const parsed = parseEditionLabel(draw.label, draw.closesAt);

            return (
              <TouchableOpacity
                key={draw.id}
                activeOpacity={0.75}
                onPress={() => handleToggleDraw(draw)}
                onLongPress={() => handleSelectOnlyDraw(draw)}
                style={[
                  styles.drawRowCard,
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
                  !isOpen && !isSelected && styles.drawRowCardClosed,
                ]}
              >
                <View style={styles.drawRowLeft}>
                  <View style={styles.drawRowTitleRow}>
                    <MaterialIcons
                      name={isMultiDrawSorteo ? "layers" : "schedule"}
                      size={16}
                      color={
                        isSelected
                          ? "#FFFFFF"
                          : isOpen
                            ? accentColor
                            : theme.isDarkMode
                              ? theme.colors.textMuted
                              : "#94A3B8"
                      }
                      style={styles.drawIconCol}
                    />
                    <Text
                      style={[
                        styles.drawTurnoCol,
                        isSelected && { color: "#FFFFFF" },
                        !isOpen && !isSelected && styles.drawRowLabelClosed,
                      ]}
                      numberOfLines={1}
                    >
                      {parsed.name}
                    </Text>

                    {parsed.hour ? (
                      <Text
                        style={[
                          styles.drawHourCol,
                          isSelected && { color: "#FFFFFF" },
                          !isOpen && !isSelected && styles.drawRowLabelClosed,
                        ]}
                        numberOfLines={1}
                      >
                        {parsed.hour}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.drawRowSub,
                      isSelected && { color: "#E2E8F0" },
                      !isOpen && !isSelected && styles.drawRowSubClosed,
                    ]}
                  >
                    Cierre: {formatClosesAtHour(draw.closesAt)}
                  </Text>
                </View>

                <View style={styles.drawRowRight}>
                  {/* Status Badge alineado al lado del icono de selección */}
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
                      {draw.status === "SETTLED"
                        ? "FINALIZADO"
                        : isOpen
                        ? "ABIERTO"
                        : "CERRADO"}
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
          })
        )}
      </ScrollView>
    </>
  );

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
                  <MaterialIcons name="schedule" size={20} color={accentColor} />
                </View>
                <Text style={styles.webTitle}>EDICIONES</Text>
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

            {renderContent()}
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
                <MaterialIcons name="schedule" size={19} color={accentColor} />
              </View>
              <Text style={styles.mobileTitle}>EDICIONES</Text>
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

          {renderContent()}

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
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  headerInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  subtitleText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 2,
  },
  hintText: {
    fontSize: 12,
    color: "#64748B",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  toggleLabel: {
    fontSize: 13,
    color: "#475569",
    fontWeight: "600",
  },
  scrollArea: {
    maxHeight: 320,
  },
  drawRowCard: {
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
  drawRowCardClosed: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    opacity: 0.85,
  },
  drawRowLeft: {
    flex: 1,
    paddingRight: 8,
  },
  drawRowTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 2,
  },
  drawIconCol: {
    width: 20,
    marginRight: 6,
  },
  drawTurnoCol: {
    width: 80,
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: 0.2,
  },
  drawHourCol: {
    width: 74,
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: 0.2,
    marginRight: 8,
  },
  drawRowLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: 0.2,
  },
  drawRowLabelClosed: {
    color: "#64748B",
  },
  drawRowSub: {
    fontSize: 11,
    color: "#64748B",
    marginLeft: 26,
  },
  drawRowSubClosed: {
    color: "#94A3B8",
  },
  drawRowRight: {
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
  closedBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  closedBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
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
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 8,
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 8,
    textAlign: "center",
  },
  retryButton: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryText: {
    fontSize: 12,
    fontWeight: "600",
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
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 16,
    zIndex: 2,
    elevation: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    maxHeight: "86%",
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
    }),
  },
  mobileHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
  },
  mobileTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  mobileHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginBottom: 10,
  },
  mobileActionsRow: {
    marginTop: 10,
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
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E2E8F0",
    alignSelf: "center",
    marginTop: 10,
  },
});
