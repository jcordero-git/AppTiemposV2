import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  Platform,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from "react-native";
import { Provider } from "react-native-paper";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";

import { useSnackbar } from "../context/SnackbarContext";
import { useAuth } from "../context/AuthContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useV2Catalog, isDrawOpen } from "../context/V2CatalogContext";
import { formatDate } from "../utils/datetimeUtils";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";
import { getServerNow, formatGamesApiError } from "../utils/v2/gamesApiClient";
import SorteoSelectorV2Modal from "../components/v2/SorteoSelectorV2Modal";
import EdicionSelectorV2Modal from "../components/v2/EdicionSelectorV2Modal";

function formatClosesAtHour(closesAtIso) {
  if (!closesAtIso) return "";
  const dt = new Date(closesAtIso);
  if (Number.isNaN(dt.getTime())) return String(closesAtIso);
  const h = dt.getHours();
  const m = String(dt.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${ampm}`;
}

function formatCountdown(closesAtIso) {
  if (!closesAtIso) return "";
  const closeMs = new Date(closesAtIso).getTime();
  if (Number.isNaN(closeMs)) return "";
  const diffSec = Math.floor((closeMs - getServerNow().getTime()) / 1000);
  if (diffSec <= 0) return "Cerrado";
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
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

function formatDateNumeric(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return String(date);
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatDateDisplay(date) {
  if (!date) return "";
  return formatDate(date, "EE dd/MM/yyyy");
}

const TIEMPOS_FILTER_TABS = [
  { key: "TODOS", label: "Todos" },
  { key: "EXACTO", label: "Exacto" },
  { key: "REVERSIBLE", label: "Reversible" },
  { key: "1_TERM", label: "1°/Term" },
  { key: "EXTRAS", label: "Rev/Mega" },
];

export default function VentaGeneralV2Screen({ navigation }) {
  const { showSnackbar } = useSnackbar();
  const { logout } = useAuth();
  const [loading, setLoading] = useState(false);
  const { theme, paperTheme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const isFocused = useIsFocused();

  const {
    sorteos,
    selectedSorteo,
    selectSorteo,
    sharedSelectedDrawIds: selectedDrawIds,
    setSelectedDrawIds: setCatalogSelectedDrawIds,
    refreshCatalog,
    apiCall,
  } = useV2Catalog();

  const setSelectedDrawIds = useCallback(
    (ids) => {
      const single =
        Array.isArray(ids) && ids.length > 0 ? [ids[0]] : [];
      setCatalogSelectedDrawIds(single);
    },
    [setCatalogSelectedDrawIds],
  );

  const [modalVisible, setModalVisible] = useState(false);
  const [edicionModalVisible, setEdicionModalVisible] = useState(false);
  const [fecha, setFecha] = useState(
    () => mFechaSeleccionada.getFecha() || getServerNow(),
  );
  const [showPicker, setShowPicker] = useState(false);
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
  const [countdownText, setCountdownText] = useState("");

  const [ticketsVendidos, setTicketsVendidos] = useState([]);
  const [dayDraws, setDayDraws] = useState([]);
  const [drawsLoadedKey, setDrawsLoadedKey] = useState("");
  const [modalityFilter, setModalityFilter] = useState("TODOS");

  const { width } = useWindowDimensions();
  const isWeb = width > 710;

  const formattedDate = formatDate(fecha, "EE dd/MM/yyyy");
  const fechaStr = useMemo(() => formatDate(fecha, "yyyy-MM-dd"), [fecha]);

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (event?.type === "dismissed") return;
    if (selectedDate) {
      setFecha(selectedDate);
      mFechaSeleccionada.setFecha(selectedDate);
    }
  };

  const activeSelectedDraw = useMemo(() => {
    if (selectedDrawIds.length > 0) {
      const foundInDay = (dayDraws || []).find(
        (d) => String(d.id) === String(selectedDrawIds[0]),
      );
      if (foundInDay) return foundInDay;
      const found = (selectedSorteo?.upcomingDraws || []).find(
        (d) => String(d.id) === String(selectedDrawIds[0]),
      );
      if (found) return found;
    }
    return dayDraws?.[0] || selectedSorteo?.upcomingDraws?.[0] || null;
  }, [dayDraws, selectedDrawIds, selectedSorteo]);

  const selectedDrawIdsKey = useMemo(
    () =>
      Array.isArray(selectedDrawIds)
        ? selectedDrawIds.map(String).sort().join(",")
        : "",
    [selectedDrawIds],
  );

  // Sincronizar selección de draw si la lista de dayDraws cambia o el draw actual no pertenece a la fecha
  useEffect(() => {
    if (!isFocused) return;
    const expectedKey =
      selectedSorteo?.id && fechaStr
        ? `${selectedSorteo.id}_${fechaStr}`
        : "";
    if (!expectedKey || drawsLoadedKey !== expectedKey) return;

    const upcomingOnDate = Array.isArray(selectedSorteo?.upcomingDraws)
      ? selectedSorteo.upcomingDraws.filter((d) => resolveDrawDay(d) === fechaStr)
      : [];
    const availableDraws =
      Array.isArray(dayDraws) && dayDraws.length > 0 ? dayDraws : upcomingOnDate;

    if (availableDraws.length > 0) {
      const validIds = selectedDrawIds.filter((id) =>
        availableDraws.some((d) => String(d.id) === String(id)),
      );
      if (validIds.length === 0) {
        const openOnDate = availableDraws.filter(isDrawOpen);
        const defaultDraw =
          openOnDate.length > 0 ? openOnDate[0] : availableDraws[0];
        if (defaultDraw) {
          setSelectedDrawIds([defaultDraw.id]);
        }
      } else if (
        selectedDrawIds.length > 1 ||
        validIds.length !== selectedDrawIds.length
      ) {
        setSelectedDrawIds([validIds[0]]);
      }
    }
  }, [
    isFocused,
    selectedSorteo?.id,
    selectedSorteo?.upcomingDraws,
    fechaStr,
    dayDraws,
    drawsLoadedKey,
    selectedDrawIdsKey,
  ]);

  const activeEditionDate = useMemo(() => {
    if (!activeSelectedDraw) return "";
    if (activeSelectedDraw.drawDay && typeof activeSelectedDraw.drawDay === "string") {
      const match = activeSelectedDraw.drawDay.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (match) return `${match[3]}/${match[2]}/${match[1]}`;
      return activeSelectedDraw.drawDay;
    }
    if (activeSelectedDraw.closesAt) {
      const d = new Date(activeSelectedDraw.closesAt);
      if (!Number.isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const year = d.getFullYear();
        return `${day}/${month}/${year}`;
      }
    }
    return "";
  }, [activeSelectedDraw]);

  const loadingRef = useRef(false);

  const fetchVentaGeneralV2 = useCallback(
    async (sorteoIdParam, dateStrParam) => {
      if (!sorteoIdParam || !dateStrParam) {
        setTicketsVendidos([]);
        return;
      }
      if (loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      try {
        const [ticketsRes, drawsRes] = await Promise.all([
          apiCall({
            path: "/tickets",
            query: {
              drawDay: dateStrParam,
              sorteoId: sorteoIdParam,
              queueStatus: "FNS",
              status: 201,
              limit: 500,
            },
          }),
          apiCall({
            path: "/draws",
            query: { drawDay: dateStrParam, sorteoId: sorteoIdParam },
          }).catch(() => ({ data: { draws: [] } })),
        ]);

        const drawsList = Array.isArray(drawsRes?.data?.draws)
          ? drawsRes.data.draws
          : [];
        setDayDraws(drawsList);
        setDrawsLoadedKey(`${sorteoIdParam}_${dateStrParam}`);

        const rawTickets = Array.isArray(ticketsRes?.data?.items)
          ? ticketsRes.data.items.filter(
              (t) => t.queueStatus === "FNS" && Number(t.status) === 201,
            )
          : Array.isArray(ticketsRes?.data?.tickets)
          ? ticketsRes.data.tickets.filter(
              (t) => t.queueStatus === "FNS" && Number(t.status) === 201,
            )
          : [];

        // Si el listado resumen no incluye lines[], hidratamos los detalles de los tiquetes vendidos
        const needsHydration = rawTickets.some(
          (t) =>
            !Array.isArray(t.lines) &&
            !Array.isArray(t.plays) &&
            !Array.isArray(t.ticket?.lines) &&
            !Array.isArray(t.ticket?.plays),
        );

        let hydratedTickets = rawTickets;
        if (needsHydration && rawTickets.length > 0 && rawTickets.length <= 300) {
          const detailResults = await Promise.all(
            rawTickets.map((t) =>
              apiCall({ path: `/tickets/${t.id}`, silent: true })
                .then((r) => {
                  const fetched = r?.data?.ticket || r?.data;
                  return fetched &&
                    (Array.isArray(fetched.lines) || Array.isArray(fetched.plays))
                    ? { ...t, ...fetched }
                    : t;
                })
                .catch(() => t),
            ),
          );
          hydratedTickets = detailResults;
        }

        setTicketsVendidos(hydratedTickets);
      } catch (err) {
        if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
          showSnackbar("⚠️ El usuario no tiene permisos.", 3);
          if (logout) logout();
          setTicketsVendidos([]);
          return;
        }
        showSnackbar(formatGamesApiError(err), 3);
        setTicketsVendidos([]);
      } finally {
        setLoading(false);
        loadingRef.current = false;
      }
    },
    [apiCall, showSnackbar, logout],
  );

  useFocusEffect(
    useCallback(() => {
      const f = mFechaSeleccionada.getFecha() || getServerNow();
      setFecha(f);
      if (selectedSorteo?.id) {
        fetchVentaGeneralV2(selectedSorteo.id, formatDate(f, "yyyy-MM-dd"));
      } else {
        refreshCatalog(true);
      }
    }, [selectedSorteo?.id, fetchVentaGeneralV2, refreshCatalog]),
  );

  useEffect(() => {
    if (selectedSorteo?.id && fechaStr) {
      fetchVentaGeneralV2(selectedSorteo.id, fechaStr);
    }
  }, [selectedSorteo?.id, fechaStr, fetchVentaGeneralV2]);

  const prevFechaAutoSorteoRef = useRef(fechaStr);
  useEffect(() => {
    const dateChanged = prevFechaAutoSorteoRef.current !== fechaStr;
    prevFechaAutoSorteoRef.current = fechaStr;
    if (!dateChanged || !fecha || !Array.isArray(sorteos) || sorteos.length === 0) return;
    const fStr = fechaStr;
    const hasEditionsOnDate = (s) =>
      Array.isArray(s?.upcomingDraws) &&
      s.upcomingDraws.some((d) => resolveDrawDay(d) === fStr);

    if (selectedSorteo && !hasEditionsOnDate(selectedSorteo) && dayDraws.length === 0) {
      const validSorteo = sorteos.find(hasEditionsOnDate);
      if (validSorteo && validSorteo.id !== selectedSorteo?.id) {
        selectSorteo(validSorteo);
        if (validSorteo.id) {
          fetchVentaGeneralV2(validSorteo.id, fStr);
        }
      }
    }
  }, [fechaStr, fecha, sorteos, selectedSorteo?.id, dayDraws.length, selectSorteo, fetchVentaGeneralV2]);

  useEffect(() => {
    const targetDraw = activeSelectedDraw;
    const updateTimer = () => {
      if (targetDraw?.closesAt) {
        setCountdownText(formatCountdown(targetDraw.closesAt));
      } else {
        setCountdownText("");
      }
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeSelectedDraw?.closesAt]);

  React.useLayoutEffect(() => {
    if (!navigation?.setOptions) return;
    navigation.setOptions({
      title: "VENTA GENERAL",
      headerStyle: {
        backgroundColor: theme.primary,
        ...(theme.isDarkMode && {
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.headerBorder,
        }),
      },
      headerTintColor: "#fff",
      headerRight: () => (
        <Pressable
          onPress={() => {
            if (selectedSorteo?.id) {
              fetchVentaGeneralV2(selectedSorteo.id, fechaStr);
            }
          }}
          style={{ marginRight: 20 }}
        >
          <MaterialIcons name="refresh" size={24} color="#fff" />
        </Pressable>
      ),
    });
  }, [navigation, fetchVentaGeneralV2, fechaStr, selectedSorteo?.id, theme]);

  const gameType = selectedSorteo?.gameType || "TIEMPOS_V2";

  const sorteoExtrasList = useMemo(() => {
    const list = [];
    if (Array.isArray(selectedSorteo?.extras) && selectedSorteo.extras.length > 0) {
      list.push(...selectedSorteo.extras);
    }
    (selectedSorteo?.betTypes || []).forEach((bt) => {
      (bt?.extras || []).forEach((ex) => {
        if (ex && !list.some((e) => e.code === ex.code)) {
          list.push(ex);
        }
      });
    });
    return list;
  }, [selectedSorteo]);

  const availableFilterTabs = useMemo(() => {
    if (gameType !== "TIEMPOS_V2") return TIEMPOS_FILTER_TABS;

    const betTypes = Array.isArray(selectedSorteo?.betTypes)
      ? selectedSorteo.betTypes
      : [];

    const hasExacto =
      betTypes.length === 0 ||
      betTypes.some((b) => String(b?.code || "").toUpperCase() === "EXACTO");
    const hasReversible = betTypes.some(
      (b) => String(b?.code || "").toUpperCase() === "REVERSIBLE",
    );
    const hasPrimero = betTypes.some(
      (b) => String(b?.code || "").toUpperCase() === "PRIMERO",
    );
    const hasTerminacion = betTypes.some(
      (b) => String(b?.code || "").toUpperCase() === "TERMINACION",
    );

    const hasRev =
      sorteoExtrasList.some(
        (e) => String(e?.code || "").toUpperCase() === "REVENTADOS",
      ) ||
      Boolean(selectedSorteo?.extraConfig?.reventados?.enabled) ||
      selectedSorteo?.useReventado === true;
    const hasMega =
      sorteoExtrasList.some(
        (e) => String(e?.code || "").toUpperCase() === "MEGA",
      ) || Boolean(selectedSorteo?.extraConfig?.mega?.enabled);
    const hasMultiX =
      sorteoExtrasList.some((e) =>
        ["MULTIPLIER", "MULTI_X", "MULTIPLICADOR"].includes(
          String(e?.code || "").toUpperCase(),
        ),
      ) || Boolean(selectedSorteo?.extraConfig?.multiplier?.enabled);

    const enabledTabs = [];
    if (hasExacto) {
      enabledTabs.push({ key: "EXACTO", label: "Exacto" });
    }
    if (hasReversible) {
      enabledTabs.push({ key: "REVERSIBLE", label: "Reversible" });
    }
    if (hasPrimero || hasTerminacion) {
      const label1Term =
        hasPrimero && hasTerminacion
          ? "1°/Term"
          : hasPrimero
          ? "1° Prim"
          : "Últ Term";
      enabledTabs.push({ key: "1_TERM", label: label1Term });
    }
    if (hasRev || hasMega) {
      const revMegaLabel =
        hasRev && hasMega ? "Rev/Mega" : hasRev ? "Reventado" : "Mega";
      enabledTabs.push({ key: "EXTRAS", label: revMegaLabel });
    }
    if (hasMultiX) {
      enabledTabs.push({ key: "MULTI_X", label: "Multi-X" });
    }

    if (enabledTabs.length === 0) {
      return [{ key: "EXACTO", label: "Exacto" }];
    }
    if (enabledTabs.length === 1) {
      return enabledTabs;
    }
    return [{ key: "TODOS", label: "Todos" }, ...enabledTabs];
  }, [gameType, selectedSorteo, sorteoExtrasList]);

  useEffect(() => {
    if (
      availableFilterTabs.length > 0 &&
      !availableFilterTabs.some((t) => t.key === modalityFilter)
    ) {
      setModalityFilter(availableFilterTabs[0].key);
    }
  }, [availableFilterTabs, modalityFilter]);

  // Edición o ediciones activamente seleccionadas
  const targetDrawIds = useMemo(() => {
    if (selectedDrawIds.length > 0) return selectedDrawIds;
    if (activeSelectedDraw?.id) return [activeSelectedDraw.id];
    return [];
  }, [selectedDrawIds, activeSelectedDraw]);

  // Filtrar los tiquetes que corresponden ÚNICAMENTE a las ediciones seleccionadas
  const ticketsEdicion = useMemo(() => {
    if (!Array.isArray(ticketsVendidos) || ticketsVendidos.length === 0) return [];
    if (targetDrawIds.length === 0) return ticketsVendidos;

    const targetNumSet = new Set(targetDrawIds.map((id) => Number(id)));

    return ticketsVendidos.filter((ticket) => {
      // 1. DrawId directo en el ticket
      if (ticket.drawId != null && targetNumSet.has(Number(ticket.drawId))) return true;
      if (ticket.draw_id != null && targetNumSet.has(Number(ticket.draw_id))) return true;
      if (ticket.draw?.id != null && targetNumSet.has(Number(ticket.draw.id))) return true;

      // 2. Arrays de draws en el ticket (multi-draw)
      if (Array.isArray(ticket.drawIds) && ticket.drawIds.some((id) => targetNumSet.has(Number(id)))) {
        return true;
      }
      if (Array.isArray(ticket.coveredDrawIds) && ticket.coveredDrawIds.some((id) => targetNumSet.has(Number(id)))) {
        return true;
      }
      if (Array.isArray(ticket.draws) && ticket.draws.some((d) => targetNumSet.has(Number(d?.id ?? d)))) {
        return true;
      }
      if (Array.isArray(ticket.coveredDraws) && ticket.coveredDraws.some((d) => targetNumSet.has(Number(d?.id ?? d)))) {
        return true;
      }

      // 3. Líneas individuales
      const lines = Array.isArray(ticket.lines)
        ? ticket.lines
        : Array.isArray(ticket.plays)
        ? ticket.plays
        : Array.isArray(ticket.ticket?.lines)
        ? ticket.ticket.lines
        : Array.isArray(ticket.ticket?.plays)
        ? ticket.ticket.plays
        : [];
      if (lines.length > 0) {
        return lines.some((l) => {
          const lid = l?.drawId ?? l?.draw_id ?? l?.draw?.id;
          return lid != null && targetNumSet.has(Number(lid));
        });
      }

      return false;
    });
  }, [ticketsVendidos, targetDrawIds]);

  // Cálculo de cuadrícula 00-99 para TIEMPOS_V2 y agrupamiento para MONAZOS / LOTTO basado en la edición seleccionada
  const {
    itemsGrid,
    groupedSelections,
    ventaBaseTotal,
    ventaExtrasTotal,
    montoTotal,
    seleccionesConVenta,
  } = useMemo(() => {
    let baseSum = 0;
    let extrasSum = 0;
    const agrupados0099 = {};
    const groupedMap = {};
    const targetNumSet = new Set(targetDrawIds.map((id) => Number(id)));

    const multiExtraObj = sorteoExtrasList.find((e) =>
      ["MULTIPLIER", "MULTI_X", "MULTIPLICADOR"].includes(
        String(e?.code || "").toUpperCase(),
      ),
    );
    const multiPriceRatio = Number(multiExtraObj?.priceRatio || 1);

    ticketsEdicion.forEach((ticket) => {
      const lines = Array.isArray(ticket.lines)
        ? ticket.lines
        : Array.isArray(ticket.plays)
        ? ticket.plays
        : Array.isArray(ticket.ticket?.lines)
        ? ticket.ticket.lines
        : Array.isArray(ticket.ticket?.plays)
        ? ticket.ticket.plays
        : [];

      const coveredDrawCount =
        Array.isArray(ticket.drawIds) && ticket.drawIds.length > 0
          ? ticket.drawIds.length
          : Array.isArray(ticket.coveredDrawIds) && ticket.coveredDrawIds.length > 0
          ? ticket.coveredDrawIds.length
          : Array.isArray(ticket.draws) && ticket.draws.length > 0
          ? ticket.draws.length
          : 1;

      if (lines.length === 0 && ticket.totals?.amount) {
        baseSum += Number(ticket.totals.amount || 0) / coveredDrawCount;
      }

      lines.forEach((line) => {
        // Si la línea tiene un drawId explícito y no coincide con las ediciones seleccionadas, omitir
        const lineDrawId = line?.drawId ?? line?.draw_id ?? line?.draw?.id;
        if (lineDrawId != null && targetDrawIds.length > 0) {
          if (!targetNumSet.has(Number(lineDrawId))) {
            return;
          }
        }

        const rawBt = line.betType || line.playType || "EXACTO";
        const bt = String(rawBt).trim().toUpperCase();
        const sel = String(line.selection ?? line.numero ?? "").trim();
        const baseAmt = Number(line.amount ?? line.monto ?? 0);

        // Extraer montos de extras asociados a la línea (en-línea o como líneas individuales)
        const revAmt = Number(
          line.reventadosAmount ??
            line.montoReventado ??
            line.extras?.reventadosAmount ??
            (bt === "REVENTADOS" || bt === "REVENTADO" ? baseAmt : 0),
        );
        const megaAmt = Number(
          line.megaAmount ??
            line.montoMega ??
            line.extras?.megaAmount ??
            (bt === "MEGA" || bt === "MEGA_REVENTADOS" ? baseAmt : 0),
        );
        const hasInlineMultiplier = Boolean(
          line.multiplier || line.extras?.multiplier,
        );
        const multiAmt = Number(
          line.multiplierAmount ??
            line.extras?.multiplierAmount ??
            (bt === "MULTIPLIER" || bt === "MULTI_X" || bt === "MULTIPLICADOR"
              ? baseAmt
              : hasInlineMultiplier
              ? Math.round(baseAmt * multiPriceRatio)
              : 0),
        );

        const isStandaloneMulti =
          bt === "MULTIPLIER" || bt === "MULTI_X" || bt === "MULTIPLICADOR";
        const isStandaloneRevMega =
          bt === "REVENTADOS" ||
          bt === "REVENTADO" ||
          bt === "MEGA" ||
          bt === "MEGA_REVENTADOS";

        const isStandaloneExtra =
          isStandaloneRevMega || isStandaloneMulti || Boolean(line.isAddon);

        if (isStandaloneExtra) {
          extrasSum += baseAmt;
        } else {
          baseSum += baseAmt;
          if (revAmt > 0 && bt !== "REVENTADOS" && bt !== "REVENTADO") {
            extrasSum += revAmt;
          }
          if (megaAmt > 0 && bt !== "MEGA" && bt !== "MEGA_REVENTADOS") {
            extrasSum += megaAmt;
          }
          if (
            multiAmt > 0 &&
            bt !== "MULTIPLIER" &&
            bt !== "MULTI_X" &&
            bt !== "MULTIPLICADOR"
          ) {
            extrasSum += multiAmt;
          }
        }

        if (gameType === "TIEMPOS_V2") {
          const numKey = sel.padStart(2, "0");
          if (!agrupados0099[numKey]) {
            agrupados0099[numKey] = {
              numero: numKey,
              monto: 0,
              montoReventado: 0,
              reventado: false,
            };
          }

          if (isStandaloneExtra) {
            const matchesStandaloneExtra =
              modalityFilter === "TODOS" ||
              (modalityFilter === "EXTRAS" && !isStandaloneMulti) ||
              (modalityFilter === "MULTI_X" && isStandaloneMulti);
            if (matchesStandaloneExtra) {
              agrupados0099[numKey].montoReventado += baseAmt;
              agrupados0099[numKey].reventado = true;
            }
          } else {
            const matchesBase =
              modalityFilter === "TODOS" ||
              (modalityFilter === "EXACTO" && bt === "EXACTO") ||
              (modalityFilter === "REVERSIBLE" && bt === "REVERSIBLE") ||
              (modalityFilter === "1_TERM" &&
                (bt === "PRIMERO" ||
                  bt === "TERMINACION" ||
                  bt.includes("1") ||
                  bt.includes("TERM")));

            if (matchesBase) {
              agrupados0099[numKey].monto += baseAmt;
            }

            const revMegaLineExtras =
              (revAmt > 0 && bt !== "REVENTADOS" && bt !== "REVENTADO"
                ? revAmt
                : 0) +
              (megaAmt > 0 && bt !== "MEGA" && bt !== "MEGA_REVENTADOS"
                ? megaAmt
                : 0);
            const multiLineExtra =
              multiAmt > 0 &&
              bt !== "MULTIPLIER" &&
              bt !== "MULTI_X" &&
              bt !== "MULTIPLICADOR"
                ? multiAmt
                : 0;

            const filteredExtraAmt =
              modalityFilter === "TODOS"
                ? revMegaLineExtras + multiLineExtra
                : modalityFilter === "EXTRAS"
                ? revMegaLineExtras
                : modalityFilter === "MULTI_X"
                ? multiLineExtra
                : 0;

            if (filteredExtraAmt > 0) {
              agrupados0099[numKey].montoReventado += filteredExtraAmt;
              agrupados0099[numKey].reventado = true;
            }
          }
        } else {
          const groupKey = `${bt}__${sel}`;
          if (!groupedMap[groupKey]) {
            groupedMap[groupKey] = {
              key: groupKey,
              betType: bt,
              selection: sel || "--",
              ticketsCount: 0,
              totalAmount: 0,
            };
          }
          groupedMap[groupKey].ticketsCount += 1;
          groupedMap[groupKey].totalAmount += baseAmt;

          // Si tiene extras en monazos/lotto (ej: revancha)
          const revanchaAmt = Number(
            line.revanchaAmount ?? line.extras?.revanchaAmount ?? 0,
          );
          if (revanchaAmt > 0) {
            extrasSum += revanchaAmt;
            const revanchaKey = `REVANCHA__${sel}`;
            if (!groupedMap[revanchaKey]) {
              groupedMap[revanchaKey] = {
                key: revanchaKey,
                betType: "REVANCHA",
                selection: sel || "--",
                ticketsCount: 0,
                totalAmount: 0,
              };
            }
            groupedMap[revanchaKey].ticketsCount += 1;
            groupedMap[revanchaKey].totalAmount += revanchaAmt;
          }
        }
      });
    });

    if (gameType === "TIEMPOS_V2") {
      const items = Array.from({ length: 100 }, (_, i) => {
        const numero = i.toString().padStart(2, "0");
        return agrupados0099[numero]
          ? { ...agrupados0099[numero], key: `cell_${numero}` }
          : {
              numero,
              monto: 0,
              montoReventado: 0,
              reventado: false,
              key: `cell_${numero}`,
            };
      });

      let activeCount = 0;
      const isExtraOnlyFilter =
        modalityFilter === "EXTRAS" || modalityFilter === "MULTI_X";
      items.forEach((it) => {
        const isItemActive = isExtraOnlyFilter
          ? it.montoReventado > 0
          : it.monto > 0 || it.montoReventado > 0;
        if (isItemActive) activeCount += 1;
      });

      const columnas = [[], [], [], []];
      items.forEach((item, index) => {
        const col = Math.floor(index / 25);
        const row = index % 25;
        columnas[col][row] = item;
      });

      const grid = [];
      for (let row = 0; row < 25; row++) {
        const fila = [];
        for (let col = 0; col < 4; col++) {
          fila.push(columnas[col][row]);
        }
        grid.push(fila);
      }

      return {
        itemsGrid: grid,
        groupedSelections: [],
        ventaBaseTotal: baseSum,
        ventaExtrasTotal: extrasSum,
        montoTotal: baseSum + extrasSum,
        seleccionesConVenta: activeCount,
      };
    }

    const sortedGroups = Object.values(groupedMap).sort(
      (a, b) => b.totalAmount - a.totalAmount,
    );

    return {
      itemsGrid: [],
      groupedSelections: sortedGroups,
      ventaBaseTotal: baseSum,
      ventaExtrasTotal: extrasSum,
      montoTotal: baseSum + extrasSum,
      seleccionesConVenta: sortedGroups.length,
    };
  }, [ticketsEdicion, targetDrawIds, gameType, modalityFilter, sorteoExtrasList]);

  const headerTextColor = "#ffffff";

  const renderGridRow = ({ item: row, index }) => (
    <View
      style={[
        styles.gridRow,
        index % 2 === 1 && styles.gridRowAlt,
        index % 2 === 1 &&
          theme.isDarkMode && { backgroundColor: theme.colors.rowAlt },
      ]}
    >
      {row.map((cell) => {
        const normalVal = Number(cell.monto || 0);
        const revVal = cell.reventado ? Number(cell.montoReventado || 0) : 0;
        const isExtraOnlyFilter =
          modalityFilter === "EXTRAS" || modalityFilter === "MULTI_X";
        const hasSale = isExtraOnlyFilter
          ? revVal > 0
          : normalVal > 0 || revVal > 0;

        const displayAmount = isExtraOnlyFilter ? revVal : normalVal;

        return (
          <View
            key={cell.key}
            style={[
              styles.gridCell,
              isWeb && styles.gridCellDesktop,
              hasSale && styles.gridCellActive,
              hasSale &&
                theme.isDarkMode && { borderColor: theme.colors.borderStrong },
            ]}
          >
            {/* Fila 1: Número */}
            <View style={styles.cellNumRow}>
              <View
                style={[
                  styles.numBadge,
                  hasSale
                    ? { backgroundColor: theme.isDarkMode ? "#2B2B34" : "#0F172A" }
                    : styles.numBadgeEmpty,
                ]}
              >
                <Text
                  style={[
                    styles.numBadgeText,
                    !hasSale && styles.numBadgeTextEmpty,
                  ]}
                >
                  {cell.numero}
                </Text>
              </View>
            </View>

            {/* Fila 2: Monto Base */}
            <View style={styles.cellAmountRow}>
              <Text
                style={[
                  styles.cellAmountText,
                  isWeb && styles.cellAmountTextDesktop,
                  hasSale ? styles.cellAmountActive : styles.cellAmountEmpty,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                ₡{displayAmount.toLocaleString()}
              </Text>
            </View>

            {/* Fila 3: Extras (Reventado / Mega) */}
            {cell.reventado && revVal > 0 && (
              <View style={styles.cellRevRow}>
                <FontAwesome
                  name="bomb"
                  size={11}
                  color={theme.isDarkMode ? "#F87171" : "#DC2626"}
                />
                <Text
                  style={styles.cellRevAmountText}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  ₡{revVal.toLocaleString()}
                </Text>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );

  const renderGroupedSelectionRow = ({ item, index }) => (
    <View
      style={[
        styles.selectionCardRow,
        index % 2 === 1 && styles.gridRowAlt,
        index % 2 === 1 &&
          theme.isDarkMode && { backgroundColor: theme.colors.rowAlt },
      ]}
    >
      {/* Fila 1: Modalidad y Contador de Jugadas */}
      <View style={styles.selectionTopRow}>
        <View style={styles.modalityBadge}>
          <Text style={styles.modalityBadgeText}>{item.betType}</Text>
        </View>
        <View style={styles.ticketsCountPill}>
          <Text style={styles.ticketsCountPillText}>
            {item.ticketsCount} {item.ticketsCount === 1 ? "jugada" : "jugadas"}
          </Text>
        </View>
      </View>

      {/* Fila 2: Selección y Monto */}
      <View style={styles.selectionBottomRow}>
        <View style={styles.selectionValuePill}>
          <Text style={styles.selectionValueText}>{item.selection}</Text>
        </View>
        <Text style={styles.selectionTotalAmount}>
          ₡{Number(item.totalAmount || 0).toLocaleString()}
        </Text>
      </View>
    </View>
  );

  return (
    <Provider theme={paperTheme}>
      <View style={{ flex: 1 }}>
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

        <View style={styles.container}>
          <View
            style={[styles.formAndListContainer, isWeb && styles.webLayout]}
          >
            {/* PANEL IZQUIERDO / SUPERIOR: Selectores + Resumen en Web */}
            <View
              style={[
                styles.formContainer,
                isWeb && [
                  styles.webFormContainer,
                  width < 960 && styles.webFormContainerCompact,
                ],
              ]}
            >
              {/* Selección de Sorteo V2, Fecha y Edición (Colapsable en móvil) */}
              {!isWeb && isHeaderCollapsed ? (
                <>
                  <Pressable
                    style={styles.formCardSummary}
                    onPress={() => setIsHeaderCollapsed(false)}
                  >
                    <View style={styles.summaryContentRow}>
                      <Text
                        style={[
                          styles.summarySorteoText,
                          !selectedSorteo && {
                            color: theme.isDarkMode
                              ? theme.colors.placeholder
                              : "#94A3B8",
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {selectedSorteo?.name || "Sin sorteo"}
                      </Text>

                      <Text style={styles.summaryDot}>•</Text>

                      <Text style={styles.summaryEditionText} numberOfLines={1}>
                        {selectedDrawIds.length > 1
                          ? `${selectedDrawIds.length} edic.`
                          : activeSelectedDraw?.label ||
                            (activeSelectedDraw?.closesAt
                              ? formatClosesAtHour(activeSelectedDraw.closesAt)
                              : "Sin edic.")}
                      </Text>

                      <Text style={styles.summaryDot}>•</Text>

                      <Text style={styles.summaryDateText} numberOfLines={1}>
                        {formatDateNumeric(fecha) || "Sin fecha"}
                      </Text>

                      {countdownText ? (
                        <>
                          <Text style={styles.summaryDot}>•</Text>
                          <View style={styles.summaryTimerWrap}>
                            <MaterialIcons
                              name="timer"
                              size={12}
                              color={
                                countdownText === "Cerrado"
                                  ? theme.isDarkMode
                                    ? "#F87171"
                                    : "#DC2626"
                                  : theme.isDarkMode
                                    ? "#FBBF24"
                                    : "#B45309"
                              }
                            />
                            <Text
                              style={[
                                styles.summaryTimerText,
                                countdownText === "Cerrado" && {
                                  color: theme.isDarkMode
                                    ? "#F87171"
                                    : "#DC2626",
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {countdownText}
                            </Text>
                          </View>
                        </>
                      ) : null}
                    </View>

                    <View style={styles.summaryEditBadge}>
                      <MaterialIcons
                        name="edit"
                        size={15}
                        color={
                          theme.isDarkMode
                            ? theme.colors.textSecondary
                            : "#475569"
                        }
                      />
                    </View>
                  </Pressable>

                  {/* Barra de filtro por modalidad cuando es TIEMPOS_V2 en modo colapsado */}
                  {gameType === "TIEMPOS_V2" && (
                    <View style={styles.modalityFilterBar}>
                      {availableFilterTabs.map((tab) => {
                        const active = modalityFilter === tab.key;
                        return (
                          <TouchableOpacity
                            key={tab.key}
                            onPress={() => setModalityFilter(tab.key)}
                            style={[
                              styles.modalityPill,
                              active && {
                                backgroundColor: theme.primary,
                                borderColor: theme.isDarkMode
                                  ? theme.colors.borderStrong
                                  : theme.primary,
                              },
                            ]}
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.modalityPillText,
                                active && { color: "#FFFFFF" },
                              ]}
                            >
                              {tab.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </>
              ) : (
                <View style={styles.formCard}>
                  <View style={styles.formRow}>
                    <Pressable
                      style={[
                        styles.selectorDropdown,
                        { flex: 1 },
                        theme.isDarkMode && {
                          backgroundColor: theme.colors.inputBg,
                        },
                      ]}
                      onPress={() => setModalVisible(true)}
                    >
                      <View style={{ flex: 1, justifyContent: "center" }}>
                        <Text style={styles.selectorLabelSub}>SORTEO</Text>
                        <Text
                          style={[
                            styles.selectorValue,
                            !selectedSorteo?.name && {
                              color: theme.isDarkMode
                                ? theme.colors.placeholder
                                : "#94A3B8",
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {selectedSorteo?.name || "Seleccionar Sorteo"}
                        </Text>
                      </View>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                      />
                    </Pressable>

                    {Platform.OS === "web" ? (
                      <View style={{ flex: 1 }}>
                        <DatePickerWeb
                          value={fecha}
                          label="FECHA"
                          isDropdown={true}
                          onChange={(date) => {
                            if (date) {
                              setFecha(date);
                              mFechaSeleccionada.setFecha(date);
                            }
                          }}
                        />
                      </View>
                    ) : (
                      <>
                        <Pressable
                          onPress={() => setShowPicker(true)}
                          style={[
                            styles.selectorDropdown,
                            { flex: 1 },
                            theme.isDarkMode && {
                              backgroundColor: theme.colors.inputBg,
                            },
                          ]}
                        >
                          <View style={{ flex: 1, justifyContent: "center" }}>
                            <Text style={styles.selectorLabelSub}>FECHA</Text>
                            <Text
                              style={styles.selectorValue}
                              numberOfLines={1}
                            >
                              {formatDateDisplay(fecha) || "Selecciona fecha"}
                            </Text>
                          </View>
                          <MaterialIcons
                            name="calendar-today"
                            size={18}
                            color={
                              theme.isDarkMode ? theme.colors.icon : "#64748B"
                            }
                          />
                        </Pressable>

                        {showPicker && (
                          <DateTimePicker
                            value={fecha}
                            mode="date"
                            display={
                              Platform.OS === "android"
                                ? "calendar"
                                : "spinner"
                            }
                            onChange={handleDateChange}
                          />
                        )}
                      </>
                    )}
                  </View>

                  {/* Fila 2: Selector de Edición */}
                  {selectedSorteo && fecha ? (
                    <View style={[styles.formRow, { marginTop: 8 }]}>
                      <Pressable
                        style={[
                          styles.selectorDropdown,
                          { flex: 1 },
                          theme.isDarkMode && {
                            backgroundColor: theme.colors.inputBg,
                          },
                        ]}
                        onPress={() => {
                          setEdicionModalVisible(true);
                        }}
                      >
                        <View style={{ flex: 1, justifyContent: "center" }}>
                          <Text style={styles.selectorLabelSub}>EDICIÓN</Text>
                          <View style={styles.editionValueRow}>
                            <Text
                              style={[
                                styles.selectorValue,
                                !activeSelectedDraw && {
                                  color: theme.isDarkMode
                                    ? theme.colors.placeholder
                                    : "#94A3B8",
                                },
                                { flexShrink: 1 },
                              ]}
                              numberOfLines={1}
                            >
                              {selectedDrawIds.length > 1
                                ? `${selectedDrawIds.length} ediciones seleccionadas`
                                : activeSelectedDraw?.label ||
                                  (activeSelectedDraw?.closesAt
                                    ? `Cierre: ${formatClosesAtHour(
                                        activeSelectedDraw.closesAt,
                                      )}`
                                    : "Seleccionar Edición")}
                            </Text>
                            {countdownText ? (
                              <View style={styles.countdownBadge}>
                                <MaterialIcons
                                  name="timer"
                                  size={11}
                                  color={
                                    theme.isDarkMode ? "#FBBF24" : "#B45309"
                                  }
                                />
                                <Text style={styles.countdownBadgeText}>
                                  {countdownText}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                        <MaterialIcons
                          name="arrow-drop-down"
                          size={24}
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#64748B"
                          }
                        />
                      </Pressable>
                    </View>
                  ) : null}

                  {/* Botón para colapsar en móvil */}
                  {!isWeb && selectedSorteo?.id && fecha && (
                    <TouchableOpacity
                      style={styles.collapseButton}
                      onPress={() => setIsHeaderCollapsed(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.collapseButtonText}>Listo</Text>
                      <MaterialIcons
                        name="expand-less"
                        size={18}
                        color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                      />
                    </TouchableOpacity>
                  )}

                  {/* Barra de filtro por modalidad cuando es TIEMPOS_V2 */}
                  {gameType === "TIEMPOS_V2" && (
                    <View style={styles.modalityFilterBar}>
                      {availableFilterTabs.map((tab) => {
                        const active = modalityFilter === tab.key;
                        return (
                          <TouchableOpacity
                            key={tab.key}
                            onPress={() => setModalityFilter(tab.key)}
                            style={[
                              styles.modalityPill,
                              active && {
                                backgroundColor: theme.primary,
                                borderColor: theme.isDarkMode
                                  ? theme.colors.borderStrong
                                  : theme.primary,
                              },
                            ]}
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.modalityPillText,
                                active && { color: "#FFFFFF" },
                              ]}
                            >
                              {tab.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {/* Card de Resumen 2x2 del Sorteo (Visible en Web Grande en el panel izquierdo) */}
              {isWeb && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryGridRow}>
                    <View
                      style={[styles.summaryCell, styles.summaryCellRightBorder]}
                    >
                      <Text style={styles.summaryLabel}>VENTA BASE</Text>
                      <Text style={styles.summaryValueDark}>
                        ₡{ventaBaseTotal.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>VENTA EXTRAS</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          ventaExtrasTotal > 0 && {
                            color: theme.isDarkMode ? "#4ADE80" : "#1B8755",
                          },
                        ]}
                      >
                        ₡{ventaExtrasTotal.toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.summaryRowSeparator} />

                  <View style={styles.summaryGridRow}>
                    <View
                      style={[styles.summaryCell, styles.summaryCellRightBorder]}
                    >
                      <Text style={styles.summaryLabel}>TICKETS VENDIDOS</Text>
                      <Text style={styles.summaryValueDark}>
                        {ticketsEdicion.length}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>
                        SELECCIONES CON VENTA
                      </Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          { color: theme.accentText },
                        ]}
                      >
                        {gameType === "TIEMPOS_V2"
                          ? `${seleccionesConVenta} / 100`
                          : seleccionesConVenta}
                      </Text>
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* PANEL DERECHO / INFERIOR: Tabla Cuadrícula 00-99 o Lista de Selecciones */}
            <View style={styles.listContainer}>
              <View style={styles.tableMetaBar}>
                <Text style={styles.tableMetaTitle}>
                  {gameType === "TIEMPOS_V2"
                    ? "TABLA GENERAL"
                    : "SELECCIONES VENDIDAS"}
                </Text>

                <View style={styles.tableMetaRight}>
                  <View style={styles.tableCountBadge}>
                    <Text style={styles.tableCountText}>
                      {seleccionesConVenta} con venta
                    </Text>
                  </View>
                  {!isWeb && ticketsEdicion.length > 0 && (
                    <Text style={styles.ticketsMetaText}>
                      {ticketsEdicion.length}{" "}
                      {ticketsEdicion.length === 1 ? "ticket" : "tickets"}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.tableCard}>
                {gameType === "TIEMPOS_V2" ? (
                  <>
                    <View
                      style={[
                        styles.tableHeaderRow,
                        {
                          backgroundColor: theme?.primary || "#1B8755",
                          borderBottomColor: "rgba(255, 255, 255, 0.12)",
                        },
                      ]}
                    >
                      <View style={styles.headerCol}>
                        <Text
                          style={[
                            styles.tableHeaderText,
                            { color: headerTextColor },
                          ]}
                        >
                          00 - 24
                        </Text>
                      </View>
                      <View style={styles.headerCol}>
                        <Text
                          style={[
                            styles.tableHeaderText,
                            { color: headerTextColor },
                          ]}
                        >
                          25 - 49
                        </Text>
                      </View>
                      <View style={styles.headerCol}>
                        <Text
                          style={[
                            styles.tableHeaderText,
                            { color: headerTextColor },
                          ]}
                        >
                          50 - 74
                        </Text>
                      </View>
                      <View style={styles.headerCol}>
                        <Text
                          style={[
                            styles.tableHeaderText,
                            { color: headerTextColor },
                          ]}
                        >
                          75 - 99
                        </Text>
                      </View>
                    </View>

                    <FlatList
                      data={itemsGrid}
                      renderItem={renderGridRow}
                      keyExtractor={(_, index) => `row-${index}`}
                      style={{ flex: 1 }}
                      nestedScrollEnabled={true}
                      showsVerticalScrollIndicator={true}
                      contentContainerStyle={
                        itemsGrid.length === 0
                          ? { flexGrow: 1 }
                          : { paddingVertical: 6, paddingHorizontal: 4 }
                      }
                      ListEmptyComponent={
                        <View style={styles.emptyTableContainer}>
                          <MaterialIcons
                            name="grid-on"
                            size={38}
                            color={
                              theme.isDarkMode
                                ? theme.colors.borderStrong
                                : "#CBD5E1"
                            }
                          />
                          <Text style={styles.emptyTableTitle}>
                            Sin datos para mostrar
                          </Text>
                          <Text style={styles.emptyTableSubtitle}>
                            Selecciona un sorteo y una fecha para consultar la
                            venta general por número
                          </Text>
                        </View>
                      }
                    />
                  </>
                ) : (
                  <>
                    <View
                      style={[
                        styles.tableHeaderRow,
                        {
                          justifyContent: "space-between",
                          paddingHorizontal: 14,
                          backgroundColor: theme?.primary || "#1B8755",
                          borderBottomColor: "rgba(255, 255, 255, 0.12)",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tableHeaderText,
                          { color: headerTextColor },
                        ]}
                      >
                        MODALIDAD Y SELECCIÓN
                      </Text>
                      <Text
                        style={[
                          styles.tableHeaderText,
                          { color: headerTextColor },
                        ]}
                      >
                        JUGADAS / MONTO
                      </Text>
                    </View>

                    <FlatList
                      data={groupedSelections}
                      renderItem={renderGroupedSelectionRow}
                      keyExtractor={(item) => item.key}
                      style={{ flex: 1 }}
                      nestedScrollEnabled={true}
                      showsVerticalScrollIndicator={true}
                      contentContainerStyle={
                        groupedSelections.length === 0
                          ? { flexGrow: 1 }
                          : { paddingVertical: 6, paddingHorizontal: 8 }
                      }
                      ListEmptyComponent={
                        <View style={styles.emptyTableContainer}>
                          <MaterialIcons
                            name="format-list-bulleted"
                            size={38}
                            color={
                              theme.isDarkMode
                                ? theme.colors.borderStrong
                                : "#CBD5E1"
                            }
                          />
                          <Text style={styles.emptyTableTitle}>
                            Sin selecciones vendidas
                          </Text>
                          <Text style={styles.emptyTableSubtitle}>
                            No se registran jugadas vendidas para este sorteo en
                            la fecha seleccionada
                          </Text>
                        </View>
                      }
                    />
                  </>
                )}
              </View>
            </View>
          </View>

          {/* Footer / Barra de Total */}
          <View style={styles.totalBar}>
            <View style={styles.totalBarLeft} />

            <View style={styles.totalTextGroup}>
              <Text style={styles.totalLabel}>TOTAL:</Text>
              <Text style={[styles.totalValue, { color: theme.accentText }]}>
                ₡{Number(montoTotal || 0).toLocaleString()}
              </Text>
            </View>
          </View>
        </View>

        {/* Selector de Sorteos V2 */}
        <SorteoSelectorV2Modal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          sorteos={sorteos}
          selectedSorteo={selectedSorteo}
          selectedDrawIds={selectedDrawIds}
          selectedDate={fecha}
          onSelectSorteo={(sorteo, chosenDrawIds) => {
            selectSorteo(sorteo);
            if (Array.isArray(chosenDrawIds) && chosenDrawIds.length > 0) {
              setSelectedDrawIds([chosenDrawIds[0]]);
            }
            if (sorteo?.id) {
              fetchVentaGeneralV2(sorteo.id, fechaStr);
            }
          }}
          onSelectDrawIds={(ids) => {
            const singleId = Array.isArray(ids) && ids.length > 0 ? [ids[0]] : [];
            setSelectedDrawIds(singleId);
          }}
          draws={dayDraws}
        />

        {/* Selector de Edición V2 */}
        <EdicionSelectorV2Modal
          visible={edicionModalVisible}
          onClose={() => {
            setEdicionModalVisible(false);
          }}
          selectedSorteo={selectedSorteo}
          selectedDate={fecha}
          selectedDrawIds={selectedDrawIds}
          allowMultiSelect={false}
          onSelectDrawIds={(ids) => {
            const singleId = Array.isArray(ids) && ids.length > 0 ? [ids[0]] : [];
            setSelectedDrawIds(singleId);
          }}
          primaryColor={theme.primary}
          draws={dayDraws}
        />
      </View>
    </Provider>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    paddingRight: 14,
    paddingLeft: 14,
    paddingBottom: 12,
    justifyContent: "flex-start",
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
  formAndListContainer: {
    flexDirection: "column",
    marginTop: 10,
    flex: 1,
    minHeight: 0,
  },
  webLayout: {
    flexDirection: "row",
    gap: 16,
    marginTop: 12,
  },
  formContainer: {
    marginBottom: 8,
  },
  webFormContainer: {
    width: 380,
    minWidth: 360,
    marginBottom: 0,
  },
  webFormContainerCompact: {
    width: 320,
    minWidth: 300,
  },
  formCardSummary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 8,
    minHeight: 40,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  summaryContentRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginRight: 4,
    overflow: "hidden",
  },
  summarySorteoText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
    flexShrink: 0,
    maxWidth: "28%",
  },
  summaryDot: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
    marginHorizontal: 3,
  },
  summaryDateText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    flexShrink: 0,
  },
  summaryTimerWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    flexShrink: 0,
  },
  summaryTimerText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B45309",
  },
  summaryEditionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563EB",
    flexShrink: 1,
    maxWidth: "28%",
  },
  summaryEditBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  selectorLabelSub: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 1,
  },
  editionValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  countdownBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  countdownBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#B45309",
  },
  collapseButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 4,
  },
  collapseButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  formCard: {
    backgroundColor: "#ffffff",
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
  formRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectorDropdown: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
  },
  selectorTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectorDateBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  selectorDateBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  selectorValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  drawSubLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 1,
  },
  modalityFilterBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  modalityPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  modalityPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
  },

  // Summary Card en Panel Izquierdo (Web Grande)
  summaryCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 4,
    paddingHorizontal: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  summaryGridRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  summaryRowSeparator: {
    height: 1,
    backgroundColor: "#EEF2F6",
    marginHorizontal: 6,
  },
  summaryCell: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  summaryCellRightBorder: {
    borderRightWidth: 1,
    borderRightColor: "#EEF2F6",
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 4,
    textTransform: "uppercase",
  },
  summaryValueDark: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
  },

  // Contenedor de Lista / Cuadrícula
  listContainer: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  tableMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    paddingHorizontal: 4,
    gap: 8,
  },
  tableMetaTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  tableMetaRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  tableCountBadge: {
    backgroundColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tableCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },
  ticketsMetaText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
  },
  tableCard: {
    flex: 1,
    minHeight: 0,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  headerCol: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },

  // Filas y Celdas de la Cuadrícula 00-99
  gridRow: {
    flexDirection: "row",
    paddingVertical: 3,
    paddingHorizontal: 2,
    gap: 6,
  },
  gridRowAlt: {
    backgroundColor: "#FAFAFA",
  },
  gridCell: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 5,
    justifyContent: "center",
  },
  gridCellDesktop: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  gridCellActive: {
    backgroundColor: "#F8FAFC",
    borderColor: "#94A3B8",
  },
  cellNumRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  numBadge: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  numBadgeEmpty: {
    backgroundColor: "#F1F5F9",
  },
  numBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  numBadgeTextEmpty: {
    color: "#64748B",
  },
  cellAmountRow: {
    marginTop: 2,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  cellAmountText: {
    fontSize: 11,
    flexShrink: 1,
    textAlign: "right",
  },
  cellAmountTextDesktop: {
    fontSize: 12,
  },
  cellAmountActive: {
    fontWeight: "800",
    color: "#0F172A",
  },
  cellAmountEmpty: {
    fontWeight: "500",
    color: "#94A3B8",
  },
  cellRevRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 3,
    paddingTop: 3,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    minWidth: 0,
  },
  cellRevAmountText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#DC2626",
    textAlign: "right",
    flexShrink: 1,
  },

  // Filas agrupadas para MONAZOS y LOTTO
  selectionCardRow: {
    flexDirection: "column",
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    borderRadius: 8,
    gap: 7,
  },
  selectionTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectionBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalityBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  modalityBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  selectionValuePill: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  selectionValueText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  ticketsCountPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ticketsCountPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  selectionTotalAmount: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "right",
  },

  // Empty State
  emptyTableContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTableTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 8,
  },
  emptyTableSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
    textAlign: "center",
    maxWidth: 280,
  },

  // Footer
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
    gap: 8,
  },
  breakdownPillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  breakdownPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  breakdownPillText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#334155",
  },
  breakdownPillRev: {
    backgroundColor: "#E6F4EA",
    borderColor: "#A7F3D0",
  },
  breakdownPillRevText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1B8755",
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
