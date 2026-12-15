// screens/SorteoDetalleV2Screen.js

import React, { useEffect, useLayoutEffect, useState } from "react";
import {
  View,
  Text,
  Switch,
  FlatList,
  useWindowDimensions,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { formatHourStr } from "../utils/datetimeUtils";
import { convertNumero, expandRestrictedRules } from "../utils/numeroUtils";

const DIAS_SEMANA = [
  { iso: 1, label: "L" },
  { iso: 2, label: "K" },
  { iso: 3, label: "M" },
  { iso: 4, label: "J" },
  { iso: 5, label: "V" },
  { iso: 6, label: "S" },
  { iso: 7, label: "D" },
];

export default function SorteoDetalleScreen({
  navigation,
  route,
  isEmbedded = false,
}) {
  const { sorteo, userData } = route?.params || {};
  const { theme } = useTheme();

  const [reventar, setReventar] = useState(false);
  const [restricciones, setRestricciones] = useState([]);
  const [fechaConsulta, setFechaConsulta] = useState("");
  const [hora, setHora] = useState("");
  const [loadingRules, setLoadingRules] = useState(false);

  const activeDaysSet = React.useMemo(() => {
    const raw = sorteo?.diasDisponibles;
    if (!Array.isArray(raw)) {
      return new Set([1, 2, 3, 4, 5, 6, 7]);
    }
    return new Set(raw.map((d) => Number(d)).filter((d) => d >= 1 && d <= 7));
  }, [sorteo?.diasDisponibles]);

  const isTodosDays =
    activeDaysSet.size === 7 &&
    [1, 2, 3, 4, 5, 6, 7].every((d) => activeDaysSet.has(d));
  const isEntreSemanaDays =
    activeDaysSet.size === 5 &&
    [1, 2, 3, 4, 5].every((d) => activeDaysSet.has(d));
  const isFinDeSemanaDays =
    activeDaysSet.size === 2 && [6, 7].every((d) => activeDaysSet.has(d));

  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";

  const { width } = useWindowDimensions();
  const isWeb = width > 710;
  // Si está embebido en el panel derecho de SorteosV2Screen, usamos un umbral acorde al espacio disponible
  const isWideDetail = isEmbedded ? width > 1080 : width > 710;

  useEffect(() => {
    if (!sorteo || !userData) return;

    setHora(formatHourStr(sorteo.limitTime));
    if (typeof sorteo?.useReventado === "boolean") {
      setReventar(sorteo.useReventado);
    } else {
      setReventar(false);
    }

    if (!userData?.id || !sorteo?.id) return;

    setLoadingRules(true);
    const endpoint = `${backend_url}/api/v2/restrictedNumbers/status?drawCategoryId=${sorteo.id}&token=${userData.token}`;
    fetch(endpoint)
      .then((res) => res.json())
      .then((data) => {
        if (data && data.rules) {
          if (data.date) setFechaConsulta(data.date);
          else setFechaConsulta("");
          const expandedRules = expandRestrictedRules(data.rules, "number");
          const groupedRules = expandedRules.reduce((acc, rule) => {
            const num = rule.number;
            if (!acc[num] || rule.available < acc[num].available) {
              acc[num] = rule;
            }
            return acc;
          }, {});

          const processed = Object.values(groupedRules)
            .map((rule) => ({
              restricted: rule.number,
              scope: rule.scope,
              limitType: rule.limitType,
              limit: rule.limit,
              percentage: rule.percentage,
            }))
            .sort((a, b) => parseInt(a.restricted, 10) - parseInt(b.restricted, 10));
          setRestricciones(processed);
        } else {
          setRestricciones([]);
          setFechaConsulta("");
        }
      })
      .catch((err) => {
        console.error("Error al cargar restricciones:", err);
        setRestricciones([]);
      })
      .finally(() => {
        setLoadingRules(false);
      });
  }, [sorteo, userData, backend_url]);

  useLayoutEffect(() => {
    if (navigation?.setOptions && sorteo?.name && !isEmbedded) {
      navigation.setOptions({
        title: sorteo.name,
        headerStyle: { backgroundColor: theme.primary },
        headerTintColor: "#fff",
      });
    }
  }, [navigation, sorteo, theme.primary, isEmbedded]);

  const ScopeIcon = ({ scope }) => {
    let iconName = "";
    switch (scope) {
      case "global":
        iconName = "public";
        break;
      case "group":
      case "grupal":
        iconName = "group";
        break;
      case "user":
      case "usuario":
      case "individual":
      case "individuo":
        iconName = "person";
        break;
    }
    if (!iconName) return null;
    return <MaterialIcons name={iconName} size={18} color="#475569" />;
  };

  const renderRestriccion = ({ item, index }) => {
    const isFecha = item.restricted === "{DATE}";
    const displayNum = isFecha
      ? convertNumero(parseInt(new Date().getDate(), 10))
      : item.restricted;

    return (
      <View
        style={[
          styles.tableRow,
          index % 2 === 1 && styles.tableRowAlt,
        ]}
      >
        <View style={[styles.colNum, { flex: 1.1 }]}>
          <View style={styles.numBadge}>
            {isFecha && (
              <Ionicons
                name="calendar-outline"
                size={13}
                color="#0F172A"
                style={{ marginRight: 4 }}
              />
            )}
            <Text style={styles.numBadgeText}>[{displayNum}]</Text>
          </View>
        </View>

        <View style={styles.rowValuesContainer}>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <View style={styles.scopeIconWrap}>
              <ScopeIcon scope={item.scope} />
            </View>
          </View>

          <Text
            style={[styles.cellText, { flex: 2, textAlign: "center" }]}
            numberOfLines={1}
          >
            {item.limitType || "--"}
          </Text>

          <Text
            style={[
              styles.cellText,
              styles.cellTextBold,
              { flex: 2, textAlign: "right" },
            ]}
            numberOfLines={1}
          >
            {item.limit != null
              ? `₡${Number(item.limit).toLocaleString()}`
              : "--"}
          </Text>

          <Text
            style={[
              styles.cellText,
              item.limitType === "percentage" && styles.percentText,
              { flex: 1.2, textAlign: "right" },
            ]}
            numberOfLines={1}
          >
            {item.limitType === "percentage" ? `${item.percentage}%` : "--"}
          </Text>
        </View>
      </View>
    );
  };

  const renderInfoPanel = () => (
    <View
      style={[
        styles.infoColumn,
        isWideDetail && styles.infoColumnWide,
      ]}
    >
      {/* Card Datos del Sorteo */}
      <View style={styles.card}>
        <View style={styles.sorteoHeaderRow}>
          <View style={[styles.sorteoIconCircle, { backgroundColor: `${theme.primary}15` }]}>
            <MaterialIcons name="confirmation-number" size={20} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sorteoNameTitle} numberOfLines={1}>
              {sorteo?.name || "Sorteo"}
            </Text>
            <Text style={styles.sorteoSubLabel}>Configuración y pagos</Text>
          </View>
        </View>

        {/* Fila Hora y Pago Normal */}
        <View style={styles.fieldRow}>
          <View style={[styles.readOnlyInput, { flex: 1, marginRight: 8 }]}>
            <MaterialIcons
              name="schedule"
              size={16}
              color="#64748B"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.readOnlyInputText} numberOfLines={1}>
              {hora}
            </Text>
          </View>

          <View style={[styles.readOnlyInput, styles.vecesBox]}>
            <Text
              style={[styles.readOnlyInputText, styles.vecesInputText]}
              numberOfLines={1}
            >
              {sorteo?.prizeTimes?.toString() || "0"}
            </Text>
          </View>
          <Text style={styles.unitLabel}>veces</Text>
          <View style={styles.circleWhite} />
        </View>

        {/* Fila Usa Reventado */}
        <View style={[styles.fieldRow, { marginTop: 10 }]}>
          <Text style={styles.switchLabel}>Usa Reventado</Text>
          <Switch
            value={reventar}
            disabled={true}
            trackColor={{ false: "#CBD5E1", true: theme.primary }}
            thumbColor="#FFFFFF"
            style={{ marginRight: reventar ? 10 : 0 }}
          />
          {reventar && (
            <>
              <View style={[styles.readOnlyInput, styles.vecesBox]}>
                <Text
                  style={[styles.readOnlyInputText, styles.vecesInputText]}
                  numberOfLines={1}
                >
                  0
                </Text>
              </View>
              <Text style={styles.unitLabel}>veces</Text>
              <View style={styles.circleGray} />
            </>
          )}
        </View>

        {/* Fila Pago Reventado (Bolita Roja) */}
        {reventar && (
          <View style={[styles.fieldRow, styles.fieldRowEnd, { marginTop: 10 }]}>
            <View style={[styles.readOnlyInput, styles.vecesBox]}>
              <Text
                style={[styles.readOnlyInputText, styles.vecesInputText]}
                numberOfLines={1}
              >
                {sorteo?.revPrizeTimes?.toString() || "0"}
              </Text>
            </View>
            <Text style={styles.unitLabel}>veces</Text>
            <View style={styles.circleRed} />
          </View>
        )}

        {/* Días que juega (Solo lectura) */}
        <View style={styles.diasSection} pointerEvents="none">
          <Text style={styles.diasLabel}>Días que juega</Text>

          <View style={styles.diasPresetsRow}>
            {[
              { key: "todos", label: "Todos", active: isTodosDays },
              {
                key: "entre_semana",
                label: "Entre semana",
                active: isEntreSemanaDays,
              },
              {
                key: "fin_de_semana",
                label: "Fin de semana",
                active: isFinDeSemanaDays,
              },
            ].map((preset) => (
              <View
                key={preset.key}
                style={[
                  styles.diasPresetPill,
                  preset.active && {
                    backgroundColor: `${theme.primary}18`,
                    borderColor: theme.primary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.diasPresetText,
                    preset.active && {
                      color: theme.primary,
                      fontWeight: "600",
                    },
                  ]}
                >
                  {preset.label}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.diasBoxesRow}>
            {DIAS_SEMANA.map((day) => {
              const isDayActive = activeDaysSet.has(day.iso);
              return (
                <View
                  key={day.iso}
                  style={[
                    styles.diaBox,
                    isDayActive && {
                      backgroundColor: theme.primary,
                      borderColor: theme.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.diaBoxLetter,
                      isDayActive && styles.diaBoxLetterActive,
                    ]}
                  >
                    {day.label}
                  </Text>
                  {isDayActive && (
                    <MaterialIcons
                      name="check"
                      size={12}
                      color="#FFFFFF"
                      style={styles.diaBoxCheck}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* Card Comisiones */}
      <View style={styles.card}>
        <View style={styles.sectionHeaderRow}>
          <MaterialIcons name="percent" size={16} color={theme.primary} />
          <Text style={styles.sectionHeaderTitle}>COMISIONES</Text>
        </View>

        <View style={styles.comisionRow}>
          <Text style={styles.comisionLabel}>Comisión por venta sencilla</Text>
          <View style={styles.comisionBadge}>
            <Text style={styles.comisionValue}>
              {sorteo?.sellerPercent ?? 0}%
            </Text>
          </View>
        </View>

        <View style={[styles.comisionRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
          <Text style={styles.comisionLabel}>
            Comisión por venta reventados
          </Text>
          <View style={[styles.comisionBadge, styles.comisionBadgeRev]}>
            <Text style={[styles.comisionValue, styles.comisionValueRev]}>
              {sorteo?.revSellerPercent ?? 0}%
            </Text>
          </View>
        </View>
      </View>
    </View>
  );

  const renderRestrictionsPanel = () => (
    <View style={styles.restrictionsColumn}>
      <View style={styles.tableMetaBar}>
        <View style={styles.tableMetaLeft}>
          <Text style={styles.tableMetaTitle}>REGLAS DE RESTRINGIDOS</Text>
          <View style={[styles.countBadge, { backgroundColor: theme.primary }]}>
            <Text style={styles.countBadgeText}>{restricciones.length}</Text>
          </View>
        </View>

        {fechaConsulta ? (
          <View style={styles.datePill}>
            <MaterialIcons name="event" size={13} color="#475569" />
            <Text style={styles.datePillText}>{fechaConsulta}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.tableCard}>
        <View style={[styles.headerRow, { backgroundColor: theme.primary }]}>
          <Text style={[styles.headerText, { flex: 1.1 }]}>#</Text>
          <View style={styles.headerRowValues}>
            <Text style={[styles.headerText, { flex: 1, textAlign: "center" }]}>
              ALCANCE
            </Text>
            <Text style={[styles.headerText, { flex: 2, textAlign: "center" }]}>
              TIPO
            </Text>
            <Text style={[styles.headerText, { flex: 2, textAlign: "right" }]}>
              LÍMITE
            </Text>
            <Text
              style={[styles.headerText, { flex: 1.2, textAlign: "right" }]}
            >
              %
            </Text>
          </View>
        </View>

        {loadingRules ? (
          <View style={styles.emptyTableContainer}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={styles.emptyTableText}>
              Cargando reglas de restringidos...
            </Text>
          </View>
        ) : (
          <FlatList
            data={restricciones}
            keyExtractor={(_, idx) => idx.toString()}
            renderItem={renderRestriccion}
            nestedScrollEnabled={true}
            contentContainerStyle={
              restricciones.length === 0 ? { flexGrow: 1 } : { paddingBottom: 8 }
            }
            ListEmptyComponent={
              <View style={styles.emptyTableContainer}>
                <MaterialIcons name="check-circle-outline" size={36} color="#CBD5E1" />
                <Text style={styles.emptyTableTitle}>Sin restricciones</Text>
                <Text style={styles.emptyTableText}>
                  No hay reglas de números restringidos configuradas para este sorteo.
                </Text>
              </View>
            }
          />
        )}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, isEmbedded && styles.containerEmbedded]}>
      <View
        style={[
          styles.mainWrapper,
          isWideDetail && styles.mainWrapperWide,
          isEmbedded && { padding: 0 },
        ]}
      >
        {renderInfoPanel()}
        {renderRestrictionsPanel()}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
    gap: 10,
  },
  infoColumnWide: {
    width: 340,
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
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  fieldRowEnd: {
    justifyContent: "flex-end",
  },
  readOnlyInput: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
  },
  readOnlyInputText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
  },
  vecesBox: {
    minWidth: 58,
    paddingHorizontal: 10,
    marginRight: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  vecesInputText: {
    textAlign: "center",
    fontWeight: "800",
  },
  unitLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
    marginRight: 8,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  circleWhite: {
    width: 26,
    height: 26,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#94A3B8",
    borderRadius: 13,
  },
  circleGray: {
    width: 26,
    height: 26,
    backgroundColor: "#94A3B8",
    borderWidth: 2,
    borderColor: "#CBD5E1",
    borderRadius: 13,
  },
  circleRed: {
    width: 26,
    height: 26,
    backgroundColor: "#DC2626",
    borderWidth: 2,
    borderColor: "#FCA5A5",
    borderRadius: 13,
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
  diasPresetsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  diasPresetPill: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  diasPresetText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#1E293B",
  },
  diasBoxesRow: {
    flexDirection: "row",
    gap: 5,
  },
  diaBox: {
    flex: 1,
    height: 44,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  diaBoxLetter: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
    lineHeight: 16,
  },
  diaBoxLetterActive: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  diaBoxCheck: {
    marginTop: 1,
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
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  comisionLabel: {
    fontSize: 13,
    color: "#334155",
    fontWeight: "500",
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
  comisionBadgeRev: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  comisionValue: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  comisionValueRev: {
    color: "#DC2626",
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
    flex: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerText: {
    fontWeight: "800",
    fontSize: 11,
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
    flex: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scopeIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: {
    fontSize: 13,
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
  },
});
