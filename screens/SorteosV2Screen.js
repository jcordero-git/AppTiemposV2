import React, {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useMemo,
} from "react";
import { useRoute, useFocusEffect } from "@react-navigation/native";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format } from "date-fns";
import { es } from "date-fns/locale";

import { useAuth } from "../context/AuthContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useV2Catalog, filterOpenDraws } from "../context/V2CatalogContext";
import SorteoDetalleV2Screen from "./SorteoDetalleV2Screen";

const SorteosV2Screen = forwardRef(function SorteosV2Screen(
  { navigation },
  ref,
) {
  const route = useRoute();
  const { userData, logout } = useAuth();
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const {
    sorteos,
    selectedSorteo: globalSelectedSorteo,
    refreshCatalog,
    loadingCatalog,
    catalogError,
  } = useV2Catalog();

  // Igual que SorteosScreen.js (fetchSorteos al montar): consultar /catalog al enfocar
  useFocusEffect(
    React.useCallback(() => {
      refreshCatalog(true);
    }, [refreshCatalog]),
  );

  const [sorteoSeleccionado, setSorteoSeleccionado] = useState(null);

  const { width } = useWindowDimensions();
  const isWeb = width > 710;

  useEffect(() => {
    if (sorteos.length > 0) {
      setSorteoSeleccionado((prev) => {
        if (!prev) {
          return (
            (globalSelectedSorteo &&
              sorteos.find((s) => s.id === globalSelectedSorteo.id)) ||
            sorteos[0]
          );
        }
        return sorteos.find((s) => s.id === prev.id) || sorteos[0];
      });
    } else {
      setSorteoSeleccionado(null);
    }
  }, [sorteos, globalSelectedSorteo]);

  React.useLayoutEffect(() => {
    if (!navigation?.setOptions) return;

    navigation.setOptions({
      title: "SORTEOS",
      headerStyle: {
        backgroundColor: theme.primary,
        ...(theme.isDarkMode && {
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.headerBorder,
        }),
      },
      headerTintColor: "#fff",
      headerRight: () => (
        <TouchableOpacity
          onPress={() => refreshCatalog(true)}
          style={{ marginRight: 15 }}
          activeOpacity={0.7}
        >
          <MaterialIcons name="sync" size={24} color="#fff" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, route?.params, theme, refreshCatalog]);

  useImperativeHandle(ref, () => ({
    reloadSorteos: () => refreshCatalog(true),
  }));

  const filteredItems = useMemo(() => sorteos || [], [sorteos]);

  const handleSelectSorteo = (item) => {
    if (isWeb) {
      setSorteoSeleccionado(item);
    } else {
      navigation.navigate("SorteoDetalleV2", { sorteo: item, userData });
    }
  };

  const getMainPayoutMultiplier = (sorteo) => {
    if (!sorteo?.sellerRates) return null;
    const rates = Object.values(sorteo.sellerRates);
    for (const r of rates) {
      const p = r?.payout ?? r?.payoutMultiplier ?? r?.payoutOrden;
      if (typeof p === "number" && p > 0) return `${p}x`;
    }
    return null;
  };

  const getJackpotAmount = (sorteo) => {
    const raw =
      sorteo?.extraConfig?.jackpot ??
      sorteo?.jackpot ??
      sorteo?.upcomingDraws?.[0]?.jackpot ??
      null;
    if (raw == null) return null;
    if (typeof raw === "number") return raw;
    if (typeof raw === "object") return Number(raw.regular ?? 0) || null;
    return Number(raw) || null;
  };

  const renderItem = ({ item }) => {
    const isSelected = isWeb && sorteoSeleccionado?.id === item.id;
    const openDraws = filterOpenDraws(item.upcomingDraws);
    const nextDraw = openDraws[0] || item.upcomingDraws?.[0] || null;
    const isOpen = openDraws.length > 0;

    const closeTimeStr = nextDraw?.closesAt
      ? format(new Date(nextDraw.closesAt), "hh:mm a", {
          locale: es,
        }).toUpperCase()
      : "Cerrado";

    const mainPayout = getMainPayoutMultiplier(item);
    const jackpotAmount = getJackpotAmount(item);
    const hasReventados = Boolean(
      item.extraConfig?.reventados?.enabled ||
        (item.betTypes || []).some((bt) =>
          (bt.extras || []).some((e) => e.code === "REVENTADOS"),
        ),
    );

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => handleSelectSorteo(item)}
        style={[
          styles.sorteoCard,
          theme.isDarkMode && { backgroundColor: theme.colors.surfaceSubtle },
          isSelected && {
            borderColor: theme.isDarkMode
              ? theme.colors.borderStrong
              : theme.primary,
            backgroundColor: theme.isDarkMode
              ? theme.accentTint
              : `${theme.primary}0D`,
          },
        ]}
      >
        <View style={styles.sorteoCardTop}>
          <View style={styles.sorteoTitleWrap}>
            <Text
              style={[
                styles.itemTitle,
                isSelected && { color: theme.accentText },
              ]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {hasReventados && <View style={styles.revDotIndicator} />}
          </View>

          <View style={styles.topRightBadges}>
            <View style={styles.gameTypeBadge}>
              <Text style={styles.gameTypeBadgeText}>
                {item.gameType || "TIEMPOS_V2"}
              </Text>
            </View>
            <MaterialIcons
              name="chevron-right"
              size={20}
              color={
                isSelected
                  ? theme.accentText
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#94A3B8"
              }
            />
          </View>
        </View>

        <View style={styles.itemDetailsRow}>
          <View style={styles.timeBadge}>
            <MaterialIcons
              name="schedule"
              size={13}
              color={
                isOpen
                  ? theme.isDarkMode
                    ? "#4ADE80"
                    : "#16A34A"
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#64748B"
              }
            />
            <Text
              style={[
                styles.timeText,
                isOpen && {
                  color: theme.isDarkMode ? "#4ADE80" : "#16A34A",
                  fontWeight: "700",
                },
              ]}
            >
              {isOpen ? `Cierra ${closeTimeStr}` : "Cerrado"}
            </Text>
          </View>

          {mainPayout ? (
            <View style={styles.pagaBadge}>
              <Text style={styles.pagaText}>PAGA</Text>
              <Text style={[styles.vecesText, { color: theme.accentText }]}>
                {mainPayout}
              </Text>
            </View>
          ) : jackpotAmount ? (
            <View style={styles.pagaBadge}>
              <Text style={styles.pagaText}>POZO</Text>
              <Text
                style={[
                  styles.vecesText,
                  { color: theme.isDarkMode ? "#34D399" : "#059669" },
                ]}
              >
                ₡{jackpotAmount.toLocaleString()}
              </Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View
      style={[
        styles.mainContainer,
        theme.isDarkMode && { backgroundColor: theme.colors.background },
      ]}
    >
      {loadingCatalog && (
        <TouchableWithoutFeedback onPress={() => {}}>
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#fff" />
          </View>
        </TouchableWithoutFeedback>
      )}

      <View style={[styles.contentWrapper, isWeb && styles.webLayout]}>
        {/* Columna Izquierda / Lista de Sorteos */}
        <View
          style={[
            styles.leftColumn,
            !isWeb ? { flex: 1 } : styles.webLeftColumn,
            isWeb && width < 960 && styles.webLeftColumnCompact,
          ]}
        >
          <View style={styles.listMetaBar}>
            <View style={styles.listMetaLeft}>
              <Text style={styles.listMetaTitle}>SORTEOS DISPONIBLES</Text>
              <View
                style={[
                  styles.countBadge,
                  { backgroundColor: theme.primary },
                ]}
              >
                <Text style={styles.countBadgeText}>{filteredItems.length}</Text>
              </View>
            </View>
          </View>

          <View style={styles.listCard}>
            <FlatList
              data={filteredItems}
              renderItem={renderItem}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={
                filteredItems.length === 0
                  ? { flexGrow: 1 }
                  : { padding: 10, gap: 8 }
              }
              showsVerticalScrollIndicator={true}
              ListEmptyComponent={
                !loadingCatalog ? (
                  <View style={styles.emptyContainer}>
                    <MaterialIcons
                      name="event-busy"
                      size={36}
                      color={
                        theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"
                      }
                    />
                    <Text style={styles.emptyTitle}>Sin sorteos</Text>
                    <Text style={styles.emptySubtitle}>
                      {catalogError ||
                        "No se encontraron sorteos disponibles para su cuenta."}
                    </Text>
                    <TouchableOpacity
                      onPress={() => refreshCatalog(true)}
                      style={[
                        styles.filterPill,
                        {
                          flex: 0,
                          paddingHorizontal: 14,
                          marginTop: 6,
                          borderColor: theme.isDarkMode
                            ? theme.colors.borderStrong
                            : theme.primary,
                        },
                      ]}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: theme.accentText },
                        ]}
                      >
                        Reintentar
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null
              }
            />
          </View>
        </View>

        {/* Columna Derecha (Solo en pantallas grandes / Web) */}
        {isWeb && (
          <View style={styles.rightColumn}>
            {sorteoSeleccionado ? (
              <SorteoDetalleV2Screen
                isEmbedded={true}
                route={{
                  params: { sorteo: sorteoSeleccionado, userData },
                }}
                navigation={{ setOptions: () => {} }}
              />
            ) : (
              <View style={styles.placeholderCard}>
                <View
                  style={[
                    styles.placeholderIconWrap,
                    {
                      backgroundColor: theme.isDarkMode
                        ? theme.accentTint
                        : `${theme.primary}12`,
                    },
                  ]}
                >
                  <MaterialIcons
                    name="touch-app"
                    size={36}
                    color={theme.accentText}
                  />
                </View>
                <Text style={styles.placeholderTitle}>
                  Selecciona un sorteo
                </Text>
                <Text style={styles.placeholderSub}>
                  Elige un sorteo de la lista izquierda para consultar sus
                  modalidades, multiplicadores, comisiones, configuración y
                  límites vigentes.
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
});

export default SorteosV2Screen;

const baseStyles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
  },
  contentWrapper: {
    flex: 1,
    flexDirection: "column",
    padding: 12,
    minHeight: 0,
  },
  webLayout: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 16,
  },
  leftColumn: {
    minHeight: 0,
  },
  webLeftColumn: {
    width: 360,
    minWidth: 340,
    flexShrink: 0,
  },
  webLeftColumnCompact: {
    width: 300,
    minWidth: 280,
  },
  rightColumn: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  listMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 24,
    minHeight: 24,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  listMetaLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  listMetaTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
  },
  countBadge: {
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1,
    minWidth: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  filterPillsRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 8,
  },
  filterPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  listCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  sorteoCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  sorteoCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  sorteoTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 6,
    paddingRight: 8,
  },
  itemTitle: {
    fontWeight: "800",
    fontSize: 14,
    color: "#0F172A",
    flexShrink: 1,
  },
  revDotIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
  },
  topRightBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  gameTypeBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  gameTypeBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#334155",
  },
  itemDetailsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
  },
  timeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  pagaBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pagaText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.4,
  },
  vecesText: {
    fontSize: 12,
    fontWeight: "800",
  },
  emptyContainer: {
    flex: 1,
    minHeight: 200,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
  },
  placeholderCard: {
    flex: 1,
    marginTop: 30,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  placeholderIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  placeholderTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 6,
  },
  placeholderSub: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    maxWidth: 360,
    lineHeight: 19,
  },
});
