/* global setTimeout, clearTimeout */
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
  Platform,
  ScrollView,
  FlatList,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
  Modal,
} from "react-native";
import { Provider, Portal } from "react-native-paper";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { CameraView, useCameraPermissions } from "expo-camera";
import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";
import { WebView } from "react-native-webview";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";

import { useSnackbar } from "../context/SnackbarContext";
import { useAuth } from "../context/AuthContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useTour } from "../context/TourContext";
import { useKeypad } from "../context/KeypadContext";
import { getKeypadHeight } from "../components/v2/NumericKeypadV2";
import { useV2Catalog } from "../context/V2CatalogContext";
import { formatDate, formatHour_custom } from "../utils/datetimeUtils";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";
import getHtml2Canvas from "../utils/getHtml2Canvas";
import { getServerNow, formatGamesApiError } from "../utils/v2/gamesApiClient";
import { formatResultSummary } from "../utils/v2/v2FinancialCalculator";
import {
  findLocalPrizesForQuery,
  hasReventadosSupport,
  getAvailableRevBalls,
} from "../utils/v2/v2LocalPrizeSearch";
import {
  getReventadosDrumBalls,
  findDrumBall,
  resolveDrumBallAppearance,
} from "../utils/v2/reventadosDrumUtils";
import JsBarcode from "jsbarcode";
import { printReceiptV2BLE } from "../utils/v2/printTicketV2BLE";
import { buildPremiosTicketViewModelV2 } from "../utils/v2/ticketViewModelV2";
import {
  renderEscPosPreviewHTML,
  hydrateEscPosPreviewDOM,
  getPaperColumns,
} from "../utils/v2/escPosTicketV2";
import PrintTicketV2Modal from "../components/v2/PrintTicketV2Modal";
import SorteoSelectorV2Modal from "../components/v2/SorteoSelectorV2Modal";
import EdicionSelectorV2Modal from "../components/v2/EdicionSelectorV2Modal";
import ShowcaseSpotlight from "../components/showcase/ShowcaseSpotlight";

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

