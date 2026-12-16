/* global setTimeout, clearTimeout */
import React, { useCallback, useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  useWindowDimensions,
  Platform,
  ActivityIndicator,
  Keyboard,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from "react-native";
import { Provider, Portal } from "react-native-paper";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { startOfWeek, startOfMonth, format } from "date-fns";
import { es } from "date-fns/locale";
import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";

import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useSnackbar } from "../context/SnackbarContext";
import { useV2Catalog } from "../context/V2CatalogContext";
import { toLocalMidnight, formatDate } from "../utils/datetimeUtils";
import { getServerNow, formatGamesApiError } from "../utils/v2/gamesApiClient";
import {
  fetchFinancialReportForRange,
  fetchPrizesForDraw,
  fetchLegacyPrizesForDraw,
} from "../utils/v2/v2FinancialCalculator";
import {
  getReventadosDrumBalls,
  findDrumBall,
  resolveDrumBallAppearance,
} from "../utils/v2/reventadosDrumUtils";
import HistorialResumenV2Modal from "../components/v2/HistorialResumenV2Modal";
import HistorialTicketsPremiadosV2Modal from "../components/v2/HistorialTicketsPremiadosV2Modal";
import { useTour } from "../context/TourContext";
import ShowcaseSpotlight from "../components/showcase/ShowcaseSpotlight";

// Helper para banderas y países de sorteos
const getCountryInfo = (name = "") => {
  const lower = name.toLowerCase();
  if (
    lower.includes("tica") ||
    lower.includes("nuevos") ||
    lower.includes("monazos") ||
    lower.includes("lotto")
  ) {
    return { flag: "🇨🇷", country: "Costa Rica", color: "#1B8755" };
  }
  if (
    lower.includes("nica") ||
    lower.includes("diaria") ||
    lower.includes("loto") ||
    lower.includes("juga")
  ) {
    return { flag: "🇳🇮", country: "Nicaragua", color: "#2563EB" };
  }
  if (
    lower.includes("primera") ||
    lower.includes("real") ||
    lower.includes("domi") ||
    lower.includes("gana") ||
    lower.includes("loteka")
  ) {
    return { flag: "🇩🇴", country: "Rep. Dominicana", color: "#D96B27" };
  }
  if (lower.includes("honduras") || lower.includes("hond")) {
    return { flag: "🇭🇳", country: "Honduras", color: "#0D9488" };
  }
  if (lower.includes("panama") || lower.includes("pan")) {
    return { flag: "🇵🇦", country: "Panamá", color: "#7C3AED" };
  }
  return { flag: "🎲", country: "Sorteo", color: "#475569" };
};

const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return "₡" + Math.round(num).toLocaleString("es-CR");
};

