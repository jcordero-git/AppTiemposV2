import React, { useEffect, useLayoutEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format } from "date-fns";
import { es } from "date-fns/locale";

import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useSnackbar } from "../context/SnackbarContext";
import { useV2Catalog, filterOpenDraws } from "../context/V2CatalogContext";
import {
  getReventadosExtraConfig,
  getDrumBallLabel,
  resolveDrumBallAppearance,
} from "../utils/v2/reventadosDrumUtils";
import RestringidosV2Modal, {
  ScopeBadge,
  filterLowestRestrictionRules,
} from "../components/v2/RestringidosV2Modal";

export default function SorteoDetalleV2Screen({
  navigation,
  route,
  isEmbedded = false,
}) {
  const { sorteo } = route?.params || {};
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { logout } = useAuth();
  const { showSnackbar } = useSnackbar();
  const {
    apiCall,
    selectedSorteo: globalSelectedSorteo,
    sharedSelectedDrawIds,
  } = useV2Catalog();

  const [selectedDrawId, setSelectedDrawId] = useState(null);
  const [usageList, setUsageList] = useState([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [rulesError, setRulesError] = useState(null);
  const [rulesDate, setRulesDate] = useState("");

  const { width } = useWindowDimensions();
  const isWideDetail = isEmbedded ? width > 1080 : width > 710;
  const [restrictionsModalVisible, setRestrictionsModalVisible] = useState(false);

  const openDraws = useMemo(
    () => filterOpenDraws(sorteo?.upcomingDraws),
    [sorteo?.upcomingDraws],
  );
  const activeDraw = useMemo(() => {
    if (selectedDrawId) {
      const found = sorteo?.upcomingDraws?.find(
        (d) => String(d.id) === String(selectedDrawId),
      );
      if (found) return found;
    }
    if (
      sorteo?.id &&
      globalSelectedSorteo?.id === sorteo.id &&
      Array.isArray(sharedSelectedDrawIds) &&
      sharedSelectedDrawIds.length === 1
    ) {
      const foundShared = sorteo?.upcomingDraws?.find(
        (d) => String(d.id) === String(sharedSelectedDrawIds[0]),
      );
      if (foundShared) return foundShared;
    }
    return openDraws[0] || sorteo?.upcomingDraws?.[0] || null;
  }, [
    selectedDrawId,
    openDraws,
    sorteo?.id,
    sorteo?.upcomingDraws,
    globalSelectedSorteo?.id,
    sharedSelectedDrawIds,
  ]);

  useEffect(() => {
    let isMounted = true;
    if (!activeDraw?.id) {
      setUsageList([]);
      setRulesDate("");
      return;
    }

    setLoadingRules(true);
    setRulesError(null);
    apiCall({
      path: "/limits/status",
      query: { drawId: activeDraw.id },
      silent: true,
    })
      .then((res) => {
        if (!isMounted) return;
        const data = res?.data;
        if (data && Array.isArray(data.rules)) {
          setUsageList(filterLowestRestrictionRules(data.rules));
          setRulesDate(data.date || activeDraw.drawDay || "");
        } else {
          setUsageList([]);
          setRulesDate("");
        }
      })
      .catch((err) => {
        if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
          showSnackbar("⚠️ El usuario no tiene permisos.", 3);
          if (logout) logout();
          return;
        }
        console.warn("Error cargando límites status en SorteoDetalleV2:", err);
        if (isMounted) {
          if (err?.code === "NOT_FOUND" || err?.status === 404) {
            setUsageList([]);
            setRulesDate(activeDraw.drawDay || "");
            setRulesError(null);
          } else {
            setRulesError(err?.message || "No se pudo cargar los límites");
            setUsageList([]);
          }
        }
      })
      .finally(() => {
        if (isMounted) setLoadingRules(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeDraw?.id, apiCall]);

  useLayoutEffect(() => {
    if (navigation?.setOptions && sorteo?.name && !isEmbedded) {
      navigation.setOptions({
        title: sorteo.name,
        headerStyle: {
          backgroundColor: theme.primary,
          ...(theme.isDarkMode && {
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.headerBorder,
          }),
        },
        headerTintColor: "#fff",
      });
    }
  }, [
    navigation,
    sorteo,
    theme.primary,
    theme.isDarkMode,
    theme.colors.headerBorder,
    isEmbedded,
  ]);

  const sellerRatesEntries = useMemo(() => {
    if (!sorteo?.sellerRates || typeof sorteo.sellerRates !== "object") {
      return [];
    }
    const entries = Object.entries(sorteo.sellerRates);
    const gameType = sorteo?.gameType || "TIEMPOS_V2";
    if (gameType === "MONAZOS") {
      return entries.filter(
        ([k]) => k !== "EXACTO" && k !== "PRIMERO" && k !== "TERMINACION",
      );
    }
    if (gameType === "LOTTO") {
      return entries.filter(
        ([k]) =>
          k !== "EXACTO" &&
          k !== "PRIMERO" &&
          k !== "TERMINACION" &&
          k !== "ORDEN",
      );
    }
    return entries;
  }, [sorteo?.sellerRates, sorteo?.gameType]);

  const limits = sorteo?.limits || {};
  const multiDraw = sorteo?.multiDraw || {};
  const reventadosExtra = useMemo(
    () => getReventadosExtraConfig(sorteo),
    [sorteo],
  );
  const drumBalls = useMemo(
    () => (Array.isArray(reventadosExtra?.drum) ? reventadosExtra.drum : []),
    [reventadosExtra],
  );
  const jackpot =
    activeDraw?.jackpot ??
    sorteo?.jackpot ??
    sorteo?.extraConfig?.jackpot ??
    null;
  const upcomingDraws = Array.isArray(sorteo?.upcomingDraws)
    ? sorteo.upcomingDraws
    : [];

  const renderDrumBallBadge = (ball, idx) => {
    const appearance = resolveDrumBallAppearance(ball);
    const displayName =
      getDrumBallLabel(ball) || appearance.defaultLabel || "Bolita";
    const payoutVal = ball.payout ?? ball.multiplier ?? ball.payoutRate;
    const metaParts = [];
    if (payoutVal !== undefined) metaParts.push(`${payoutVal}x`);
    if (ball.count !== undefined) metaParts.push(`• ${ball.count}`);
    const metaText = metaParts.join(" ");

    return (
      <View
        key={`drum_${idx}`}
        style={[
          styles.drumPill,
          {
            backgroundColor: appearance.pillBg,
            borderColor: appearance.pillBorder,
          },
        ]}
      >
        <View style={styles.drumPillLeft}>
          <View
            style={[
              styles.drumBallDot,
              {
                backgroundColor: appearance.dotColor,
                borderColor: appearance.dotBorder,
              },
            ]}
          />
          <Text
            numberOfLines={1}
            style={[styles.drumPillText, { color: appearance.textColor }]}
          >
            {displayName}
          </Text>
        </View>
        {metaText ? (
          <Text
            style={[styles.drumPillMetaText, { color: appearance.textColor }]}
          >
            {metaText}
          </Text>
        ) : null}
      </View>
    );
  };

  const drumDisplayBalls = useMemo(
    () =>
      drumBalls.length > 0
        ? drumBalls
        : [
            { code: "ROJA", label: "Roja", payout: 200 },
            { code: "GRIS", label: "Gris", payout: 80 },
            { code: "BLANCA", label: "Blanca", payout: 0 },
          ],
    [drumBalls],
  );

  const drumBallRows = useMemo(() => {
    const rows = [];
    for (let i = 0; i < drumDisplayBalls.length; i += 2) {
      rows.push(drumDisplayBalls.slice(i, i + 2));
    }
    return rows;
  }, [drumDisplayBalls]);

  const renderUsageRow = ({ item, index }) => {
    const selection = item.number ?? item.selection ?? item.restricted ?? "--";
    const betType = item.betType ?? item.limitType ?? "ALL";
    const used = Number(item.sold ?? item.usedAmount ?? item.used ?? 0);
    const max = Number(item.limit ?? item.maxAmount ?? 0);
    const remaining =
      item.available !== undefined
        ? Number(item.available)
        : item.remainingAmount !== undefined
        ? Number(item.remainingAmount)
        : Math.max(0, max - used);
    const isExhausted = max > 0 && remaining <= 0;

    return (
      <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
        <View style={[styles.colNum, { flex: 1.1 }]}>
          <View style={styles.numBadge}>
            <Text style={styles.numBadgeText}>[{selection}]</Text>
          </View>
        </View>

        <View style={styles.rowValuesContainer}>
          <View
            style={{
              flex: 1.4,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ScopeBadge scope={item.scope} />
          </View>

          <Text
            style={[styles.cellText, { flex: 1.4, textAlign: "center" }]}
            numberOfLines={1}
          >
            {betType}
          </Text>

          <Text
            style={[styles.cellText, { flex: 1.8, textAlign: "right" }]}
            numberOfLines={1}
          >
            ₡{used.toLocaleString()}
          </Text>

          <Text
            style={[
              styles.cellText,
              styles.cellTextBold,
              { flex: 1.8, textAlign: "right" },
            ]}
            numberOfLines={1}
          >
            {max > 0 ? `₡${max.toLocaleString()}` : "--"}
          </Text>

          <Text
            style={[
              styles.cellText,
              isExhausted
                ? {
                    color: theme.isDarkMode ? "#F87171" : "#EF4444",
                    fontWeight: "700",
                  }
                : {
                    color: theme.isDarkMode ? "#34D399" : "#059669",
                    fontWeight: "700",
                  },
              { flex: 1.8, textAlign: "right" },
            ]}
            numberOfLines={1}
          >
            {max > 0 ? `₡${remaining.toLocaleString()}` : "--"}
          </Text>
        </View>
      </View>
    );
  };

  const renderInfoPanel = () => (
    <ScrollView
      style={[styles.infoColumn, isWideDetail && styles.infoColumnWide]}
      contentContainerStyle={{ gap: 10, paddingBottom: 8 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Card 1: Encabezado, Límites de Apuesta, MultiDraw y Extras */}
      <View style={styles.card}>
        <View style={styles.sorteoHeaderRow}>
          <View
            style={[
              styles.sorteoIconCircle,
              {
                backgroundColor: theme.isDarkMode
                  ? theme.accentTint
                  : `${theme.primary}15`,
              },
            ]}
          >
            <MaterialIcons
              name="confirmation-number"
              size={20}
              color={theme.accentText}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sorteoNameTitle} numberOfLines={1}>
              {sorteo?.name || "Sorteo"}
            </Text>
            <Text style={styles.sorteoSubLabel}>
              {(sorteo?.gameType === "TIEMPOS_V2" ? "TIEMPOS" : sorteo?.gameType) || "TIEMPOS"} • Configuración y pagos
            </Text>
          </View>
        </View>

        {/* Límites Generales */}
        <View style={styles.limitsGrid}>
          <View style={[styles.readOnlyInput, { flex: 1 }]}>
            <Text style={styles.limitItemLabel}>Mín:</Text>
            <Text style={styles.readOnlyInputText}>
              ₡{Number(limits.minBet || 100).toLocaleString()}
            </Text>
          </View>
          <View style={[styles.readOnlyInput, { flex: 1 }]}>
            <Text style={styles.limitItemLabel}>Máx:</Text>
            <Text style={styles.readOnlyInputText}>
              ₡{Number(limits.maxBet || 0).toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={[styles.limitsGrid, { marginTop: 8 }]}>
          <View style={[styles.readOnlyInput, { flex: 1 }]}>
            <Text style={styles.limitItemLabel}>Paso:</Text>
            <Text style={styles.readOnlyInputText}>
              ₡{Number(limits.step || 100).toLocaleString()}
            </Text>
          </View>
          <View style={[styles.readOnlyInput, { flex: 1 }]}>
            <Text style={styles.limitItemLabel}>Máx Tkt:</Text>
            <Text style={styles.readOnlyInputText}>
              ₡{Number(limits.maxTicketTotal || 0).toLocaleString()}
            </Text>
          </View>
        </View>

        {/* Multi-Sorteo (MultiDraw) */}
        <View style={styles.diasSection}>
          <Text style={styles.diasLabel}>Multi-Sorteo (Adelantados)</Text>
          <View style={styles.fieldRow}>
            <View style={[styles.readOnlyInput, { flex: 1, marginRight: 8 }]}>
              <Text style={styles.readOnlyInputText}>
                {multiDraw.enabled ? "Habilitado" : "No disponible"}
              </Text>
            </View>
            {multiDraw.enabled && (
              <>
                <View style={[styles.readOnlyInput, styles.vecesBox]}>
                  <Text
                    style={[styles.readOnlyInputText, styles.vecesInputText]}
                  >
                    {multiDraw.maxDraws || 1}
                  </Text>
                </View>
                <Text style={styles.unitLabel}>sorteos máx.</Text>
              </>
            )}
          </View>
        </View>

        {/* Tómbola Reventados (drum[]) */}
        {(reventadosExtra || drumBalls.length > 0) && (
          <View style={styles.diasSection}>
            <Text style={styles.diasLabel}>Tómbola Reventados (Bolitas)</Text>
            <View style={styles.drumGrid}>
              {drumBallRows.map((pair, rowIdx) => (
                <View key={`drum_row_${rowIdx}`} style={styles.drumGridRow}>
                  {pair.map((ball, colIdx) =>
                    renderDrumBallBadge(ball, rowIdx * 2 + colIdx),
                  )}
                  {pair.length === 1 && <View style={{ flex: 1 }} />}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Pozo Acumulado Lotto */}
        {jackpot ? (
          <View style={styles.diasSection}>
            <Text style={styles.diasLabel}>Pozo Acumulado (Lotto)</Text>
            <View
              style={[
                styles.readOnlyInput,
                {
                  borderColor: theme.isDarkMode
                    ? "rgba(34, 197, 94, 0.35)"
                    : "#A7F3D0",
                  backgroundColor: theme.isDarkMode
                    ? "rgba(34, 197, 94, 0.14)"
                    : "#ECFDF5",
                },
              ]}
            >
              <Text
                style={[
                  styles.readOnlyInputText,
                  {
                    color: theme.isDarkMode ? "#34D399" : "#059669",
                    fontWeight: "800",
                  },
                ]}
              >
                {typeof jackpot === "object"
                  ? `Regular: ₡${Number(jackpot.regular || 0).toLocaleString()} • Revancha: ₡${Number(jackpot.revancha || 0).toLocaleString()}`
                  : `₡${Number(jackpot).toLocaleString()}`}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {/* Botón para pantallas pequeñas (móvil): Ver Uso de Límites y Restringidos */}
      {!isWideDetail && (
        <TouchableOpacity
          style={styles.mobileOpenRestrictionsBtn}
          onPress={() => setRestrictionsModalVisible(true)}
          activeOpacity={0.8}
        >
          <View style={styles.mobileBtnLeft}>
            <View
              style={[
                styles.iconCircleSmall,
                { backgroundColor: theme.accentTint },
              ]}
            >
              <MaterialIcons
                name="shield"
                size={18}
                color={theme.accentText}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mobileBtnTitle}>
                USO DE LÍMITES Y RESTRINGIDOS
              </Text>
              <Text style={styles.mobileBtnSubtitle}>
                {usageList.length > 0
                  ? `${usageList.length} restricciones registradas`
                  : "Consultar números y disponibilidad"}
              </Text>
            </View>
          </View>
          <View style={[styles.countBadge, { backgroundColor: theme.primary }]}>
            <Text style={styles.countBadgeText}>{usageList.length}</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Card 2: Modalidades, Multiplicadores y Comisiones (sellerRates) */}
      <View style={styles.card}>
        <View style={styles.sectionHeaderRow}>
          <MaterialIcons name="percent" size={16} color={theme.accentText} />
          <Text style={styles.sectionHeaderTitle}>
            MODALIDADES, PAGOS Y COMISIONES
          </Text>
        </View>

        {sellerRatesEntries.length === 0 ? (
          <Text style={styles.sorteoSubLabel}>
            Sin tarifas específicas configuradas.
          </Text>
        ) : (
          sellerRatesEntries.map(([betType, rate], idx) => {
            const pVal =
              rate?.payout ?? rate?.payoutMultiplier;
            const pO = rate?.payoutOrden ?? rate?.ordenPayout;
            const pD = rate?.payoutDesorden ?? rate?.desordenPayout;
            const pU = rate?.payoutUltimos ?? rate?.ult2Payout;
            const payoutLabel =
              typeof pVal === "number" && pVal > 0
                ? `${pVal}x`
                : pO && pD
                ? `${pO}/${pD}x`
                : pO && pU
                ? `${pO}/${pU}x`
                : null;

            return (
              <View
                key={betType}
                style={[
                  styles.comisionRow,
                  idx === sellerRatesEntries.length - 1 && {
                    borderBottomWidth: 0,
                    paddingBottom: 0,
                  },
                ]}
              >
                <Text style={styles.comisionLabel}>{betType}</Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {payoutLabel && (
                    <View
                      style={[
                        styles.readOnlyInput,
                        styles.vecesBox,
                        { height: 30, minHeight: 30, marginRight: 0 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.readOnlyInputText,
                          styles.vecesInputText,
                          { fontSize: 12 },
                        ]}
                      >
                        {payoutLabel}
                      </Text>
                    </View>
                  )}
                  <View style={styles.comisionBadge}>
                    <Text style={styles.comisionValue}>
                      {rate?.sellerPercent ?? 0}%
                    </Text>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Card 3: Próximos Sorteos (upcomingDraws[]) */}
      {upcomingDraws.length > 0 && (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <MaterialIcons
              name="event-available"
              size={16}
              color={theme.accentText}
            />
            <Text style={styles.sectionHeaderTitle}>
              PRÓXIMOS SORTEOS ({upcomingDraws.length})
            </Text>
          </View>

          {upcomingDraws.slice(0, 6).map((d, idx) => {
            const isSelected = d.id === activeDraw?.id;
            const closeFormatted = d.closesAt
              ? format(new Date(d.closesAt), "dd/MM hh:mm a", { locale: es })
              : d.drawDay || "";
            return (
              <TouchableOpacity
                key={d.id || idx}
                onPress={() => setSelectedDrawId(d.id)}
                activeOpacity={0.7}
                style={[
                  styles.comisionRow,
                  isSelected && {
                    backgroundColor: theme.isDarkMode
                      ? theme.accentTint
                      : `${theme.primary}12`,
                    borderRadius: 6,
                    marginHorizontal: -4,
                    paddingHorizontal: 4,
                  },
                  idx === Math.min(upcomingDraws.length, 6) - 1 && {
                    borderBottomWidth: 0,
                    paddingBottom: 0,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.comisionLabel,
                    isSelected && { fontWeight: "800", color: theme.accentText },
                  ]}
                  numberOfLines={1}
                >
                  {d.label || d.drawDay || `Sorteo #${d.id}`}
                </Text>
                <View
                  style={[
                    styles.comisionBadge,
                    isSelected && {
                      backgroundColor: theme.primary,
                      ...(theme.isDarkMode && {
                        borderColor: theme.colors.borderStrong,
                      }),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.comisionValue,
                      { fontSize: 11 },
                      isSelected && { color: "#FFFFFF", fontWeight: "700" },
                    ]}
                  >
                    {closeFormatted}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );

  const renderRestrictionsPanel = () => (
    <View style={styles.restrictionsColumn}>
      <View style={styles.tableMetaBar}>
        <View style={styles.tableMetaLeft}>
          <Text style={styles.tableMetaTitle}>USO DE LÍMITES Y RESTRINGIDOS</Text>
          <View style={[styles.countBadge, { backgroundColor: theme.primary }]}>
            <Text style={styles.countBadgeText}>{usageList.length}</Text>
          </View>
        </View>

        {rulesDate || activeDraw?.drawDay ? (
          <View style={styles.datePill}>
            <MaterialIcons
              name="event"
              size={13}
              color={
                theme.isDarkMode ? theme.colors.textSecondary : "#475569"
              }
            />
            <Text style={styles.datePillText}>
              {rulesDate || activeDraw.drawDay}
              {activeDraw?.label ? ` • ${activeDraw.label}` : ""}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.tableCard}>
        <View style={[styles.headerRow, { backgroundColor: theme.primary }]}>
          <Text style={[styles.headerText, { flex: 1.1 }]}>#</Text>
          <View style={styles.headerRowValues}>
            <Text style={[styles.headerText, { flex: 1.4, textAlign: "center" }]}>
              ALCANCE
            </Text>
            <Text style={[styles.headerText, { flex: 1.4, textAlign: "center" }]}>
              MODALIDAD
            </Text>
            <Text style={[styles.headerText, { flex: 1.8, textAlign: "right" }]}>
              VENDIDO
            </Text>
            <Text style={[styles.headerText, { flex: 1.8, textAlign: "right" }]}>
              LÍMITE
            </Text>
            <Text style={[styles.headerText, { flex: 1.8, textAlign: "right" }]}>
              DISPONIBLE
            </Text>
          </View>
        </View>

        {loadingRules ? (
          <View style={styles.emptyTableContainer}>
            <ActivityIndicator size="small" color={theme.accentText} />
            <Text style={styles.emptyTableText}>
              Consultando disponibilidad de límites...
            </Text>
          </View>
        ) : (
          <FlatList
            data={usageList}
            keyExtractor={(_, idx) => idx.toString()}
            renderItem={renderUsageRow}
            nestedScrollEnabled={true}
            contentContainerStyle={
              usageList.length === 0 ? { flexGrow: 1 } : { paddingBottom: 8 }
            }
            ListEmptyComponent={
              <View style={styles.emptyTableContainer}>
                {rulesError ? (
                  <>
                    <MaterialIcons
                      name="error-outline"
                      size={36}
                      color={theme.isDarkMode ? "#F87171" : "#EF4444"}
                    />
                    <Text
                      style={[
                        styles.emptyTableTitle,
                        { color: theme.isDarkMode ? "#F87171" : "#EF4444" },
                      ]}
                    >
                      Error al consultar
                    </Text>
                    <Text style={styles.emptyTableText}>{rulesError}</Text>
                  </>
                ) : (
                  <>
                    <MaterialIcons
                      name="check-circle-outline"
                      size={36}
                      color={
                        theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"
                      }
                    />
                    <Text style={styles.emptyTableTitle}>Sin restricciones</Text>
                    <Text style={styles.emptyTableText}>
                      Todos los números y selecciones tienen cupo disponible para esta edición.
                    </Text>
                  </>
                )}
              </View>
            }
          />
        )}
      </View>
    </View>
  );

  return (
    <View
      style={[
        styles.container,
        !isEmbedded &&
          theme.isDarkMode && { backgroundColor: theme.colors.background },
        isEmbedded && styles.containerEmbedded,
      ]}
    >
      <View
        style={[
          styles.mainWrapper,
          isWideDetail && styles.mainWrapperWide,
          isEmbedded && { padding: 0 },
        ]}
      >
        {renderInfoPanel()}
        {isWideDetail && renderRestrictionsPanel()}
      </View>

      {!isWideDetail && (
        <RestringidosV2Modal
          visible={restrictionsModalVisible}
          onClose={() => setRestrictionsModalVisible(false)}
          selectedSorteo={sorteo}
          draw={activeDraw}
          drawId={activeDraw?.id}
          forceBottomSheet={true}
        />
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  containerEmbedded: {
    backgroundColor: "transparent",
  },
  mainWrapper: {
    flex: 1,
    flexDirection: "column",
    padding: 12,
    gap: 12,
    minHeight: 0,
  },
  mainWrapperWide: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 14,
  },
  infoColumn: {
    flexGrow: 0,
  },
  infoColumnWide: {
    width: 350,
    minWidth: 320,
    flexShrink: 0,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  sorteoHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 10,
  },
  sorteoIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  sorteoNameTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  sorteoSubLabel: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  limitsGrid: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  limitItemLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    marginRight: 6,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  readOnlyInput: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    minHeight: 38,
  },
  readOnlyInputText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
  },
  vecesBox: {
    minWidth: 54,
    paddingHorizontal: 8,
    marginRight: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  vecesInputText: {
    textAlign: "center",
    fontWeight: "800",
  },
  unitLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  diasSection: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  diasLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 8,
  },
  drumGrid: {
    gap: 8,
  },
  drumGridRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  drumPill: {
    flex: 1,
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  drumPillLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  drumBallDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    flexShrink: 0,
  },
  drumPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    flexShrink: 1,
  },
  drumPillMetaText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
    flexShrink: 0,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  sectionHeaderTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
  },
  comisionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  comisionLabel: {
    fontSize: 12,
    color: "#334155",
    fontWeight: "600",
    flex: 1,
    paddingRight: 8,
  },
  comisionBadge: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 54,
    alignItems: "center",
  },
  comisionValue: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
  },
  restrictionsColumn: {
    flex: 1,
    minHeight: 0,
  },
  tableMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 24,
    minHeight: 24,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  tableMetaLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  tableMetaTitle: {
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
  datePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E2E8F0",
    borderRadius: 6,
    paddingHorizontal: 8,
    height: 20,
  },
  datePillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  tableCard: {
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
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  headerRowValues: {
    flex: 8.2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerText: {
    fontWeight: "800",
    fontSize: 10,
    color: "#FFFFFF",
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
  },
  tableRowAlt: {
    backgroundColor: "#F8FAFC",
  },
  colNum: {
    justifyContent: "center",
    alignItems: "flex-start",
  },
  numBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  numBadgeText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  rowValuesContainer: {
    flex: 8.2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cellText: {
    fontSize: 12,
    color: "#334155",
    fontWeight: "500",
  },
  cellTextBold: {
    fontWeight: "700",
    color: "#0F172A",
  },
  percentText: {
    fontWeight: "800",
    color: "#DC2626",
  },
  emptyTableContainer: {
    flex: 1,
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 6,
  },
  emptyTableTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 4,
  },
  emptyTableText: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
    maxWidth: 300,
  },
  mobileOpenRestrictionsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginVertical: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  mobileBtnLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  iconCircleSmall: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileBtnTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  mobileBtnSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
});