export default function PremiosV2Screen({ navigation }) {
  const ticketRef = useRef(null);
  const iframeRef = useRef(null);
  const printRenderArgsRef = useRef(null);
  const [iframeHeight, setIframeHeight] = useState(140);
  const [webviewHeight, setWebviewHeight] = useState(140);
  const [generateImage, setGenerateImage] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const isSharingRef = useRef(false);
  const [printPreviewSeq, setPrintPreviewSeq] = useState(0);

  const [html, setHtml] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [dialogPrintVisible, setDialogPrintVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [payingPrizeId, setPayingPrizeId] = useState(null);

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const isFocused = useIsFocused();
  const { showSnackbar, showConfirm } = useSnackbar();
  const { userData, ticketProfile, logout } = useAuth();
  const paperSize =
    getPaperColumns(ticketProfile?.printerSize) >= 48 ? "80" : "58";
  const previewPaperWidth = paperSize === "80" ? 345 : 230;
  const shareCaptureSource = useMemo(() => {
    if (
      Platform.OS === "web" ||
      !generateImage ||
      !html ||
      !printRenderArgsRef.current?.model
    ) {
      return null;
    }
    return {
      html: renderEscPosPreviewHTML(printRenderArgsRef.current.model, {
        printerSize: paperSize,
        captureForShare: true,
      }),
    };
  }, [generateImage, html, paperSize]);
  const { theme, paperTheme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const {
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    setDockRect,
  } = useKeypad();

  const isPremiosKeypadActive = Boolean(
    isKeypadVisible && activeFieldId === "premios_search",
  );
  const keypadSlotRef = useRef(null);
  const keypadSlotHeight = useMemo(
    () => getKeypadHeight(height, isWeb, true),
    [height, isWeb],
  );

  const measureKeypadSlot = useCallback(() => {
    if (Platform.OS !== "web" || !isFocused || !isPremiosKeypadActive) {
      return;
    }
    const node = keypadSlotRef.current;
    if (!node) return;
    if (typeof node.getBoundingClientRect === "function") {
      const r = node.getBoundingClientRect();
      if (r && r.width > 0) {
        setDockRect((prev) => {
          if (
            prev &&
            Math.abs(prev.left - r.left) < 1 &&
            Math.abs(prev.top - r.top) < 1 &&
            Math.abs(prev.width - r.width) < 1 &&
            Math.abs(prev.height - r.height) < 1
          ) {
            return prev;
          }
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        });
      }
    }
  }, [isFocused, isPremiosKeypadActive, setDockRect]);

  useEffect(() => {
    if (Platform.OS !== "web" || !isFocused || !isPremiosKeypadActive) {
      if (isFocused && !isPremiosKeypadActive) {
        setDockRect(null);
      }
      return;
    }
    const raf = requestAnimationFrame(measureKeypadSlot);
    return () => cancelAnimationFrame(raf);
  }, [
    isWeb,
    isFocused,
    isPremiosKeypadActive,
    width,
    height,
    measureKeypadSlot,
    setDockRect,
  ]);

  useEffect(() => {
    if (!isFocused && activeFieldId === "premios_search") {
      closeKeypad();
      setDockRect(null);
    }
  }, [isFocused, activeFieldId, closeKeypad, setDockRect]);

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
  const [fecha, setFecha] = useState(() => mFechaSeleccionada.getFecha() || getServerNow());
  const [showPicker, setShowPicker] = useState(false);
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
  const [countdownText, setCountdownText] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [revBall, setRevBall] = useState("BLANCA");
  const searchInputRef = useRef(null);

  const [draws, setDraws] = useState([]);
  const [drawsLoadedKey, setDrawsLoadedKey] = useState("");
  const [prizes, setPrizes] = useState([]);
  const [soldTickets, setSoldTickets] = useState([]);
  const [apiTotals, setApiTotals] = useState(null);
  const fetchSeqRef = useRef(0);

  // Escáner de cámara para código de barras
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scannedLock, setScannedLock] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  // Showcase Tour: Nueva ubicación del botón Imprimir en barra inferior
  const { isStepPending, markStepCompleted } = useTour();
  const printTotalBtnRef = useRef(null);
  const [printShowcaseVisible, setPrintShowcaseVisible] = useState(false);

  const handleFinishPrintShowcase = useCallback(() => {
    setPrintShowcaseVisible(false);
    markStepCompleted("premios_v2_print_button");
  }, [markStepCompleted]);

  useEffect(() => {
    if (
      !isFocused ||
      loading ||
      modalVisible ||
      edicionModalVisible ||
      scannerVisible ||
      dialogPrintVisible ||
      showPicker ||
      !isStepPending("premios_v2_print_button")
    ) {
      setPrintShowcaseVisible(false);
      return;
    }

    const timer = setTimeout(() => {
      setPrintShowcaseVisible(true);
    }, 600);

    return () => clearTimeout(timer);
  }, [
    isFocused,
    loading,
    modalVisible,
    edicionModalVisible,
    scannerVisible,
    dialogPrintVisible,
    showPicker,
    isStepPending,
  ]);

  const formattedDate = formatDate(fecha, "EE dd/MM/yyyy");
  const fechaStr = useMemo(() => formatDate(fecha, "yyyy-MM-dd"), [fecha]);

  const activeSelectedDraw = useMemo(() => {
    if (selectedDrawIds.length > 0) {
      const foundInDraws = (draws || []).find(
        (d) => String(d.id) === String(selectedDrawIds[0]),
      );
      if (foundInDraws) return foundInDraws;
      const found = (selectedSorteo?.upcomingDraws || []).find(
        (d) => String(d.id) === String(selectedDrawIds[0]),
      );
      if (found) return found;
    }
    return draws?.[0] || selectedSorteo?.upcomingDraws?.[0] || null;
  }, [draws, selectedDrawIds, selectedSorteo]);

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

  const fetchPrizesAndDraws = useCallback(
    async (sorteoIdParam, dateStrParam) => {
      const seq = ++fetchSeqRef.current;
      if (!sorteoIdParam || !dateStrParam) {
        setDraws([]);
        setPrizes([]);
        setSoldTickets([]);
        setApiTotals(null);
        return;
      }
      setLoading(true);
      try {
        const [drawsRes, prizesRes, ticketsRes] = await Promise.all([
          apiCall({
            path: "/draws",
            query: { drawDay: dateStrParam, sorteoId: sorteoIdParam },
          }).catch(() => ({ data: { draws: [] } })),
          apiCall({
            path: "/prizes",
            query: { drawDay: dateStrParam, sorteoId: sorteoIdParam },
          }),
          apiCall({
            path: "/tickets",
            query: {
              drawDay: dateStrParam,
              sorteoId: sorteoIdParam,
              queueStatus: "FNS",
              status: 201,
              limit: 500,
            },
          }).catch((err) => {
            if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
              throw err;
            }
            return { data: { items: [] } };
          }),
        ]);

        if (seq !== fetchSeqRef.current) return;

        const drawsList = Array.isArray(drawsRes?.data?.draws)
          ? drawsRes.data.draws
          : [];
        const prizesList = Array.isArray(prizesRes?.data?.prizes)
          ? prizesRes.data.prizes
          : [];

        const rawTickets = Array.isArray(ticketsRes?.data?.items)
          ? ticketsRes.data.items.filter(
              (t) =>
                (!t.queueStatus || t.queueStatus === "FNS") &&
                Number(t.status) === 201,
            )
          : Array.isArray(ticketsRes?.data?.tickets)
          ? ticketsRes.data.tickets.filter(
              (t) =>
                (!t.queueStatus || t.queueStatus === "FNS") &&
                Number(t.status) === 201,
            )
          : [];

        const needsHydration = rawTickets.some(
          (t) =>
            !Array.isArray(t.lines) &&
            !Array.isArray(t.plays) &&
            !Array.isArray(t.ticket?.lines) &&
            !Array.isArray(t.ticket?.plays),
        );

        let hydratedTickets = rawTickets;
        if (needsHydration && rawTickets.length > 0 && rawTickets.length <= 300) {
          hydratedTickets = [];
          const chunkSize = 20;
          for (let i = 0; i < rawTickets.length; i += chunkSize) {
            const chunk = rawTickets.slice(i, i + chunkSize);
            const detailResults = await Promise.all(
              chunk.map((t) =>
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
            hydratedTickets.push(...detailResults);
          }
        }

        if (seq !== fetchSeqRef.current) return;

        // Cruzar cada premio con su ticket vendido para poblar clientName y ticketCode
        // cuando GET /prizes no incluye los datos del cliente.
        const ticketsById = {};
        const ticketsByCode = {};
        hydratedTickets.forEach((t) => {
          const tid = t?.id ?? t?.ticketId;
          if (tid != null) ticketsById[String(tid)] = t;
          const tcode = t?.code ?? t?.ticketCode;
          if (tcode) ticketsByCode[String(tcode)] = t;
        });

        const resolveClient = (obj) => {
          if (!obj || typeof obj !== "object") return "";
          const val =
            obj.clientName ||
            obj.client_name ||
            obj.customerName ||
            obj.customer_name ||
            obj.client ||
            obj.cliente ||
            obj.ticket?.clientName ||
            obj.ticket?.client_name ||
            obj.ticket?.customerName ||
            obj.ticket?.client ||
            "";
          return typeof val === "string" ? val.trim() : "";
        };

        const missingTicketIds = Array.from(
          new Set(
            prizesList
              .filter((p) => {
                if (resolveClient(p)) return false;
                const matched =
                  (p?.ticketId != null && ticketsById[String(p.ticketId)]) ||
                  (p?.ticketCode && ticketsByCode[String(p.ticketCode)]) ||
                  null;
                return !resolveClient(matched);
              })
              .map((p) => p?.ticketId)
              .filter((id) => id != null),
          ),
        );

        if (missingTicketIds.length > 0 && missingTicketIds.length <= 50) {
          await Promise.all(
            missingTicketIds.map((tid) =>
              apiCall({ path: `/tickets/${tid}`, silent: true })
                .then((r) => {
                  const fetched = r?.data?.ticket || r?.data;
                  if (fetched) {
                    ticketsById[String(tid)] = {
                      ...(ticketsById[String(tid)] || {}),
                      ...fetched,
                    };
                  }
                })
                .catch(() => null),
            ),
          );
        }

        if (seq !== fetchSeqRef.current) return;

        const enrichedPrizes = prizesList.map((p) => {
          const matchedTicket =
            (p?.ticketId != null && ticketsById[String(p.ticketId)]) ||
            (p?.ticketCode && ticketsByCode[String(p.ticketCode)]) ||
            null;
          const clientName = resolveClient(p) || resolveClient(matchedTicket);
          const ticketCode =
            p.ticketCode || matchedTicket?.code || matchedTicket?.ticketCode || "";
          return {
            ...p,
            ...(clientName ? { clientName } : {}),
            ...(ticketCode ? { ticketCode } : {}),
          };
        });

        setDraws(drawsList);
        setDrawsLoadedKey(`${sorteoIdParam}_${dateStrParam}`);
        setPrizes(enrichedPrizes);
        setSoldTickets(hydratedTickets);
        setApiTotals(prizesRes?.data?.totals || null);
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
          showSnackbar("⚠️ El usuario no tiene permisos.", 3);
          if (logout) logout();
          setPrizes([]);
          setSoldTickets([]);
          setApiTotals(null);
          return;
        }
        showSnackbar(formatGamesApiError(err), 3);
        setPrizes([]);
        setSoldTickets([]);
        setApiTotals(null);
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [apiCall, showSnackbar, logout],
  );

  const selectedDrawIdsKey = useMemo(
    () =>
      Array.isArray(selectedDrawIds)
        ? selectedDrawIds.map(String).sort().join(",")
        : "",
    [selectedDrawIds],
  );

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
      Array.isArray(draws) && draws.length > 0 ? draws : upcomingOnDate;

    if (availableDraws.length > 0) {
      const validIds = selectedDrawIds.filter((id) =>
        availableDraws.some((d) => String(d.id) === String(id)),
      );
      if (validIds.length === 0) {
        const defaultDraw =
          availableDraws.find((d) => d.result != null) || availableDraws[0];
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
    draws,
    drawsLoadedKey,
    selectedDrawIdsKey,
  ]);

  useFocusEffect(
    useCallback(() => {
      const f = mFechaSeleccionada.getFecha() || getServerNow();
      setFecha(f);
      if (selectedSorteo?.id) {
        fetchPrizesAndDraws(selectedSorteo.id, formatDate(f, "yyyy-MM-dd"));
      } else {
        refreshCatalog(true);
      }
    }, [selectedSorteo?.id, fetchPrizesAndDraws, refreshCatalog]),
  );

  useEffect(() => {
    if (selectedSorteo?.id && fechaStr) {
      fetchPrizesAndDraws(selectedSorteo.id, fechaStr);
    }
  }, [selectedSorteo?.id, fechaStr, fetchPrizesAndDraws]);

  const prevFechaAutoSorteoRef = useRef(fechaStr);
  useEffect(() => {
    const dateChanged = prevFechaAutoSorteoRef.current !== fechaStr;
    prevFechaAutoSorteoRef.current = fechaStr;
    if (!dateChanged || !fecha || !Array.isArray(sorteos) || sorteos.length === 0) return;
    const fStr = fechaStr;
    const hasEditionsOnDate = (s) =>
      Array.isArray(s?.upcomingDraws) &&
      s.upcomingDraws.some((d) => resolveDrawDay(d) === fStr);

    if (selectedSorteo && !hasEditionsOnDate(selectedSorteo) && draws.length === 0) {
      const validSorteo = sorteos.find(hasEditionsOnDate);
      if (validSorteo && validSorteo.id !== selectedSorteo?.id) {
        selectSorteo(validSorteo);
        if (validSorteo.id) {
          fetchPrizesAndDraws(validSorteo.id, fStr);
        }
      }
    }
  }, [fechaStr, fecha, sorteos, selectedSorteo?.id, draws.length, selectSorteo, fetchPrizesAndDraws]);

  const activeDraw = useMemo(() => {
    if (!Array.isArray(draws) || draws.length === 0) return null;
    if (Array.isArray(selectedDrawIds) && selectedDrawIds.length > 0) {
      const found = draws.find((d) =>
        selectedDrawIds.some((id) => String(id) === String(d.id)),
      );
      if (found) return found;
    }
    return draws.find((d) => d.result != null) || draws[0];
  }, [draws, selectedDrawIds]);

  useEffect(() => {
    const targetDraw = activeSelectedDraw || activeDraw;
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
  }, [activeSelectedDraw?.closesAt, activeDraw?.closesAt]);

  const resultSummaryText = useMemo(
    () => formatResultSummary(activeDraw, selectedSorteo?.gameType),
    [activeDraw, selectedSorteo?.gameType],
  );

  const [activeTab, setActiveTab] = useState("PENDIENTES"); // "PENDIENTES" | "PAGADOS"

  const targetDrawIds = useMemo(() => {
    if (selectedDrawIds.length > 0) return selectedDrawIds;
    if (activeSelectedDraw?.id) return [activeSelectedDraw.id];
    if (activeDraw?.id) return [activeDraw.id];
    return [];
  }, [selectedDrawIds, activeSelectedDraw?.id, activeDraw?.id]);

  const hasReventados = useMemo(
    () => hasReventadosSupport(selectedSorteo),
    [selectedSorteo],
  );
  const drumBalls = useMemo(
    () => getReventadosDrumBalls(selectedSorteo),
    [selectedSorteo],
  );
  const availableRevBalls = useMemo(
    () => getAvailableRevBalls(selectedSorteo),
    [selectedSorteo],
  );
  useEffect(() => {
    setRevBall(availableRevBalls[0] || "BLANCA");
  }, [selectedSorteo?.id, availableRevBalls]);
  const activeRevBallMeta = useMemo(() => {
    const matched = findDrumBall(drumBalls, revBall);
    return resolveDrumBallAppearance(
      matched || { code: revBall, label: revBall },
    );
  }, [drumBalls, revBall]);
  const toggleRevBall = () => {
    setRevBall((prev) => {
      const idx = availableRevBalls.indexOf(prev);
      return (
        availableRevBalls[(idx + 1) % availableRevBalls.length] ||
        availableRevBalls[0] ||
        "BLANCA"
      );
    });
  };

  // Premios filtrados estrictamente por sorteo / fecha / edición activa
  const editionPrizes = useMemo(() => {
    if (!prizes || prizes.length === 0) return [];
    const activeId =
      selectedDrawIds.length > 0
        ? selectedDrawIds[0]
        : activeSelectedDraw?.id || activeDraw?.id || null;
    if (!activeId) return prizes;

    return prizes.filter((p) => {
      const pDrawId = p.drawId ?? p.draw?.id ?? null;
      if (!pDrawId) return true;
      if (selectedDrawIds.length > 0) {
        return selectedDrawIds.some((id) => String(id) === String(pDrawId));
      }
      return String(pDrawId) === String(activeId);
    });
  }, [prizes, selectedDrawIds, activeSelectedDraw?.id, activeDraw?.id]);

  // Búsqueda local de tiquetes premiados cuando aún no existen premios oficiales (/prizes vacío)
  const localMatchedPrizes = useMemo(() => {
    if (editionPrizes.length > 0) return [];
    if (!searchQuery.trim()) return [];
    return findLocalPrizesForQuery({
      tickets: soldTickets,
      query: searchQuery,
      sorteo: selectedSorteo,
      targetDrawIds,
      revBall,
    });
  }, [
    editionPrizes.length,
    searchQuery,
    soldTickets,
    selectedSorteo,
    targetDrawIds,
    revBall,
  ]);

  const isLocalSearchMode =
    editionPrizes.length === 0 &&
    searchQuery.trim().length > 0 &&
    localMatchedPrizes.length > 0;

  useEffect(() => {
    if (isLocalSearchMode && activeTab === "PAGADOS") {
      setActiveTab("PENDIENTES");
    }
  }, [isLocalSearchMode, activeTab]);

  const activePrizesSource = useMemo(
    () => (isLocalSearchMode ? localMatchedPrizes : editionPrizes),
    [isLocalSearchMode, localMatchedPrizes, editionPrizes],
  );

  // Totales basados en la edición seleccionada (o en la búsqueda local activa)
  const totals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let pending = 0;
    let count = 0;
    let paidCount = 0;
    let pendingCount = 0;

    activePrizesSource.forEach((p) => {
      if (p.superseded) return;
      const amt = Number(p.totalPrize || 0);
      total += amt;
      count += 1;
      if (p.isPaid) {
        paid += amt;
        paidCount += 1;
      } else {
        pending += amt;
        pendingCount += 1;
      }
    });

    return { total, paid, pending, count, paidCount, pendingCount };
  }, [activePrizesSource]);

  // Premios filtrados por Tab activo (Pendientes vs Pagados) y Búsqueda
  const filteredPrizes = useMemo(() => {
    let list = activePrizesSource;

    if (activeTab === "PENDIENTES") {
      list = list.filter((p) => !p.isPaid && !p.superseded);
    } else if (activeTab === "PAGADOS") {
      list = list.filter((p) => p.isPaid || p.superseded);
    }

    if (isLocalSearchMode) {
      return list;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter((p) => {
      const byTicketId = String(p.ticketId || "").toLowerCase().includes(q);
      const byCode = String(p.ticketCode || "").toLowerCase().includes(q);
      const bySelection = String(p.selection || "").toLowerCase().includes(q);
      const byWinningNum =
        p.winningNumber !== undefined && p.winningNumber !== null
          ? String(p.winningNumber).padStart(2, "0").toLowerCase().includes(q) ||
            String(p.winningNumber).toLowerCase().includes(q)
          : false;
      const byClient = String(p.clientName || p.ticket?.clientName || "")
        .toLowerCase()
        .includes(q);
      const byBetType = String(p.betType || "").toLowerCase().includes(q);
      return (
        byTicketId ||
        byCode ||
        bySelection ||
        byWinningNum ||
        byClient ||
        byBetType
      );
    });
  }, [activePrizesSource, activeTab, searchQuery, isLocalSearchMode]);

  // Impresión de reporte general o recibo de pago individual (mismo diseño térmico que tiquete de venta 58mm / 80mm)
  const handlePrintReport = useCallback(() => {
    closeKeypad();
    Keyboard.dismiss();
    setIframeHeight(140);
    setWebviewHeight(140);
    setActiveReceipt(null);

    const model = buildPremiosTicketViewModelV2({
      prizes: activePrizesSource.filter((p) => !p.superseded),
      total: totals.total,
      sorteoSeleccionado: selectedSorteo,
      activeDraw: activeSelectedDraw || activeDraw,
      fecha,
      resultSummary:
        resultSummaryText ||
        (isLocalSearchMode && searchQuery.trim()
          ? `Búsqueda local: ${searchQuery.trim()}`
          : ""),
      vendedorData: userData,
      ticketProfile,
      singlePaymentReceipt: null,
      isSinglePayment: false,
    });

    printRenderArgsRef.current = { model };
    const htmlGenerado = renderEscPosPreviewHTML(model, {
      printerSize: paperSize,
    });
    setHtml(htmlGenerado);
    setLoaded(false);
    setGenerateImage(false);
    isSharingRef.current = false;
    setPrintPreviewSeq((s) => s + 1);
    setDialogPrintVisible(true);
  }, [
    closeKeypad,
    activePrizesSource,
    totals.total,
    selectedSorteo,
    activeSelectedDraw,
    activeDraw,
    fecha,
    resultSummaryText,
    isLocalSearchMode,
    searchQuery,
    userData,
    ticketProfile,
    paperSize,
  ]);

  // Si cambia el ancho de papel mientras la vista previa está abierta, re-renderizar con el nuevo formato
  useEffect(() => {
    if (!dialogPrintVisible || !printRenderArgsRef.current?.model) return;
    setIframeHeight(140);
    setWebviewHeight(140);
    setHtml(
      renderEscPosPreviewHTML(printRenderArgsRef.current.model, {
        printerSize: paperSize,
      }),
    );
  }, [paperSize, dialogPrintVisible]);

  React.useLayoutEffect(() => {
    if (!navigation?.setOptions) return;
    navigation.setOptions({
      title: "PREMIOS",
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
            onPress={() =>
              selectedSorteo?.id && fetchPrizesAndDraws(selectedSorteo.id, fechaStr)
            }
            style={{ marginRight: 16 }}
          >
            <MaterialIcons name="refresh" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      ),
    });
  }, [
    navigation,
    theme.primary,
    theme.isDarkMode,
    theme.colors.headerBorder,
    selectedSorteo?.id,
    fechaStr,
    fetchPrizesAndDraws,
  ]);

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const handleMessage = (event) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        event.data.type === "htmlHeight"
      ) {
        const newHeight = parseInt(event.data.height, 10);
        if (newHeight > 0) {
          setIframeHeight((prev) => (newHeight > prev ? newHeight : prev));
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const isWebMobile = () => {
    if (typeof navigator === "undefined") return false;
    return /Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(
      navigator.userAgent,
    );
  };

  const handlePrintBt = async () => {
    try {
      if (Platform.OS === "web") {
        const iframeWindow = iframeRef?.current?.contentWindow;
        if (iframeWindow) {
          iframeWindow.focus();
          iframeWindow.print();
        }
        if (!isWebMobile()) {
          setTimeout(() => {
            setDialogPrintVisible(false);
          }, 100);
        }
        return;
      }

      if (Platform.OS === "android" || Platform.OS === "ios") {
        const ok = await printReceiptV2BLE({
          model: printRenderArgsRef.current?.model || null,
          receipt: activeReceipt,
          sorteo: selectedSorteo,
          vendedorData: userData,
          ticketProfile,
          esReimpresion: false,
          onError: (msg) => showSnackbar(msg, 3),
        });

        if (ok) {
          showSnackbar("Impresión enviada correctamente.", 1);
          setDialogPrintVisible(false);
        }
      }
    } catch (e) {
      console.error("Error al imprimir:", e);
      showSnackbar(
        "Hubo un error al imprimir. Revisa la conexión con la impresora.",
        3,
      );
    }
  };

  useEffect(() => {
    if (!html || !loaded) return;

    const compartir = async () => {
      if (Platform.OS === "web") {
        let container = null;
        try {
          const html2canvas = getHtml2Canvas();
          if (!html2canvas) {
            showSnackbar("html2canvas no disponible en esta plataforma.", 3);
            return;
          }

          container = window.document.createElement("div");
          container.innerHTML = html;
          container.style.width = paperSize === "80" ? "80mm" : "58mm";
          container.style.margin = "0";
          container.style.padding = "0";
          container.style.boxSizing = "border-box";
          container.style.backgroundColor = "white";
          container.style.position = "fixed";
          container.style.left = "-9999px";
          container.style.top = "0";

          window.document.body.appendChild(container);
          hydrateEscPosPreviewDOM(container, JsBarcode);
          await new Promise((r) => window.setTimeout(r, 150));

          const targetEl = container.querySelector("#paper") || container;
          const canvas = await html2canvas(targetEl, {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
          });

          const blob = await new Promise((resolve) =>
            canvas.toBlob((b) => resolve(b), "image/png"),
          );

          if (blob) {
            const ClipboardItem = window.ClipboardItem || window.clipboardItem;
            const clipboardItem = new ClipboardItem({ "image/png": blob });
            try {
              await navigator.clipboard.write([clipboardItem]);
              showSnackbar(
                "✅ Imagen copiada. Ahora podés pegarla en WhatsApp Web (Ctrl+V).",
                1,
              );
              setDialogPrintVisible(false);
              window.location.href = "whatsapp://";
            } catch (error) {
              console.error("❌ Error copiando al portapapeles:", error);
              showSnackbar(
                "Tu navegador no permite copiar imágenes al portapapeles.",
                3,
              );
            }
          } else {
            showSnackbar("No fue posible generar la imagen del ticket.", 3);
          }
        } catch (err) {
          console.error("Error al generar imagen para compartir:", err);
          showSnackbar("Error al generar la imagen del ticket.", 3);
        } finally {
          if (container && container.parentNode) {
            container.parentNode.removeChild(container);
          }
          setGenerateImage(false);
          setLoaded(false);
        }
      } else {
        setGenerateImage(true);
      }
    };

    compartir();
  }, [loaded, html, paperSize, showSnackbar]);

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (event?.type === "dismissed") return;
    if (selectedDate) {
      setFecha(selectedDate);
      mFechaSeleccionada.setFecha(selectedDate);
    }
  };

  // Escaneo de código de barras de tiquete
  const handleOpenScanner = async () => {
    if (Platform.OS === "web") {
      showSnackbar("En versión web puede escribir o escanear con lector USB en el buscador.", 2);
      searchInputRef.current?.focus?.();
      return;
    }
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        showSnackbar("Permiso de cámara requerido para escanear códigos de barras.", 3);
        return;
      }
    }
    setScannedLock(false);
    setScannerVisible(true);
  };

  const handleBarcodeScanned = async ({ data }) => {
    if (scannedLock || !data) return;
    setScannedLock(true);
    setScannerVisible(false);

    const code = String(data).trim();
    if (!code) return;

    setSearchQuery(code);
    try {
      setLoading(true);
      const res = await apiCall({
        path: `/tickets/by-code/${encodeURIComponent(code)}`,
        method: "GET",
      });
      const ticket = res?.data;
      if (ticket?.id) {
        setSearchQuery(String(ticket.code || ticket.id));
        if (ticket.sorteoId && ticket.sorteoId !== selectedSorteo?.id) {
          selectSorteo(ticket.sorteoId);
        }
        showSnackbar(`✅ Tiquete #${ticket.id} localizado.`, 1);
      }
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

  // Pago de premio individual: POST /api/v2/games/prizes/:id/pay
  const handlePayPrize = async (prize) => {
    if (!prize?.id || payingPrizeId) return;
    setPayingPrizeId(prize.id);
    try {
      const res = await apiCall({
        path: `/prizes/${prize.id}/pay`,
        method: "POST",
      });

      showSnackbar(`✅ Premio del ticket #${prize.ticketId} pagado.`, 1);

      if (selectedSorteo?.id) {
        await fetchPrizesAndDraws(selectedSorteo.id, fechaStr);
      }

      const receipt = res?.data?.receipt || null;
      setActiveReceipt(receipt);

      const model = buildPremiosTicketViewModelV2({
        prizes: [{ ...prize, isPaid: true }],
        total: prize.totalPrize,
        sorteoSeleccionado: selectedSorteo,
        activeDraw: activeSelectedDraw || activeDraw,
        fecha,
        resultSummary: resultSummaryText || "",
        vendedorData: userData,
        ticketProfile,
        singlePaymentReceipt: receipt,
        isSinglePayment: true,
      });

      printRenderArgsRef.current = { model };
      const htmlComprobante = renderEscPosPreviewHTML(model, {
        printerSize: paperSize,
      });

      closeKeypad();
      Keyboard.dismiss();
      setIframeHeight(140);
      setWebviewHeight(140);
      setHtml(htmlComprobante);
      setLoaded(false);
      setGenerateImage(false);
      isSharingRef.current = false;
      setPrintPreviewSeq((s) => s + 1);
      setDialogPrintVisible(true);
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

  const confirmAndPayPrize = (prize) => {
    const amountFormatted = `₡${Number(prize.totalPrize || 0).toLocaleString()}`;
    if (showConfirm) {
      showConfirm({
        title: "CONFIRMACIÓN DE PAGO",
        message: `¿Confirmar pago del premio #${prize.ticketId || prize.id} por ${amountFormatted}?`,
        confirmText: "PAGAR",
        cancelText: "CERRAR",
        confirmColor: "#16A34A",
        icon: "payment",
        onConfirm: () => handlePayPrize(prize),
      });
    } else {
      handlePayPrize(prize);
    }
  };

  const headerTextColor = useMemo(
    () => (theme?.isDarkSecondary ? "#ffffff" : "#334155"),
    [theme?.isDarkSecondary],
  );

  // Franja de resultado oficial según gameType
  const renderOfficialResultStrip = () => {
    const result = activeDraw?.result;
    const gameType = selectedSorteo?.gameType || "TIEMPOS_V2";

    if (!result) {
      return (
        <View style={styles.resultStripEmpty}>
          <MaterialIcons
            name="hourglass-empty"
            size={15}
            color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
          />
          <Text style={styles.resultStripEmptyText}>
            {activeDraw?.status === "SETTLED"
              ? "Sorteo liquidado"
              : "Resultado oficial aún no publicado para esta fecha"}
          </Text>
        </View>
      );
    }

    if (gameType === "TIEMPOS_V2" || result.number !== undefined) {
      const matchedBall = findDrumBall(drumBalls, result.ball);
      const ballMeta = resolveDrumBallAppearance(
        matchedBall || { code: result.ball, label: result.ball || "Blanca" },
      );

      return (
        <View style={styles.resultStripContainer}>
          <View style={styles.resultPillDark}>
            <Text style={styles.resultPillDarkText}>
              Exacto: {String(result.number ?? "--").padStart(2, "0")}
            </Text>
          </View>

          {result.ball && (
            <View
              style={[
                styles.resultPillBall,
                {
                  backgroundColor: ballMeta.pillBg,
                  borderColor: ballMeta.pillBorder,
                },
              ]}
            >
              <View
                style={[
                  styles.miniBallDot,
                  {
                    backgroundColor: ballMeta.dotColor,
                    borderColor: ballMeta.dotBorder,
                  },
                ]}
              />
              <Text
                style={[
                  styles.resultPillBallText,
                  { color: ballMeta.textColor },
                ]}
              >
                Bolita: {result.ball}
              </Text>
            </View>
          )}

          {result.megaNumber !== undefined && result.megaNumber !== null && (
            <View style={styles.resultPillMega}>
              <Text style={styles.resultPillMegaText}>
                ⚡ Mega: {result.megaNumber}
              </Text>
            </View>
          )}

          {result.multiplier !== undefined && result.multiplier !== null && (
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
              >
                ✖️ Multi: {result.multiplier}
              </Text>
            </View>
          )}
        </View>
      );
    }

    if (gameType === "MONAZOS" || Array.isArray(result.digits)) {
      const digits = Array.isArray(result.digits) ? result.digits : [];
      return (
        <View style={styles.resultStripContainer}>
          <Text style={styles.resultGamePrefix}>Monazos:</Text>
          <View style={styles.monazosPillsWrap}>
            <View style={styles.monazosDigitPill}>
              <Text style={styles.monazosDigitText}>
                {digits.join(" - ") || "--"}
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
        <View style={[styles.resultStripContainer, { flexDirection: "column", alignItems: "flex-start" }]}>
          <View style={styles.lottoRow}>
            <Text style={styles.lottoRowLabel}>Lotto:</Text>
            <View style={styles.lottoBallsWrap}>
              {lottoNums.map((n, idx) => (
                <View key={`l-${idx}`} style={styles.lottoBallEmerald}>
                  <Text style={styles.lottoBallText}>
                    {String(n).padStart(2, "0")}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {revanchaNums.length > 0 && (
            <View style={[styles.lottoRow, { marginTop: 4 }]}>
              <Text style={styles.lottoRowLabel}>Revancha:</Text>
              <View style={styles.lottoBallsWrap}>
                {revanchaNums.map((n, idx) => (
                  <View key={`r-${idx}`} style={styles.lottoBallPurple}>
                    <Text style={styles.lottoBallText}>
                      {String(n).padStart(2, "0")}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      );
    }

    return null;
  };

  const renderPrizeItem = ({ item: p }) => {
    const isPaid = Boolean(p.isPaid);
    const isSuperseded = Boolean(p.superseded);
    const isLocalMatch = Boolean(p.isLocalMatch);
    const isPaying = payingPrizeId === p.id;
    const components = Array.isArray(p.components) ? p.components : [];

    const displaySelection =
      p.selection ||
      (p.winningNumber !== undefined
        ? String(p.winningNumber).padStart(2, "0")
        : "--");

    return (
      <View
        style={[
          styles.ticketCard,
          (isPaid || isSuperseded) && styles.ticketCardPaid,
        ]}
      >
        {/* Cabecera: Ticket # • Código y Cliente a la izq; Badges de Modalidad, Número, Estado a la der */}
        <View style={styles.ticketCardHeader}>
          <View style={{ flex: 1, paddingRight: 8, minWidth: 0 }}>
            <Text style={styles.ticketCardId}>
              Ticket #{p.ticketId || p.id}
            </Text>
            {p.ticketCode ? (
              <Text style={styles.ticketCardCode} numberOfLines={1}>
                {p.ticketCode}
              </Text>
            ) : null}
            <Text style={styles.ticketCardClient} numberOfLines={1}>
              {p.clientName ||
                p.client_name ||
                p.customerName ||
                p.ticket?.clientName ||
                p.ticket?.client_name ||
                "Sin nombre"}
            </Text>
          </View>

          <View style={styles.ticketBadgeRow}>
            {p.betType ? (
              <View style={styles.betTypeBadge}>
                <Text style={styles.betTypeBadgeText}>{p.betType}</Text>
              </View>
            ) : null}

            <View style={styles.ticketNumBadge}>
              <Text style={styles.ticketNumBadgeText}>
                #{displaySelection}
              </Text>
            </View>

            {isLocalMatch ? (
              <View style={styles.ticketLocalTag}>
                <Text style={styles.ticketLocalTagText}>LOCAL</Text>
              </View>
            ) : isSuperseded ? (
              <View style={styles.ticketSupersededTag}>
                <Text style={styles.ticketSupersededTagText}>
                  SUPERSEDED
                </Text>
              </View>
            ) : isPaid ? (
              <View style={styles.ticketPaidTag}>
                <Text style={styles.ticketPaidTagText}>PAGADO</Text>
              </View>
            ) : (
              <View style={styles.ticketPendingTag}>
                <Text style={styles.ticketPendingTagText}>PENDIENTE</Text>
              </View>
            )}
          </View>
        </View>

        {/* Cuerpo del Card: Desglose de componentes (o BASE) + Divisor + Total a pagar */}
        <View style={styles.ticketCardBody}>
          {components.length > 0 ? (
            components.map((comp, cIdx) => {
              const kind = String(
                comp.kind || comp.betType || "Componente",
              ).toUpperCase();
              return (
                <View key={cIdx} style={styles.ticketLine}>
                  <Text style={styles.ticketLineLabel}>
                    {kind}
                    {comp.betAmount
                      ? comp.multiplier
                        ? ` (₡${Number(comp.betAmount || 0).toLocaleString()} × ${comp.multiplier})`
                        : ` (₡${Number(comp.betAmount || 0).toLocaleString()})`
                      : ""}
                    :
                  </Text>
                  <Text style={styles.ticketLineVal}>
                    ₡{Number(comp.prizeAmount || 0).toLocaleString()}
                  </Text>
                </View>
              );
            })
          ) : (
            <View style={styles.ticketLine}>
              <Text style={styles.ticketLineLabel}>BASE:</Text>
              <Text style={styles.ticketLineVal}>
                ₡{Number(p.normalPrize ?? p.totalPrize ?? 0).toLocaleString()}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.ticketLine,
              {
                marginTop: 4,
                paddingTop: 4,
                borderTopWidth: 1,
                borderColor: theme.isDarkMode ? theme.colors.border : "#E2E8F0",
              },
            ]}
          >
            <Text style={styles.ticketTotalLabel}>Total a pagar:</Text>
            <Text style={styles.ticketTotalVal}>
              ₡{Number(p.totalPrize || 0).toLocaleString()}
            </Text>
          </View>
        </View>

        {/* Botón ancho completo (solo para premios oficiales del servidor) */}
        {!isLocalMatch && !isPaid && !isSuperseded && (
          <TouchableOpacity
            disabled={Boolean(isPaying)}
            style={[
              styles.btnPagarTicket,
              {
                backgroundColor: theme.isDarkMode ? "#2B2B34" : "#0F172A",
                ...(theme.isDarkMode && {
                  borderWidth: 1,
                  borderColor: theme.colors.borderStrong,
                }),
              },
              isPaying && { opacity: 0.6 },
            ]}
            onPress={() => confirmAndPayPrize(p)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="payment" size={16} color="#fff" />
            <Text style={styles.btnPagarTicketText}>
              {isPaying ? "PROCESANDO..." : "✓ PAGAR PREMIO"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <Provider theme={paperTheme}>
      <View style={{ flex: 1 }}>
        {loading && (
          <TouchableWithoutFeedback>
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
          <View style={[styles.formAndListContainer, isWeb && styles.webLayout]}>
            {/* PANEL IZQUIERDO / SUPERIOR: Filtros y Resumen */}
            <View
              style={[
                styles.formContainer,
                isWeb && [
                  styles.webFormContainer,
                  width < 960 && styles.webFormContainerCompact,
                ],
              ]}
            >
              {/* Sección Selectores Sorteo / Fecha / Edición (colapsable en móvil) */}
              {!isWeb && isHeaderCollapsed ? (
                <Pressable
                  style={styles.formCardSummary}
                  onPress={() => {
                    searchInputRef.current?.blur?.();
                    Keyboard.dismiss();
                    setIsHeaderCollapsed(false);
                  }}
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
                        : (activeDraw || activeSelectedDraw)?.label ||
                          ((activeDraw || activeSelectedDraw)?.closesAt
                            ? formatClosesAtHour(
                                (activeDraw || activeSelectedDraw).closesAt,
                              )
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
                                color: theme.isDarkMode ? "#F87171" : "#DC2626",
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
              ) : null}

              {/* Card 1: Sorteo, Fecha, Edición (si no colapsado), Resultado Oficial y Buscador/Escáner */}
              <View style={styles.formCard}>
                {!isWeb && isHeaderCollapsed ? null : (
                  <>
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
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#64748B"
                          }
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
                              <Text style={styles.selectorValue} numberOfLines={1}>
                                {formattedDate || "Selecciona fecha"}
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
                                Platform.OS === "android" ? "calendar" : "spinner"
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
                                  !(activeDraw || activeSelectedDraw) && {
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
                                  : (activeDraw || activeSelectedDraw)?.label ||
                                    ((activeDraw || activeSelectedDraw)?.closesAt
                                      ? `Cierre: ${formatClosesAtHour(
                                          (activeDraw || activeSelectedDraw)
                                            .closesAt,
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
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#64748B"
                          }
                        />
                      </TouchableOpacity>
                    )}
                  </>
                )}

                {/* Franja de Resultado Oficial */}
                <View style={{ marginTop: (!isWeb && isHeaderCollapsed) ? 0 : 8 }}>{renderOfficialResultStrip()}</View>

                {/* Fila de Búsqueda por código/número + Bolita Reventados (en búsqueda local) + Escáner */}
                <View style={styles.numeroInputRow}>
                  <View style={styles.searchInputWrapper}>
                    <TextInput
                      ref={searchInputRef}
                      placeholder="Buscar por # código o número..."
                      placeholderTextColor={
                        theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                      }
                      showSoftInputOnFocus={false}
                      inputMode="none"
                      style={[
                        styles.numeroInput,
                        searchQuery.length > 0 && { paddingRight: 32 },
                      ]}
                      value={searchQuery}
                      onPressIn={() => {
                        if (Platform.OS !== "web" || !isWeb || isKeypadVisible) {
                          if (!isWeb) {
                            setIsHeaderCollapsed(true);
                          }
                          openKeypad({
                            fieldId: "premios_search",
                            value: searchQuery,
                            onChangeText: (v) => {
                              setSearchQuery(v);
                              updateValue("premios_search", v);
                            },
                            onEnter: () => {
                              searchInputRef.current?.blur?.();
                              closeKeypad();
                            },
                            mode: "numeric",
                          });
                        }
                      }}
                      onFocus={() => {
                        if (!isWeb) {
                          setIsHeaderCollapsed(true);
                        }
                        if (Platform.OS !== "web" || !isWeb || isKeypadVisible) {
                          openKeypad({
                            fieldId: "premios_search",
                            value: searchQuery,
                            onChangeText: (v) => {
                              setSearchQuery(v);
                              updateValue("premios_search", v);
                            },
                            onEnter: () => {
                              searchInputRef.current?.blur?.();
                              closeKeypad();
                            },
                            mode: "numeric",
                          });
                        }
                      }}
                      onChangeText={(t) => {
                        setSearchQuery(t);
                        updateValue("premios_search", t);
                      }}
                      returnKeyType="search"
                    />

                    {searchQuery.length > 0 && (
                      <TouchableOpacity
                        style={styles.clearSearchBtn}
                        onPress={() => {
                          setSearchQuery("");
                          updateValue("premios_search", "");
                          searchInputRef.current?.focus();
                        }}
                      >
                        <MaterialIcons
                          name="close"
                          size={18}
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#64748B"
                          }
                        />
                      </TouchableOpacity>
                    )}
                  </View>

                  {hasReventados && editionPrizes.length === 0 && (
                    <TouchableOpacity
                      style={[
                        styles.bolitaButton,
                        {
                          borderColor: activeRevBallMeta.pillBorder,
                          backgroundColor: activeRevBallMeta.pillBg,
                        },
                      ]}
                      onPress={toggleRevBall}
                      activeOpacity={0.8}
                      accessibilityLabel={`Bolita reventados: ${revBall}`}
                    >
                      <View
                        style={[
                          styles.bolitaCircle,
                          {
                            backgroundColor: activeRevBallMeta.dotColor,
                            borderColor: activeRevBallMeta.dotBorder,
                          },
                        ]}
                      />
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.bolitaButton,
                      {
                        borderColor: theme.isDarkMode
                          ? theme.colors.borderStrong
                          : theme.primary || "#2563EB",
                      },
                    ]}
                    onPress={handleOpenScanner}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name="qr-code-scanner"
                      size={20}
                      color={
                        theme.isDarkMode
                          ? theme.accentText
                          : theme.primary || "#2563EB"
                      }
                    />
                  </TouchableOpacity>

                  {isWeb && (
                    <TouchableOpacity
                      style={[
                        styles.bolitaButton,
                        isKeypadVisible &&
                          activeFieldId === "premios_search" && {
                            backgroundColor: theme.isDarkMode
                              ? theme.colors.surfaceMuted
                              : "#E2E8F0",
                          },
                        {
                          borderColor: theme.isDarkMode
                            ? theme.colors.borderStrong
                            : theme.primary || "#2563EB",
                        },
                      ]}
                      onPress={() =>
                        toggleKeypad({
                          fieldId: "premios_search",
                          value: searchQuery,
                          onChangeText: (v) => {
                            setSearchQuery(v);
                            updateValue("premios_search", v);
                          },
                          mode: "numeric",
                        })
                      }
                      activeOpacity={0.8}
                      accessibilityLabel="Mostrar teclado"
                    >
                      <MaterialIcons
                        name="keyboard"
                        size={20}
                        color={
                          theme.isDarkMode
                            ? theme.accentText
                            : theme.primary || "#2563EB"
                        }
                      />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Card 2: Resumen de Premios 2x2 (Visible en Web Grande en el panel izquierdo) */}
              {isWeb && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryGridRow}>
                    <View
                      style={[
                        styles.summaryCell,
                        styles.summaryCellRightBorder,
                      ]}
                    >
                      <Text style={styles.summaryLabel}>TOTAL PREMIOS</Text>
                      <Text style={styles.summaryValueDark}>
                        ₡{totals.total.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>PAGADOS</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          totals.paid > 0 && {
                            color: theme.isDarkMode ? "#4ADE80" : "#16A34A",
                          },
                        ]}
                      >
                        ₡{totals.paid.toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.summaryRowSeparator} />

                  <View style={styles.summaryGridRow}>
                    <View
                      style={[
                        styles.summaryCell,
                        styles.summaryCellRightBorder,
                      ]}
                    >
                      <Text style={styles.summaryLabel}>PENDIENTES</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          totals.pending > 0 && {
                            color: theme.isDarkMode ? "#F87171" : "#DC2626",
                          },
                        ]}
                      >
                        ₡{totals.pending.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>TIQUETES PREMIADOS</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          { color: theme.accentText },
                        ]}
                      >
                        {totals.count}
                      </Text>
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* PANEL DERECHO / INFERIOR: Lista de Tickets Premiados */}
            <View style={styles.listContainer}>
              <View style={styles.tableMetaBar}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Text style={styles.tableMetaTitle}>TICKETS PREMIADOS</Text>
                  <View style={styles.tableCountBadge}>
                    <Text style={styles.tableCountText}>
                      {totals.count}{" "}
                      {totals.count === 1 ? "premio" : "premios"}
                    </Text>
                  </View>
                </View>

                {resultSummaryText ? (
                  <View style={styles.metaRightGroup}>
                    <View
                      style={[
                        styles.winningNumTag,
                        theme.isDarkMode && {
                          borderColor: theme.colors.borderStrong,
                        },
                      ]}
                    >
                      <Text style={styles.winningNumTagText}>
                        {resultSummaryText}
                      </Text>
                    </View>
                  </View>
                ) : isLocalSearchMode ? (
                  <View style={styles.metaRightGroup}>
                    <View style={styles.localSearchTag}>
                      <Text style={styles.localSearchTagText}>
                        Búsqueda local: #{searchQuery.trim()}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* TABS DE PAGADOS / PENDIENTES */}
              <View style={styles.tabsContainer}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setActiveTab("PENDIENTES")}
                  style={[
                    styles.tabButton,
                    activeTab === "PENDIENTES" && styles.tabButtonActivePending,
                  ]}
                >
                  <View style={styles.tabHeaderRow}>
                    <MaterialIcons
                      name="pending-actions"
                      size={15}
                      color={
                        activeTab === "PENDIENTES"
                          ? theme.isDarkMode
                            ? "#F87171"
                            : "#DC2626"
                          : theme.isDarkMode
                            ? theme.colors.icon
                            : "#64748B"
                      }
                    />
                    <Text
                      style={[
                        styles.tabText,
                        activeTab === "PENDIENTES" && styles.tabTextActivePending,
                      ]}
                    >
                      Pendientes ({totals.pendingCount})
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.tabAmountText,
                      activeTab === "PENDIENTES"
                        ? { color: theme.isDarkMode ? "#F87171" : "#DC2626" }
                        : {
                            color: theme.isDarkMode
                              ? theme.colors.textSecondary
                              : "#64748B",
                          },
                    ]}
                  >
                    ₡{totals.pending.toLocaleString()}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setActiveTab("PAGADOS")}
                  style={[
                    styles.tabButton,
                    activeTab === "PAGADOS" && styles.tabButtonActivePaid,
                  ]}
                >
                  <View style={styles.tabHeaderRow}>
                    <MaterialIcons
                      name="check-circle-outline"
                      size={15}
                      color={
                        activeTab === "PAGADOS"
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
                        styles.tabText,
                        activeTab === "PAGADOS" && styles.tabTextActivePaid,
                      ]}
                    >
                      Pagados ({totals.paidCount})
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.tabAmountText,
                      activeTab === "PAGADOS"
                        ? { color: theme.isDarkMode ? "#4ADE80" : "#16A34A" }
                        : {
                            color: theme.isDarkMode
                              ? theme.colors.textSecondary
                              : "#64748B",
                          },
                    ]}
                  >
                    ₡{totals.paid.toLocaleString()}
                  </Text>
                </TouchableOpacity>
              </View>

              <FlatList
                data={filteredPrizes}
                renderItem={renderPrizeItem}
                keyExtractor={(item, index) =>
                  item.id ? String(item.id) : `prize-v2-${index}`
                }
                style={{ flex: 1 }}
                nestedScrollEnabled={true}
                showsVerticalScrollIndicator={true}
                contentContainerStyle={
                  filteredPrizes.length === 0
                    ? { flexGrow: 1 }
                    : { paddingBottom: 16 }
                }
                ListEmptyComponent={
                  <View style={styles.emptyTableContainer}>
                    <MaterialIcons
                      name={
                        searchQuery.trim()
                          ? "receipt-long"
                          : activeTab === "PENDIENTES"
                          ? "pending-actions"
                          : "check-circle"
                      }
                      size={40}
                      color={
                        theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"
                      }
                    />
                    <Text style={styles.emptyTableTitle}>
                      {searchQuery.trim()
                        ? "Sin premios coincidentes"
                        : activeTab === "PENDIENTES"
                        ? "Sin premios pendientes"
                        : "Sin premios pagados"}
                    </Text>
                    <Text style={styles.emptyTableSubtitle}>
                      {searchQuery.trim()
                        ? editionPrizes.length === 0 &&
                          (selectedSorteo?.gameType || "TIEMPOS_V2") === "TIEMPOS_V2" &&
                          /^\d{1}$/.test(searchQuery.trim())
                          ? "Ingrese los 2 dígitos del número (ej. 03, 36) para buscar premios localmente"
                          : `No se encontraron premios que coincidan con "${searchQuery.trim()}"`
                        : activeTab === "PENDIENTES"
                        ? "No hay premios pendientes de pago para esta edición"
                        : "No hay premios pagados registrados para esta edición"}
                    </Text>
                  </View>
                }
              />
              {isWeb && isPremiosKeypadActive && (
                <View
                  ref={keypadSlotRef}
                  collapsable={false}
                  onLayout={measureKeypadSlot}
                  style={{ height: keypadSlotHeight, width: "100%", marginTop: 8 }}
                  pointerEvents="none"
                />
              )}
            </View>
          </View>

          {!isWeb && isPremiosKeypadActive && (
            <View
              ref={keypadSlotRef}
              collapsable={false}
              onLayout={measureKeypadSlot}
              style={{
                height: keypadSlotHeight,
                width: "100%",
                marginTop: 4,
                marginBottom: 0,
              }}
              pointerEvents="none"
            />
          )}

          {/* Footer / Barra de Total */}
          <View
            style={[
              styles.totalBar,
              !isWeb && isPremiosKeypadActive && { marginTop: 2 },
            ]}
          >
            <Text style={styles.totalLabel}>TOTAL PREMIOS</Text>
            <TouchableOpacity
              ref={printTotalBtnRef}
              collapsable={false}
              onPress={handlePrintReport}
              activeOpacity={0.82}
              accessibilityLabel="Imprimir reporte de premios"
              style={[
                styles.printTotalButton,
                { backgroundColor: theme.primary },
              ]}
            >
              <MaterialIcons name="print" size={18} color="#FFFFFF" />
              <Text
                style={styles.printTotalText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                IMPRIMIR · ₡{Number(totals.total || 0).toLocaleString()}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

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
              fetchPrizesAndDraws(sorteo.id, fechaStr);
            }
          }}
          onSelectDrawIds={(ids) => {
            const singleId = Array.isArray(ids) && ids.length > 0 ? [ids[0]] : [];
            setSelectedDrawIds(singleId);
          }}
          draws={draws}
        />

        {/* Selector de Edición V2 (selección única de edición en Premios V2) */}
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
          draws={draws}
        />

        {/* Modal Escáner de Código de Barras */}
        <Modal
          visible={scannerVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setScannerVisible(false)}
        >
          <View style={styles.scannerModalOverlay}>
            <View style={styles.scannerCard}>
              <View style={styles.scannerHeader}>
                <Text style={styles.scannerTitle}>Escanear Código de Tiquete</Text>
                <TouchableOpacity
                  onPress={() => setScannerVisible(false)}
                  style={styles.scannerCloseButton}
                  activeOpacity={0.7}
                >
                  <MaterialIcons
                    name="close"
                    size={18}
                    color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                  />
                </TouchableOpacity>
              </View>
              <View style={styles.cameraContainer}>
                {scannerVisible && (
                  <CameraView
                    style={StyleSheet.absoluteFillObject}
                    facing="back"
                    onBarcodeScanned={scannedLock ? undefined : handleBarcodeScanned}
                  />
                )}
              </View>
              <Text style={styles.scannerHint}>
                Apunte la cámara hacia el código de barras del tiquete
              </Text>
            </View>
          </View>
        </Modal>
      </View>

      <Portal>
        <PrintTicketV2Modal
          visible={dialogPrintVisible}
          paperSize={paperSize}
          onClose={() => {
            setDialogPrintVisible(false);
            setGenerateImage(false);
            setLoaded(false);
            isSharingRef.current = false;
            setWebviewHeight(140);
            setIframeHeight(140);
          }}
          onShare={() => {
            if (!html || generateImage || loaded) return;
            if (Platform.OS !== "web" && !printRenderArgsRef.current?.model) {
              showSnackbar("No hay datos del comprobante para compartir.", 3);
              return;
            }
            isSharingRef.current = false;
            setLoaded(true);
            if (Platform.OS !== "web") {
              setGenerateImage(true);
            }
          }}
          onPrint={handlePrintBt}
          loadingShare={generateImage || loaded}
          title="TIQUETE DE PREMIOS"
        >
          {dialogPrintVisible && html && (
            <View
              style={{
                maxHeight:
                  isWeb && Platform.OS !== "web"
                    ? Math.max(200, Math.min(height * 0.6, height - 205))
                    : height * 0.6,
                width: "100%",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ScrollView
                style={{
                  width: "100%",
                  backgroundColor: theme.isDarkMode
                    ? theme.colors.background
                    : "white",
                }}
                contentContainerStyle={{
                  alignItems: "center",
                  paddingVertical: 8,
                }}
              >
                <View
                  ref={ticketRef}
                  collapsable={false}
                  style={{
                    width: previewPaperWidth,
                    maxWidth: "100%",
                    borderWidth: 1,
                    borderColor: "#CBD5E1",
                    borderRadius: 6,
                    overflow: "hidden",
                    backgroundColor: "#FFFFFF",
                  }}
                >
                  {Platform.OS === "web" ? (
                    <iframe
                      key={`premios-iframe-${paperSize}-${printPreviewSeq}`}
                      ref={iframeRef}
                      title="premios-preview"
                      srcDoc={html}
                      style={{
                        width: "100%",
                        height: iframeHeight,
                        border: "none",
                        display: "block",
                      }}
                      sandbox="allow-scripts allow-same-origin allow-modals"
                    />
                  ) : (
                    <WebView
                      key={`premios-webview-${paperSize}-${printPreviewSeq}`}
                      originWhitelist={["*"]}
                      source={{ html }}
                      scalesPageToFit={false}
                      onMessage={(event) => {
                        const h = parseInt(event.nativeEvent.data, 10);
                        if (!Number.isNaN(h) && h > 0) setWebviewHeight(h);
                      }}
                      style={{
                        width: "100%",
                        height: webviewHeight || 140,
                        backgroundColor: "white",
                      }}
                    />
                  )}
                </View>
              </ScrollView>

              {/* WebView oculto para generar imagen en dispositivos móviles / tablets */}
              {Platform.OS !== "web" &&
                generateImage &&
                shareCaptureSource && (
                  <View
                    style={{
                      position: "absolute",
                      top: -9999,
                      left: -9999,
                      width: previewPaperWidth,
                      height: webviewHeight
                        ? Math.max(webviewHeight, 600)
                        : 1000,
                      opacity: 1,
                      pointerEvents: "none",
                    }}
                  >
                    <WebView
                      originWhitelist={["*"]}
                      renderToHardwareTextureAndroid={true}
                      source={shareCaptureSource}
                      javaScriptEnabled
                      onError={() => {
                        if (isSharingRef.current) return;
                        showSnackbar(
                          "No se pudo generar la imagen del comprobante.",
                          3,
                        );
                        setGenerateImage(false);
                        setLoaded(false);
                      }}
                      onMessage={async (event) => {
                        if (isSharingRef.current) return;
                        isSharingRef.current = true;
                        try {
                          const rawData = event.nativeEvent.data;
                          if (!rawData || typeof rawData !== "string") {
                            showSnackbar(
                              "Error: no se recibió imagen del comprobante.",
                              3,
                            );
                            return;
                          }
                          if (rawData.startsWith("ERROR:")) {
                            console.error(
                              "Error al generar imagen en WebView:",
                              rawData,
                            );
                            showSnackbar(
                              "No se pudo generar la imagen del comprobante.",
                              3,
                            );
                            return;
                          }
                          if (!rawData.startsWith("data:image/png;base64,")) {
                            console.error(
                              "Formato de imagen inválido:",
                              rawData.substring(0, 40),
                            );
                            showSnackbar("Error en el formato de imagen.", 3);
                            return;
                          }

                          const base64Image = rawData.replace(
                            "data:image/png;base64,",
                            "",
                          );
                          const path = `${FileSystem.documentDirectory}ticket_premios_v2_${Date.now()}.png`;
                          await FileSystem.writeAsStringAsync(
                            path,
                            base64Image,
                            {
                              encoding: FileSystem.EncodingType.Base64,
                            },
                          );

                          const canShare = await Sharing.isAvailableAsync();
                          if (canShare) {
                            await Sharing.shareAsync(path, {
                              mimeType: "image/png",
                              dialogTitle: "Compartir comprobante de premio",
                            });
                          } else {
                            showSnackbar(
                              "La opción de compartir no está disponible en este dispositivo.",
                              3,
                            );
                          }
                        } catch (err) {
                          console.error("Error al compartir comprobante:", err);
                          showSnackbar(
                            "Error al compartir la imagen del comprobante.",
                            3,
                          );
                        } finally {
                          isSharingRef.current = false;
                          setGenerateImage(false);
                          setLoaded(false);
                          setDialogPrintVisible(false);
                        }
                      }}
                      style={{
                        width: previewPaperWidth,
                        height: webviewHeight
                          ? Math.max(webviewHeight, 600)
                          : 1000,
                        backgroundColor: "transparent",
                      }}
                    />
                  </View>
                )}
            </View>
          )}
        </PrintTicketV2Modal>
      </Portal>

      {/* Showcase V2: Nueva ubicación del botón Imprimir en Premios */}
      <ShowcaseSpotlight
        visible={
          printShowcaseVisible && isStepPending("premios_v2_print_button")
        }
        targetRef={printTotalBtnRef}
        usePortal={true}
        theme={theme}
        badgeText="NUEVA UBICACIÓN"
        title="Botón Imprimir en la barra inferior"
        description="Ahora el botón de Imprimir está aquí abajo junto al total de premios para un acceso más rápido. Mantiene exactamente la misma función para imprimir el reporte."
        primaryButtonText="¡Entendido!"
        onPrimaryAction={handleFinishPrintShowcase}
        onTargetPress={handleFinishPrintShowcase}
        onDismiss={handleFinishPrintShowcase}
      />
    </Provider>
  );
}

const baseStyles = StyleSheet.create({
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginVertical: 8,
  },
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

  // Franja de Resultado Oficial
  resultStripEmpty: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  resultStripEmptyText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  resultStripContainer: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  resultPillDark: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  resultPillDarkText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  resultPillBall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  resultPillBallWhite: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
  },
  resultPillBallRed: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  resultPillBallGray: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  miniBallDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#94A3B8",
  },
  resultPillBallText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  resultPillMega: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  resultPillMegaText: {
    color: "#92400E",
    fontSize: 11,
    fontWeight: "800",
  },
  resultPillMulti: {
    backgroundColor: "#E0E7FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  resultPillMultiText: {
    color: "#3730A3",
    fontSize: 11,
    fontWeight: "800",
  },
  resultGamePrefix: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
  },
  monazosPillsWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  monazosDigitPill: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  monazosDigitText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  lottoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  lottoRowLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
    minWidth: 64,
  },
  lottoBallsWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  lottoBallEmerald: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#059669",
    alignItems: "center",
    justifyContent: "center",
  },
  lottoBallPurple: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#7C3AED",
    alignItems: "center",
    justifyContent: "center",
  },
  lottoBallText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  numeroInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  searchInputWrapper: {
    flex: 1,
    position: "relative",
    justifyContent: "center",
  },
  numeroInput: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  clearSearchBtn: {
    position: "absolute",
    right: 8,
    padding: 4,
  },
  bolitaButton: {
    width: 42,
    height: 40,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  bolitaButtonRed: {
    borderColor: "#FCA5A5",
    backgroundColor: "#FEF2F2",
  },
  bolitaButtonGray: {
    borderColor: "#CBD5E1",
    backgroundColor: "#F1F5F9",
  },
  bolitaCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#94A3B8",
  },
  bolitaCircleWhite: {
    backgroundColor: "#FFFFFF",
  },
  bolitaCircleRed: {
    backgroundColor: "#DC2626",
    borderColor: "#B91C1C",
  },
  bolitaCircleGray: {
    backgroundColor: "#64748B",
    borderColor: "#475569",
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

  // Panel Derecho / Lista de Tickets Premiados
  listContainer: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  tableMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 22,
    minHeight: 22,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  tableMetaTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
  },
  tableCountBadge: {
    height: 20,
    backgroundColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  tableCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
    lineHeight: 13,
  },
  metaRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  winningNumTag: {
    height: 20,
    backgroundColor: "#0F172A",
    borderWidth: 1,
    borderColor: "#0F172A",
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  winningNumTagText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 13,
  },
  localSearchTag: {
    height: 20,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  localSearchTagText: {
    color: "#92400E",
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 13,
  },
  tabsContainer: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
    width: "100%",
  },
  tabButton: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  tabButtonActivePending: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  tabButtonActivePaid: {
    backgroundColor: "#F0FDF4",
    borderColor: "#86EFAC",
  },
  tabHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 3,
  },
  tabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  tabTextActivePending: {
    color: "#DC2626",
    fontWeight: "800",
  },
  tabTextActivePaid: {
    color: "#16A34A",
    fontWeight: "800",
  },
  tabAmountText: {
    fontSize: 14,
    fontWeight: "900",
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
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },

  // Cards de cada Ticket Premiado (Diseño Idéntico a Historial)
  ticketCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    marginBottom: 8,
  },
  ticketCardPaid: {
    backgroundColor: "#F8FAFC",
    opacity: 0.85,
  },
  ticketCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  ticketCardId: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#0F172A",
  },
  ticketCardCode: {
    fontSize: 11,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontWeight: "700",
    color: "#475569",
    marginTop: 1,
    letterSpacing: 0.3,
  },
  ticketCardClient: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  ticketBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 5,
  },
  editionBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
  },
  editionBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },
  betTypeBadge: {
    backgroundColor: "#E2E8F0",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
  },
  betTypeBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#334155",
  },
  ticketNumBadge: {
    backgroundColor: "#FEF3C7",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  ticketNumBadgeText: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#92400E",
  },
  ticketPaidTag: {
    backgroundColor: "#DCFCE7",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  ticketPaidTagText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#16A34A",
  },
  ticketPendingTag: {
    backgroundColor: "#FEE2E2",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  ticketPendingTagText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#DC2626",
  },
  ticketLocalTag: {
    backgroundColor: "#FEF3C7",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  ticketLocalTagText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#92400E",
  },
  ticketSupersededTag: {
    backgroundColor: "#F1F5F9",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  ticketSupersededTagText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
  },

  ticketCardBody: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
  },
  ticketLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 2,
  },
  ticketLineLabel: {
    fontSize: 12,
    color: "#64748B",
  },
  ticketLineVal: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
  },
  ticketTotalLabel: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#0F172A",
  },
  ticketTotalVal: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#EA580C",
  },

  btnPagarTicket: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  btnPagarTicketText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  prizeCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderLeftWidth: 4,
    borderLeftColor: "#16A34A",
    padding: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  prizeCardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  prizeIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: "#F0FDF4",
    alignItems: "center",
    justifyContent: "center",
  },
  prizeInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  prizeTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 2,
  },
  prizeTicketCode: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  editionPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  editionPillText: {
    color: "#334155",
    fontSize: 10,
    fontWeight: "700",
  },
  betTypePill: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  betTypePillText: {
    color: "#334155",
    fontSize: 10,
    fontWeight: "800",
  },
  prizeNumberPill: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  prizeNumberPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  prizeClientText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    flexShrink: 1,
  },
  prizeSubInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  ticketCodeBadge: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  ticketCodeBadgeText: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 11,
    fontWeight: "700",
    color: "#0F172A",
  },
  prizeStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  prizeTimeText: {
    fontSize: 11,
    color: "#64748B",
  },
  statusTagPaid: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  statusTagPaidText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#16A34A",
  },
  statusTagPending: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  statusTagPendingText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#DC2626",
  },
  statusTagSuperseded: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  statusTagSupersededText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#475569",
  },
  prizeAmountCol: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  prizeAmountLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  prizeAmountValue: {
    fontSize: 16,
    fontWeight: "900",
    color: "#16A34A",
  },
  prizeBreakdownStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8,
  },
  prizeBreakdownItem: {
    flex: 1,
    minWidth: 120,
  },
  prizeBreakdownItemRight: {
    alignItems: "flex-end",
  },
  prizeBreakdownLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 2,
  },
  prizeBreakdownFormula: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  prizeBreakdownStrong: {
    fontWeight: "800",
    color: "#0F172A",
  },
  payActionRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  btnPayPrize: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPayPrizeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },

  // Estado Vacío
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
    textAlign: "center",
    marginTop: 4,
    maxWidth: 280,
  },

  // Footer
  totalBar: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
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
    flexShrink: 1,
  },
  breakdownPillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  breakdownPill: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#86EFAC",
  },
  breakdownPillText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#16A34A",
  },
  breakdownPillRev: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FCA5A5",
  },
  breakdownPillRevText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#DC2626",
  },
  totalTextGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#334155",
  },
  printTotalButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 35,
    paddingHorizontal: 14,
    borderRadius: 9,
    flexShrink: 1,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  printTotalText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  // Modal Escáner
  scannerModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  scannerCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    overflow: "hidden",
  },
  scannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  scannerTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  scannerCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  cameraContainer: {
    width: "100%",
    height: 260,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#0F172A",
  },
  scannerHint: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
    marginTop: 10,
  },
});