export default function HistorialV2Screen({ navigation }) {
  const { showSnackbar, showConfirm } = useSnackbar();
  const { theme, paperTheme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { logout, userData } = useAuth();
  const { sorteos, refreshCatalog, backendUrl, token, apiCall } =
    useV2Catalog();

  const { width } = useWindowDimensions();
  const isMediumScreen = width >= 768;

  // Estados de fechas (Por defecto: Mes actual)
  const [fechaDesde, setfechaDesde] = useState(() =>
    toLocalMidnight(startOfMonth(getServerNow())),
  );
  const [fechaHasta, setfechaHasta] = useState(() =>
    toLocalMidnight(getServerNow()),
  );
  const [activePreset, setActivePreset] = useState("mes"); // "hoy" | "semana" | "mes" | "custom"
  const [showCustomDates, setShowCustomDates] = useState(false);

  const [showPickerDesde, setShowPickerDesde] = useState(false);
  const [showPickerHasta, setShowPickerHasta] = useState(false);

  // Estados de datos
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [payingPrizeId, setPayingPrizeId] = useState(null);

  // Totales del periodo
  const [ventaTotalFloat, setVentaTotalFloat] = useState(0);
  const [comisionTotalFloat, setcomisionTotalFloat] = useState(0);
  const [premiosTotalFloat, setpremiosTotalFloat] = useState(0);
  const [freePlayTotalFloat, setFreePlayTotalFloat] = useState(0);
  const [movimientosTotalFloat, setMovimientosTotalFloat] = useState(0);
  const [total, setTotal] = useState(0);

  // Modales
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogTicketsPremiadosVisible, setDialogTicketsPremiadosVisible] =
    useState(false);
  const [selectedRowKey, setSelectedRowKey] = useState(null);
  const selectedRowKeyRef = useRef(null);
  useEffect(() => {
    selectedRowKeyRef.current = selectedRowKey;
  }, [selectedRowKey]);
  const [tiemposPremiados, setTiemposPremiados] = useState([]);
  const [currentDrawTitle, setCurrentDrawTitle] = useState("");

  // Showcase Tour: Ver premiados usando el botón PREMIOS
  const isFocused = useIsFocused();
  const { isStepPending, markStepCompleted } = useTour();
  const firstPremiosBtnRef = useRef(null);
  const flatListRef = useRef(null);
  const [premiosShowcaseVisible, setPremiosShowcaseVisible] = useState(false);

  const firstPrizeIndex = useMemo(
    () =>
      items.findIndex(
        (r) =>
          r.rowType === "draw" &&
          (r.totalPrizes > 0 ||
            r.hasPrizes ||
            r.prizesCount > 0 ||
            (Array.isArray(r.prizesList) && r.prizesList.length > 0)),
      ),
    [items],
  );
  const firstPrizeRow = firstPrizeIndex >= 0 ? items[firstPrizeIndex] : null;

  useEffect(() => {
    if (
      !isFocused ||
      loading ||
      !firstPrizeRow ||
      dialogVisible ||
      dialogTicketsPremiadosVisible ||
      !isStepPending("historial_v2_premios_button")
    ) {
      setPremiosShowcaseVisible(false);
      return;
    }

    let cancelled = false;
    let timer1 = null;
    let timer2 = null;

    const scrollTargetIntoView = () => {
      if (firstPrizeIndex > 0 && flatListRef.current) {
        try {
          flatListRef.current.scrollToIndex({
            index: firstPrizeIndex,
            animated: false,
            viewPosition: 0.35,
          });
        } catch (_e) {
          flatListRef.current.scrollToOffset({
            offset: Math.max(0, firstPrizeIndex * 116 - 90),
            animated: false,
          });
        }
      }
    };

    scrollTargetIntoView();

    timer1 = setTimeout(() => {
      if (cancelled) return;
      if (Platform.OS === "web") {
        const el = firstPremiosBtnRef.current?._node || firstPremiosBtnRef.current;
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "center", behavior: "auto" });
        }
      }
      timer2 = setTimeout(() => {
        if (!cancelled) {
          setPremiosShowcaseVisible(true);
        }
      }, 260);
    }, 450);

    return () => {
      cancelled = true;
      if (timer1) clearTimeout(timer1);
      if (timer2) clearTimeout(timer2);
    };
  }, [
    isFocused,
    loading,
    firstPrizeRow,
    firstPrizeIndex,
    dialogVisible,
    dialogTicketsPremiadosVisible,
    isStepPending,
  ]);

  const handleDismissPremiosShowcase = useCallback(() => {
    setPremiosShowcaseVisible(false);
    markStepCompleted("historial_v2_premios_button");
  }, [markStepCompleted]);

  const handleOpenPremiosFromShowcase = useCallback(() => {
    setPremiosShowcaseVisible(false);
    markStepCompleted("historial_v2_premios_button");
    if (firstPrizeRow) {
      openTicketsModal(firstPrizeRow);
    }
  }, [markStepCompleted, firstPrizeRow]);

  // Selección de presets rápidos
  const handleSelectPreset = (preset) => {
    setActivePreset(preset);
    const hoy = getServerNow();

    if (preset === "hoy") {
      setShowCustomDates(false);
      setfechaDesde(toLocalMidnight(hoy));
      setfechaHasta(toLocalMidnight(hoy));
    } else if (preset === "semana") {
      setShowCustomDates(false);
      const inicio = startOfWeek(hoy, { weekStartsOn: 1 });
      setfechaDesde(toLocalMidnight(inicio));
      setfechaHasta(toLocalMidnight(hoy));
    } else if (preset === "mes") {
      setShowCustomDates(false);
      const inicio = startOfMonth(hoy);
      setfechaDesde(toLocalMidnight(inicio));
      setfechaHasta(toLocalMidnight(hoy));
    } else if (preset === "custom") {
      setShowCustomDates((prev) => !prev);
    }
  };

  const handleFechaDesdeChange = (event, selectedDate) => {
    setShowPickerDesde(false);
    if (event?.type === "dismissed") return;
    if (selectedDate) setfechaDesde(selectedDate);
  };

  const handleFechaHastaChange = (event, selectedDate) => {
    setShowPickerHasta(false);
    if (event?.type === "dismissed") return;
    if (selectedDate) setfechaHasta(selectedDate);
  };

  const actualizaHistorial = useCallback(async () => {
    if (!fechaDesde || !fechaHasta || !backendUrl || !token) return;
    setLoading(true);
    try {
      const fromDateStr = formatDate(fechaDesde, "yyyy-MM-dd");
      const toDateStr = formatDate(fechaHasta, "yyyy-MM-dd");

      const report = await fetchFinancialReportForRange({
        backendUrl,
        token,
        fromDateStr,
        toDateStr,
        catalogSorteos: sorteos,
        userId: userData?.id,
        includeBanking: true,
      });

      // El acumulado (sorteos + movimientos bancarios, con reinicio por
      // "cuenta liquidada") ya viene calculado cronológicamente en el reporte.
      const finalRows = report.rows || [];

      setItems(finalRows);
      setVentaTotalFloat(report.totals.ventaTotal);
      setcomisionTotalFloat(report.totals.comisionTotal);
      setpremiosTotalFloat(report.totals.premiosTotal);
      setFreePlayTotalFloat(report.totals.freePlayTotal);
      setMovimientosTotalFloat(report.totals.movimientosTotal || 0);
      setTotal(report.totals.balanceNeto);

      if (report.bankingError) {
        showSnackbar(
          "⚠️ No se pudieron cargar los pagos/movimientos. El total puede estar incompleto.",
          3,
        );
      }

      if (selectedRowKeyRef.current) {
        const updatedRow = finalRows.find(
          (r) => r.key === selectedRowKeyRef.current,
        );
        if (updatedRow) {
          if (
            Array.isArray(updatedRow.prizesList) &&
            updatedRow.prizesList.length > 0
          ) {
            setTiemposPremiados(updatedRow.prizesList);
          } else if (updatedRow.drawId) {
            const loadedPrizes = updatedRow.isLegacy
              ? await fetchLegacyPrizesForDraw({
                  backendUrl,
                  token,
                  drawId: updatedRow.drawId,
                }).catch(() => [])
              : await fetchPrizesForDraw({
                  backendUrl,
                  token,
                  drawId: updatedRow.drawId,
                  drawObj: updatedRow,
                }).catch(() => []);
            setTiemposPremiados(loadedPrizes);
          }
        }
      }
    } catch (err) {
      if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        if (logout) logout();
        setItems([]);
        return;
      }
      showSnackbar(formatGamesApiError(err), 3);
    } finally {
      setLoading(false);
    }
  }, [
    fechaDesde,
    fechaHasta,
    backendUrl,
    token,
    sorteos,
    userData?.id,
    showSnackbar,
    logout,
  ]);

  // useFocusEffect se vuelve a ejecutar cuando cambia actualizaHistorial
  // (p. ej. al cambiar fechas), por lo que no hace falta un useEffect extra.
  useFocusEffect(
    useCallback(() => {
      if (sorteos.length === 0) {
        refreshCatalog(true);
      }
      actualizaHistorial();
    }, [actualizaHistorial, sorteos.length, refreshCatalog]),
  );

  // Configuración del Header de Navegación
  React.useLayoutEffect(() => {
    if (!navigation?.setOptions) return;
    navigation.setOptions({
      title: "HISTORIAL",
      headerStyle: {
        backgroundColor: theme.primary,
        ...(theme.isDarkMode && {
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.headerBorder,
        }),
      },
      headerTintColor: "#fff",
      headerRight: () => (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <TouchableOpacity
            onPress={actualizaHistorial}
            style={{ marginRight: 16 }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialIcons name="refresh" size={24} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setDialogVisible(true)}
            style={{ marginRight: 16 }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialIcons name="analytics" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      ),
    });
  }, [
    navigation,
    theme.primary,
    theme.isDarkMode,
    theme.colors.headerBorder,
    actualizaHistorial,
  ]);

  const openTicketsModal = async (row) => {
    Keyboard.dismiss();
    setSelectedRowKey(row.key);
    const editionLabel = String(row.label || "").trim();
    const sorteoDisplayName =
      editionLabel &&
      !String(row.sorteoName || "")
        .toLowerCase()
        .includes(editionLabel.toLowerCase())
        ? `${row.sorteoName} - ${editionLabel}`
        : row.sorteoName;
    setCurrentDrawTitle(
      `${sorteoDisplayName}${row.drawDay ? ` (${row.drawDay})` : ""}`,
    );

    if (Array.isArray(row.prizesList) && row.prizesList.length > 0) {
      setTiemposPremiados(row.prizesList);
      setDialogTicketsPremiadosVisible(true);
      return;
    }

    setTiemposPremiados([]);
    setDialogTicketsPremiadosVisible(true);
    if (!row.drawId || !backendUrl || !token) return;

    try {
      setLoading(true);
      const loadedPrizes = row.isLegacy
        ? await fetchLegacyPrizesForDraw({
            backendUrl,
            token,
            drawId: row.drawId,
          })
        : await fetchPrizesForDraw({
            backendUrl,
            token,
            drawId: row.drawId,
            drawObj: row,
          });
      setTiemposPremiados(loadedPrizes);
      setItems((prev) =>
        prev.map((it) =>
          it.key === row.key
            ? {
                ...it,
                prizesList: loadedPrizes,
                prizesCount: loadedPrizes.length,
              }
            : it,
        ),
      );
    } catch (err) {
      if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        if (logout) logout();
        return;
      }
      showSnackbar(formatGamesApiError(err), 3);
    } finally {
      setLoading(false);
    }
  };

  const handlePayPrizeFromModal = async (prize) => {
    if (!prize?.id || payingPrizeId) return;
    setPayingPrizeId(prize.id);
    try {
      if (prize.isLegacy) {
        const base = String(backendUrl || "").replace(/\/+$/, "");
        const response = await fetch(
          `${base}/api/ticketPrize/${encodeURIComponent(
            prize.id,
          )}?token=${encodeURIComponent(token)}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...prize,
              isPaid: true,
              paymentMethod: "Efectivo",
            }),
          },
        );
        if (response.status === 401 || response.status === 403) {
          showSnackbar("⚠️ El usuario no tiene permisos.", 3);
          if (logout) logout();
          return;
        }
        if (response.status !== 200) {
          showSnackbar("⚠️ Error al marcar como pagado", 3);
          return;
        }
      } else {
        await apiCall({
          path: `/prizes/${prize.id}/pay`,
          method: "POST",
        });
      }
      showSnackbar(`✅ Premio del ticket #${prize.ticketId} pagado.`, 1);
      await actualizaHistorial();
    } catch (err) {
      if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        if (logout) logout();
        return;
      }
      showSnackbar(formatGamesApiError(err), 3);
    } finally {
      setPayingPrizeId(null);
    }
  };

  const renderMovementItem = (row) => {
    const amount = Number(row.amount || 0);
    const positive = amount >= 0;
    const accentColor = positive
      ? theme.isDarkMode
        ? "#4ADE80"
        : "#16A34A"
      : theme.isDarkMode
        ? "#F87171"
        : "#DC2626";
    const chipBgColor = positive
      ? theme.isDarkMode
        ? "rgba(34, 197, 94, 0.16)"
        : "#DCFCE7"
      : theme.isDarkMode
        ? "rgba(239, 68, 68, 0.18)"
        : "#FEE2E2";
    const chipBorderColor = positive
      ? theme.isDarkMode
        ? "rgba(34, 197, 94, 0.38)"
        : "#86EFAC"
      : theme.isDarkMode
        ? "rgba(239, 68, 68, 0.4)"
        : "#FCA5A5";
    const chipTextColor = positive
      ? theme.isDarkMode
        ? "#4ADE80"
        : "#15803D"
      : theme.isDarkMode
        ? "#F87171"
        : "#B91C1C";
    const chipLabel = positive ? "PAGO RECIBIDO" : "PAGO ENVIADO";

    const dateObj = row.date instanceof Date ? row.date : new Date(row.date);
    const dateLabel = Number.isNaN(dateObj.getTime())
      ? ""
      : format(dateObj, "dd/MM/yyyy • hh:mm a", { locale: es }).toUpperCase();
    const title =
      row.description || row.referenceNumber || "Movimiento de cuenta";

    return (
      <View style={[styles.itemRowCard, { borderLeftColor: accentColor }]}>
        <View style={styles.itemMainRow}>
          <View style={styles.itemTitleSpan}>
            <View style={styles.itemHeaderLeftGroup}>
              <View
                style={[
                  styles.itemIconBox,
                  { backgroundColor: accentColor + "1A" },
                ]}
              >
                <MaterialIcons
                  name="account-balance"
                  size={18}
                  color={accentColor}
                />
              </View>

              <View style={styles.itemTitleTextWrap}>
                <Text style={styles.itemTitle} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.itemSubtitle} numberOfLines={1}>
                  {dateLabel}
                  {row.referenceNumber && row.referenceNumber !== title
                    ? ` • Ref. ${row.referenceNumber}`
                    : ""}
                </Text>
                {row.cancelDebt && (
                  <View style={styles.cancelDebtBadge}>
                    <Text style={styles.cancelDebtText}>CUENTA LIQUIDADA</Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={styles.itemChipAlignSlot}>
            <View
              style={[
                styles.movementChip,
                {
                  backgroundColor: chipBgColor,
                  borderColor: chipBorderColor,
                },
              ]}
            >
              <Text
                style={[styles.movementChipText, { color: chipTextColor }]}
              >
                {chipLabel}
              </Text>
            </View>
          </View>

          <View style={styles.itemAmountCol}>
            <Text style={styles.metricCellLabel}>MONTO</Text>
            <Text
              style={[
                styles.itemMainAmount,
                { color: accentColor },
              ]}
            >
              {positive ? "+" : "-"}
              {formatCurrency(Math.abs(amount))}
            </Text>
            <Text style={styles.acumuladoInline}>
              Acum. {formatCurrency(row.acumulado ?? 0)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderDrawResultChips = (row) => {
    const result = row.result;
    const gameType = row.gameType || "TIEMPOS_V2";

    if (!result) {
      if (!row.resultSummary) return null;
      const summaryParts = String(row.resultSummary)
        .split("•")
        .map((s) => s.trim())
        .filter(Boolean);
      const firstLine = summaryParts[0] || row.resultSummary;
      const secondLine = summaryParts.slice(1).join(" • ");
      return (
        <View style={styles.resultTwoLinesCol}>
          <View style={styles.resultLineRow}>
            <View style={styles.resultPillDark}>
              <Text style={styles.resultPillDarkText}>
                {String(firstLine).startsWith("#") ? firstLine : `#${firstLine}`}
              </Text>
            </View>
          </View>
          {secondLine ? (
            <View style={styles.resultLineRow}>
              <Text style={styles.resultSecondLineFallback} numberOfLines={1}>
                {secondLine}
              </Text>
            </View>
          ) : null}
        </View>
      );
    }

    if (gameType === "TIEMPOS_V2" || result.number !== undefined) {
      const catSorteo = sorteos.find((s) => s.id === row.sorteoId) || null;
      const drumBalls = getReventadosDrumBalls(catSorteo);
      const matchedBall = result.ball
        ? findDrumBall(drumBalls, result.ball)
        : null;
      const ballMeta = result.ball
        ? resolveDrumBallAppearance(
            matchedBall || { code: result.ball, label: result.ball },
          )
        : null;

      const hasBall = Boolean(result.ball && ballMeta);
      const hasMega =
        result.megaNumber !== undefined && result.megaNumber !== null;
      const hasMulti =
        result.multiplier !== undefined && result.multiplier !== null;
      const hasSecondLine = hasBall || hasMega || hasMulti;

      return (
        <View style={styles.resultTwoLinesCol}>
          {/* Línea 1: Número premiado (#23) */}
          <View style={styles.resultLineRow}>
            <View style={styles.resultPillDark}>
              <Text style={styles.resultPillDarkText}>
                #{String(result.number ?? "--").padStart(2, "0")}
              </Text>
            </View>
          </View>

          {/* Línea 2: Bolita (solo círculo con color) / Mega / Multiplicador */}
          {hasSecondLine ? (
            <View style={styles.resultLineRow}>
              {hasBall ? (
                <View
                  style={[
                    styles.ballColorOnlyCircle,
                    {
                      backgroundColor: ballMeta.dotColor,
                      borderColor: ballMeta.dotBorder,
                    },
                  ]}
                />
              ) : null}

              {hasMega ? (
                <View style={styles.resultPillMega}>
                  <Text style={styles.resultPillMegaText} numberOfLines={1}>
                    ⚡ {result.megaNumber}
                  </Text>
                </View>
              ) : null}

              {hasMulti ? (
                <View
                  style={[
                    styles.resultPillMulti,
                    theme.isDarkMode && {
                      backgroundColor: "rgba(99, 102, 241, 0.18)",
                      borderColor: "rgba(129, 140, 248, 0.4)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.resultPillMultiText,
                      theme.isDarkMode && { color: "#A5B4FC" },
                    ]}
                    numberOfLines={1}
                  >
                    ✖️ {result.multiplier}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      );
    }

    if (gameType === "MONAZOS" || Array.isArray(result.digits)) {
      const digits = Array.isArray(result.digits) ? result.digits : [];
      return (
        <View style={styles.resultTwoLinesCol}>
          <View style={styles.resultLineRow}>
            <View style={styles.resultPillDark}>
              <Text style={styles.resultPillDarkText}>
                #{digits.join("-") || "--"}
              </Text>
            </View>
          </View>
        </View>
      );
    }

    if (gameType === "LOTTO" || Array.isArray(result.numbers)) {
      const lottoNums = Array.isArray(result.numbers) ? result.numbers : [];
      const revanchaNums = Array.isArray(result.revancha)
        ? result.revancha
        : [];
      return (
        <View style={styles.resultTwoLinesCol}>
          <View style={styles.resultLottoRow}>
            {lottoNums.map((n, idx) => (
              <View key={`l-${idx}`} style={styles.lottoBallEmerald}>
                <Text style={styles.lottoBallText}>
                  {String(n).padStart(2, "0")}
                </Text>
              </View>
            ))}
          </View>
          {revanchaNums.length > 0 ? (
            <View style={styles.resultLottoRow}>
              {revanchaNums.map((n, idx) => (
                <View key={`r-${idx}`} style={styles.lottoBallPurple}>
                  <Text style={styles.lottoBallText}>
                    {String(n).padStart(2, "0")}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      );
    }

    if (row.resultSummary) {
      return (
        <View style={styles.resultTwoLinesCol}>
          <View style={styles.resultLineRow}>
            <View style={styles.resultPillDark}>
              <Text style={styles.resultPillDarkText}>#{row.resultSummary}</Text>
            </View>
          </View>
        </View>
      );
    }

    return null;
  };

  const renderItem = ({ item: row }) => {
    if (row.rowType === "movement") return renderMovementItem(row);

    const countryInfo = getCountryInfo(row.sorteoName);
    const accentColor = countryInfo.color || theme.primary;

    const mainAmount = Number(row.netBalance || 0);
    const mainPositive = mainAmount >= 0;

    const drawHourFormatted = row.drawAt
      ? format(new Date(row.drawAt), "hh:mm a", { locale: es }).toUpperCase()
      : row.label || "";

    const formattedDay = row.drawDay
      ? row.drawDay.split("-").reverse().join("/")
      : "";

    const editionLabel = String(row.label || "").trim();
    const sorteoDisplayName =
      editionLabel &&
      !String(row.sorteoName || "")
        .toLowerCase()
        .includes(editionLabel.toLowerCase())
        ? `${row.sorteoName} - ${editionLabel}`
        : row.sorteoName;

    const resultNode = renderDrawResultChips(row);
    const hasDrawPrizes = Boolean(
      row.totalPrizes > 0 ||
        row.hasPrizes ||
        row.prizesCount > 0 ||
        (Array.isArray(row.prizesList) && row.prizesList.length > 0),
    );

    return (
      <View style={[styles.itemRowCard, { borderLeftColor: accentColor }]}>
        <View style={styles.itemMainRow}>
          {/* Título (con bandera) y fecha */}
          <View style={styles.itemTitleSpan}>
            <View style={styles.itemTitleTextWrap}>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {countryInfo.flag} {sorteoDisplayName}
              </Text>
              <Text style={styles.itemSubtitle} numberOfLines={1}>
                {formattedDay}
                {drawHourFormatted ? ` • ${drawHourFormatted}` : ""}
                {row.ticketsCount ? ` • ${row.ticketsCount} tkt` : ""}
              </Text>
            </View>
          </View>

          {/* Monto principal + Acumulado */}
          <View style={styles.itemAmountCol}>
            <Text style={styles.metricCellLabel} numberOfLines={1}>
              SUBTOTAL
            </Text>
            <Text
              style={[
                styles.itemMainAmount,
                {
                  color: mainPositive
                    ? theme.isDarkMode
                      ? "#4ADE80"
                      : "#16A34A"
                    : theme.isDarkMode
                      ? "#F87171"
                      : "#DC2626",
                },
              ]}
            >
              {formatCurrency(mainAmount)}
            </Text>
            <Text style={styles.acumuladoInline}>
              Acum. {formatCurrency(row.acumulado ?? mainAmount)}
            </Text>
          </View>
        </View>

        {/* Franja inferior de 4 columnas fijas: VENTA, COMISIÓN, PREMIOS (tocable si hay premios) y Números Premiados (2 líneas) */}
        <View style={styles.drawMetricsStrip}>
          <View style={styles.metricCell}>
            <Text style={styles.metricCellLabel} numberOfLines={1}>
              VENTA
            </Text>
            <Text
              style={styles.metricCellValue}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {formatCurrency(row.totalSold)}
            </Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.metricCellLabel} numberOfLines={1}>
              COMISIÓN
            </Text>
            <Text
              style={styles.metricCellValue}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {formatCurrency(row.commission)}
            </Text>
          </View>
          {hasDrawPrizes ? (
            <TouchableOpacity
              ref={row.key === firstPrizeRow?.key ? firstPremiosBtnRef : undefined}
              collapsable={false}
              style={[styles.metricCell, styles.metricCellPremiosInteractive]}
              onPress={() => openTicketsModal(row)}
              activeOpacity={0.65}
            >
              <Text
                style={[
                  styles.metricCellLabel,
                  { color: theme.isDarkMode ? "#F87171" : "#DC2626" },
                ]}
                numberOfLines={1}
              >
                PREMIOS
              </Text>
              <Text
                style={[styles.metricCellValue, styles.metricCellValuePremiosLink]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {formatCurrency(row.totalPrizes)}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.metricCell}>
              <Text style={styles.metricCellLabel} numberOfLines={1}>
                PREMIOS
              </Text>
              <Text
                style={[
                  styles.metricCellValue,
                  {
                    color: theme.isDarkMode
                      ? theme.colors.textSecondary
                      : "#475569",
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {formatCurrency(row.totalPrizes)}
              </Text>
            </View>
          )}
          <View style={styles.metricCellResult}>{resultNode}</View>
        </View>
      </View>
    );
  };

  const balancePeriodo =
    ventaTotalFloat - comisionTotalFloat - premiosTotalFloat;

  return (
    <Provider theme={paperTheme}>
      <View style={styles.container}>
        {loading && (
          <TouchableWithoutFeedback onPress={() => {}}>
            <View
              style={[
                styles.loadingOverlay,
                theme.isDarkMode && { backgroundColor: theme.colors.backdrop },
              ]}
            >
              <ActivityIndicator size="large" color={theme.accentText} />
            </View>
          </TouchableWithoutFeedback>
        )}

        <View
          style={[
            styles.contentWrapper,
            isMediumScreen && styles.contentWrapperWide,
          ]}
        >
          {/* PANEL IZQUIERDO: Card de Filtros + Card de KPIs */}
          <View
            style={
              isMediumScreen
                ? [styles.leftPanel, width < 960 && styles.leftPanelCompact]
                : styles.topPanelMobile
            }
          >
            {/* 1. CARD DE FILTROS RÁPIDOS Y FECHAS */}
            <View style={styles.filterCard}>
              <View style={styles.segmentedControl}>
                <TouchableOpacity
                  style={[
                    styles.segmentedTab,
                    activePreset === "mes" && styles.segmentedTabActive,
                    activePreset === "mes" &&
                      theme.isDarkMode && {
                        backgroundColor: theme.colors.surfaceMuted,
                      },
                  ]}
                  onPress={() => handleSelectPreset("mes")}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      activePreset === "mes" && {
                        color: theme.accentText,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    Mes Actual
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentedTab,
                    activePreset === "semana" && styles.segmentedTabActive,
                    activePreset === "semana" &&
                      theme.isDarkMode && {
                        backgroundColor: theme.colors.surfaceMuted,
                      },
                  ]}
                  onPress={() => handleSelectPreset("semana")}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      activePreset === "semana" && {
                        color: theme.accentText,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    Esta Semana
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentedTab,
                    activePreset === "hoy" && styles.segmentedTabActive,
                    activePreset === "hoy" &&
                      theme.isDarkMode && {
                        backgroundColor: theme.colors.surfaceMuted,
                      },
                  ]}
                  onPress={() => handleSelectPreset("hoy")}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      activePreset === "hoy" && {
                        color: theme.accentText,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    Hoy
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentedTabIcon,
                    (showCustomDates || activePreset === "custom") &&
                      styles.segmentedTabActive,
                    (showCustomDates || activePreset === "custom") &&
                      theme.isDarkMode && {
                        backgroundColor: theme.colors.surfaceMuted,
                      },
                  ]}
                  onPress={() => handleSelectPreset("custom")}
                  activeOpacity={0.7}
                >
                  <MaterialIcons
                    name="date-range"
                    size={18}
                    color={
                      showCustomDates || activePreset === "custom"
                        ? theme.accentText
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              </View>

              {showCustomDates && (
                <View style={styles.customDateRow}>
                  {Platform.OS === "web" ? (
                    <>
                      <View style={styles.webDateItem}>
                        <DatePickerWeb
                          value={fechaDesde}
                          label="DESDE"
                          isDropdown={true}
                          onChange={(d) => d && setfechaDesde(d)}
                        />
                      </View>
                      <View style={styles.webDateItem}>
                        <DatePickerWeb
                          value={fechaHasta}
                          label="HASTA"
                          isDropdown={true}
                          onChange={(d) => d && setfechaHasta(d)}
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      <Pressable
                        style={styles.nativeDateButton}
                        onPress={() => setShowPickerDesde(true)}
                      >
                        <MaterialIcons
                          name="event"
                          size={16}
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#64748B"
                          }
                        />
                        <Text style={styles.nativeDateText}>
                          {formatDate(fechaDesde, "dd/MM/yyyy")}
                        </Text>
                      </Pressable>

                      <Pressable
                        style={styles.nativeDateButton}
                        onPress={() => setShowPickerHasta(true)}
                      >
                        <MaterialIcons
                          name="event"
                          size={16}
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#64748B"
                          }
                        />
                        <Text style={styles.nativeDateText}>
                          {formatDate(fechaHasta, "dd/MM/yyyy")}
                        </Text>
                      </Pressable>

                      {showPickerDesde && (
                        <DateTimePicker
                          value={fechaDesde}
                          mode="date"
                          display={
                            Platform.OS === "android" ? "calendar" : "spinner"
                          }
                          onChange={handleFechaDesdeChange}
                        />
                      )}
                      {showPickerHasta && (
                        <DateTimePicker
                          value={fechaHasta}
                          mode="date"
                          display={
                            Platform.OS === "android" ? "calendar" : "spinner"
                          }
                          onChange={handleFechaHastaChange}
                        />
                      )}
                    </>
                  )}
                </View>
              )}
            </View>

            {/* 2. CARD DE KPIS (Grid 2x2 limpio con divisores internos) */}
            <View style={styles.kpiCardUnified}>
              <View style={styles.kpiGridRow}>
                <View style={[styles.kpiCell, styles.kpiCellRightBorder]}>
                  <Text style={styles.kpiLabel}>Balance</Text>
                  <Text
                    style={[
                      styles.kpiAmountMain,
                      {
                        color:
                          balancePeriodo >= 0
                            ? theme.isDarkMode
                              ? "#4ADE80"
                              : "#16A34A"
                            : theme.isDarkMode
                              ? "#F87171"
                              : "#DC2626",
                      },
                    ]}
                  >
                    {formatCurrency(balancePeriodo)}
                  </Text>
                </View>

                <View style={styles.kpiCell}>
                  <Text style={styles.kpiLabel}>Venta</Text>
                  <Text style={styles.kpiAmountDark}>
                    {formatCurrency(ventaTotalFloat)}
                  </Text>
                </View>
              </View>

              <View style={styles.kpiRowSeparator} />

              <View style={styles.kpiGridRow}>
                <View style={[styles.kpiCell, styles.kpiCellRightBorder]}>
                  <Text style={styles.kpiLabel}>Premios</Text>
                  <Text
                    style={[
                      styles.kpiAmountAccent,
                      {
                        color:
                          premiosTotalFloat > 0
                            ? theme.isDarkMode
                              ? "#F87171"
                              : "#DC2626"
                            : theme.isDarkMode
                              ? theme.colors.textSecondary
                              : "#475569",
                      },
                    ]}
                  >
                    {formatCurrency(premiosTotalFloat)}
                  </Text>
                </View>

                <View style={styles.kpiCell}>
                  <Text style={styles.kpiLabel}>Comisión</Text>
                  <Text
                    style={[
                      styles.kpiAmountAccent,
                      {
                        color:
                          comisionTotalFloat > 0
                            ? theme.isDarkMode
                              ? "#F87171"
                              : "#B91C1C"
                            : theme.isDarkMode
                              ? theme.colors.textSecondary
                              : "#475569",
                      },
                    ]}
                  >
                    {formatCurrency(comisionTotalFloat)}
                  </Text>
                </View>
              </View>

              {movimientosTotalFloat !== 0 && (
                <>
                  <View style={styles.kpiRowSeparator} />
                  <View style={styles.kpiGridRow}>
                    <View style={styles.kpiCell}>
                      <Text style={styles.kpiLabel}>Pagos / Movimientos</Text>
                      <Text
                        style={[
                          styles.kpiAmountAccent,
                          {
                            color:
                              movimientosTotalFloat >= 0
                                ? theme.isDarkMode
                                  ? "#38BDF8"
                                  : "#0284C7"
                                : theme.isDarkMode
                                  ? "#F87171"
                                  : "#DC2626",
                          },
                        ]}
                      >
                        {movimientosTotalFloat > 0 ? "+" : "-"}
                        {formatCurrency(Math.abs(movimientosTotalFloat))}
                      </Text>
                    </View>
                  </View>
                </>
              )}
            </View>
          </View>

          {/* PANEL DERECHO: Meta Barra + Contenedor de Movimientos */}
          <View style={styles.rightPanel}>
            {isMediumScreen && (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderText}>SORTEOS Y MOVIMIENTOS</Text>
                <View style={styles.sectionCountBadge}>
                  <Text style={styles.sectionCountText}>
                    {items.length}{" "}
                    {items.length === 1 ? "registro" : "registros"}
                  </Text>
                </View>
              </View>
            )}

            <View
              style={
                isMediumScreen
                  ? styles.movementsCardDesktop
                  : styles.movementsWrapperMobile
              }
            >
              <FlatList
                ref={flatListRef}
                data={items}
                renderItem={renderItem}
                keyExtractor={(item) => String(item.key)}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                onScrollToIndexFailed={(info) => {
                  const offset = Math.max(
                    0,
                    (info.averageItemLength || 116) * info.index - 90,
                  );
                  flatListRef.current?.scrollToOffset({
                    offset,
                    animated: false,
                  });
                  setTimeout(() => {
                    try {
                      flatListRef.current?.scrollToIndex({
                        index: info.index,
                        animated: false,
                        viewPosition: 0.35,
                      });
                    } catch (_e) {
                      // noop
                    }
                  }, 150);
                }}
                ListEmptyComponent={() => (
                  <View style={styles.emptyContainer}>
                    <MaterialIcons
                      name="receipt-long"
                      size={48}
                      color={
                        theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"
                      }
                    />
                    <Text style={styles.emptyTitle}>Sin movimientos</Text>
                    <Text style={styles.emptySubtitle}>
                      No se registraron sorteos ni ventas en el periodo
                      seleccionado.
                    </Text>
                  </View>
                )}
              />
            </View>
          </View>
        </View>

        {/* 4. FOOTER */}
        <View style={styles.totalBar}>
          <View style={styles.totalBarLeft}>
            <View
              style={[
                styles.statusPill,
                total > 0
                  ? theme.isDarkMode
                    ? {
                        backgroundColor: "rgba(34, 197, 94, 0.16)",
                        borderColor: "rgba(34, 197, 94, 0.38)",
                      }
                    : { backgroundColor: "#DCFCE7", borderColor: "#86EFAC" }
                  : total < 0
                    ? theme.isDarkMode
                      ? {
                          backgroundColor: "rgba(239, 68, 68, 0.18)",
                          borderColor: "rgba(239, 68, 68, 0.4)",
                        }
                      : { backgroundColor: "#FEE2E2", borderColor: "#FCA5A5" }
                    : theme.isDarkMode
                      ? {
                          backgroundColor: theme.colors.surfaceSubtle,
                          borderColor: theme.colors.borderStrong,
                        }
                      : { backgroundColor: "#F1F5F9", borderColor: "#CBD5E1" },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  {
                    color:
                      total > 0
                        ? theme.isDarkMode
                          ? "#4ADE80"
                          : "#16A34A"
                        : total < 0
                          ? theme.isDarkMode
                            ? "#F87171"
                            : "#DC2626"
                          : theme.isDarkMode
                            ? theme.colors.textSecondary
                            : "#475569",
                  },
                ]}
              >
                {total > 0 ? "DEBO" : total < 0 ? "ME DEBEN" : "AL DÍA"}
              </Text>
            </View>
          </View>

          <View style={styles.totalTextGroup}>
            <Text style={styles.totalLabel}>TOTAL:</Text>
            <Text
              style={[
                styles.totalValue,
                {
                  color:
                    total > 0
                      ? theme.isDarkMode
                        ? "#4ADE80"
                        : "#16A34A"
                      : total < 0
                        ? theme.isDarkMode
                          ? "#F87171"
                          : "#DC2626"
                        : theme.isDarkMode
                          ? theme.colors.text
                          : "#0F172A",
                },
              ]}
            >
              {formatCurrency(Math.abs(total))}
            </Text>
          </View>
        </View>

        <Portal>
          <HistorialResumenV2Modal
            visible={dialogVisible}
            onClose={() => setDialogVisible(false)}
            fechaDesde={fechaDesde}
            fechaHasta={fechaHasta}
            ventaTotalFloat={ventaTotalFloat}
            comisionTotalFloat={comisionTotalFloat}
            premiosTotalFloat={premiosTotalFloat}
            freePlayTotalFloat={freePlayTotalFloat}
            movimientosTotalFloat={movimientosTotalFloat}
            totalFinal={total}
            balancePeriodo={balancePeriodo}
            formatCurrency={formatCurrency}
          />

          <HistorialTicketsPremiadosV2Modal
            visible={dialogTicketsPremiadosVisible}
            onClose={() => setDialogTicketsPremiadosVisible(false)}
            currentDrawTitle={currentDrawTitle}
            prizes={tiemposPremiados}
            formatCurrency={formatCurrency}
            onPayPrize={handlePayPrizeFromModal}
            showConfirm={showConfirm}
            payingPrizeId={payingPrizeId}
          />
        </Portal>

        <ShowcaseSpotlight
          visible={
            premiosShowcaseVisible &&
            isStepPending("historial_v2_premios_button") &&
            Boolean(firstPrizeRow)
          }
          targetRef={firstPremiosBtnRef}
          usePortal={true}
          theme={theme}
          badgeText="NOVEDAD"
          title="Ver tiquetes premiados"
          description="Ahora puedes tocar el monto en PREMIOS para ver el detalle de los tiquetes ganadores de este sorteo y pagarlos directamente."
          primaryButtonText="¡Entendido!"
          secondaryButtonText="Ver premiados"
          onPrimaryAction={handleDismissPremiosShowcase}
          onSecondaryAction={handleOpenPremiosFromShowcase}
          onTargetPress={handleOpenPremiosFromShowcase}
          onDismiss={handleDismissPremiosShowcase}
        />
      </View>
    </Provider>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  contentWrapper: {
    flex: 1,
    minHeight: 0,
    marginTop: 12,
    flexDirection: "column",
  },
  contentWrapperWide: {
    flexDirection: "row",
    gap: 16,
  },
  leftPanel: {
    width: 380,
    minWidth: 360,
  },
  leftPanelCompact: {
    width: 320,
    minWidth: 300,
  },
  topPanelMobile: {
    width: "100%",
  },
  rightPanel: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  sectionHeaderText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
  },
  sectionCountBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 12,
  },
  sectionCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },
  movementsCardDesktop: {
    flex: 1,
    minHeight: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  movementsWrapperMobile: {
    flex: 1,
    minHeight: 0,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,255,255,0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
  },

  // 1. Card de Filtros rápidos y fechas
  filterCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: "#EEF2F6",
    padding: 3,
    borderRadius: 8,
    gap: 3,
    width: "100%",
  },
  segmentedTab: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  segmentedTabIcon: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  segmentedTabActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentedText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  customDateRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 10,
  },
  webDateItem: {
    flex: 1,
  },
  nativeDateButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  nativeDateText: {
    fontSize: 13,
    color: "#1E293B",
    fontWeight: "500",
  },

  // 2. Dashboard de KPIs (Grid 2x2 con Divisores Internos)
  kpiCardUnified: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  kpiGridRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  kpiRowSeparator: {
    height: 1,
    backgroundColor: "#EEF2F6",
    marginHorizontal: 6,
  },
  kpiCell: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  kpiCellRightBorder: {
    borderRightWidth: 1,
    borderRightColor: "#EEF2F6",
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 4,
    textTransform: "uppercase",
  },
  kpiAmountMain: {
    fontSize: 17,
    fontWeight: "bold",
  },
  kpiAmountDark: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
  },
  kpiAmountAccent: {
    fontSize: 17,
    fontWeight: "bold",
  },

  // 3. Listado y Cards
  listContent: {
    paddingBottom: 6,
  },
  itemRowCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderLeftWidth: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  itemMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  itemTitleSpan: {
    flex: 2,
    minWidth: 0,
    paddingRight: 8,
  },
  itemHeaderLeftGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  itemIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  itemTitleTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  itemChipAlignSlot: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#0F172A",
    flexShrink: 1,
  },
  winnerBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  winnerBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "bold",
  },
  movementChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  movementChipText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  resultChipsWrap: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
  },
  resultTwoLinesCol: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  resultLineRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "nowrap",
    gap: 4,
  },
  resultLottoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "nowrap",
    gap: 2.5,
  },
  resultSecondLineFallback: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#334155",
  },
  resultPillDark: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 8,
    paddingVertical: 1.5,
    borderRadius: 5,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  resultPillDarkText: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "800",
    textAlign: "center",
  },
  ballColorOnlyCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  resultPillMega: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  resultPillMegaText: {
    color: "#92400E",
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
  },
  resultPillMulti: {
    backgroundColor: "#E0E7FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  resultPillMultiText: {
    color: "#3730A3",
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
  },
  lottoBallEmerald: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: "#059669",
    alignItems: "center",
    justifyContent: "center",
  },
  lottoBallPurple: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: "#7C3AED",
    alignItems: "center",
    justifyContent: "center",
  },
  lottoBallText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "800",
  },
  itemSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  cancelDebtBadge: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-start",
    marginTop: 4,
  },
  cancelDebtText: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#DC2626",
  },
  itemAmountCol: {
    alignItems: "flex-end",
    width: 108,
    minWidth: 108,
  },
  itemMainAmount: {
    fontSize: 15,
    fontWeight: "bold",
  },
  acumuladoInline: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "600",
    marginTop: 2,
  },
  drawMetricsStrip: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 6,
  },
  metricCell: {
    flex: 1,
    minWidth: 0,
  },
  metricCellPremiosInteractive: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginVertical: -2,
  },
  metricCellValuePremiosLink: {
    color: "#DC2626",
    fontWeight: "800",
  },
  metricCellResult: {
    width: 108,
    minWidth: 108,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  metricCellLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#94A3B8",
    marginBottom: 1,
  },
  metricCellValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  btnPremiadosCompact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F8FAFC",
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  btnPremiadosText: {
    fontSize: 11,
    fontWeight: "600",
  },

  // Empty State
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#475569",
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 4,
    maxWidth: 260,
  },

  // 4. Footer
  totalBar: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 2,
  },
  totalBarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 15,
    fontWeight: "800",
  },
  totalTextGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
  },
  totalValue: {
    fontSize: 18,
    fontWeight: "bold",
  },
});
