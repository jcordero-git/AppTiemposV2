/* global setTimeout, clearTimeout, setInterval, clearInterval */
import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useLayoutEffect,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  TextInput,
  FlatList,
  useWindowDimensions,
  Platform,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
  StatusBar,
  TouchableHighlight,
} from "react-native";
import { Provider, Portal } from "react-native-paper";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { WebView } from "react-native-webview";
import JsBarcode from "jsbarcode";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import { useAuth } from "../context/AuthContext";
import { useTheme, useThemedStyles } from "../context/ThemeContext";
import { useSnackbar } from "../context/SnackbarContext";
import { useV2Catalog } from "../context/V2CatalogContext";
import { useTicketV2 } from "../models/v2/mTicketV2Context";
import mSorteoV2 from "../models/v2/mSorteoV2Singleton";
import { getServerNow, formatGamesApiError } from "../utils/v2/gamesApiClient";
import {
  generateUuidV4,
  saveOutboxItem,
  removeOutboxItem,
} from "../utils/v2/pendingSalesOutbox";
import { pollTicketUntilSettled } from "../utils/v2/ticketsBackgroundSync";
import { printReceiptV2BLE } from "../utils/v2/printTicketV2BLE";
import { buildTicketViewModelV2 } from "../utils/v2/ticketViewModelV2";
import {
  getPaperColumns,
  renderEscPosPreviewHTML,
  hydrateEscPosPreviewDOM,
} from "../utils/v2/escPosTicketV2";
import {
  generateGalloTapadoSelections,
  hydrateTicketsForGallo,
  fetchLimitsForDraws,
  normalizeSelectionForGame,
  isValidSoldTicket,
} from "../utils/v2/galloTapadoGenerator";
import { computeViolationResolutionPlan } from "../utils/v2/restrictionViolationUtils";
import getHtml2Canvas from "../utils/getHtml2Canvas";
import ConfirmModal from "../components/ConfirmModal";

import MultiDrawSelectorBar from "../components/v2/MultiDrawSelectorBar";
import TiemposV2EntryCard from "../components/v2/TiemposV2EntryCard";
import MonazosEntryCard from "../components/v2/MonazosEntryCard";
import LottoEntryCard from "../components/v2/LottoEntryCard";
import LottoGridV2Modal from "../components/v2/LottoGridV2Modal";
import NumericKeypadV2, { getKeypadHeight } from "../components/v2/NumericKeypadV2";
import { useKeypad } from "../context/KeypadContext";
import FreePlaysV2Modal from "../components/v2/FreePlaysV2Modal";
import PrintTicketV2Modal from "../components/v2/PrintTicketV2Modal";

import SorteoSelectorV2Modal from "../components/v2/SorteoSelectorV2Modal";
import EdicionSelectorV2Modal from "../components/v2/EdicionSelectorV2Modal";
import DatePickerWeb from "../components/DatePickerWeb";
import DatePickerNativeModal from "../components/DatePickerNativeModal";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";
import CategoriasPredeterminadasV2Modal from "../components/v2/CategoriasPredeterminadasV2Modal";
import TiemposVendidosV2Modal from "../components/v2/TiemposVendidosV2Modal";
import DesgloseVentaV2Modal from "../components/v2/DesgloseVentaV2Modal";
import RestringidosV2Modal from "../components/v2/RestringidosV2Modal";
import RestringidoAvisoV2Modal from "../components/v2/RestringidoAvisoV2Modal";
import PreCargarV2Modal from "../components/v2/PreCargarV2Modal";
import CopiarTiqueteV2Modal from "../components/v2/CopiarTiqueteV2Modal";
import ScreenCaptureImportV2Modal from "../components/v2/ScreenCaptureImportV2Modal";
import { useScreenCapture } from "../context/ScreenCaptureContext";
import { extractNumbersWithAi } from "../utils/v2/extractNumbersApi";
import { useTour } from "../context/TourContext";
import ShowcaseSpotlight from "../components/showcase/ShowcaseSpotlight";
import useCheckAppVersion from "../utils/versionChecker";

function generateKey() {
  return `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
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
  const now = getServerNow();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDrawDayDisplay(draw) {
  const dayStr = resolveDrawDay(draw);
  if (!dayStr) return "";
  const match = dayStr.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return dayStr;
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

function isVoidedTicket(ticket) {
  if (!ticket) return false;
  if (ticket.isAnulado === true || Boolean(ticket.voidedAt)) return true;
  const qs = ticket?.queueStatus;
  const st = Number(ticket?.status);
  const stStr =
    typeof ticket?.status === "string" ? ticket.status.toUpperCase() : "";
  if (stStr === "VOIDED" || stStr === "ANULADO") return true;
  return (
    (qs === "FNS" && st === 202) ||
    (st === 202 && qs !== "RJT" && qs !== "CRT" && qs !== "PRS")
  );
}

function formatDateDisplay(date) {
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

function formatDateNumeric(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return String(date);
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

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

function computeRowBaseSubtotal(item) {
  const base = Number(item.amount || 0);
  const rev = Number(item.reventadosAmount || 0);
  const mega = Number(item.megaAmount || 0);
  const multi = item.multiplier ? Number(item.multiplierAmount || 0) : 0;
  const revancha = item.revancha ? Number(item.revanchaAmount || 0) : 0;
  return base + rev + mega + multi + revancha;
}

/**
 * Convierte la lista de items del carrito en el arreglo plays[] esperado por
 * POST /api/v2/games/tickets/quote y POST /api/v2/games/tickets (contrato r2):
 * - Extras de TIEMPOS_V2 van EN LÍNEA en la jugada base:
 *   { betType:"EXACTO", selection:"45", amount, reventadosAmount, megaNumber, megaAmount, multiplier:true }
 * - LOTTO: { betType:"REGULAR", selection:[3,7,12,25,31], expand?:true, revancha?:true } (sin amount; precio fijo)
 * - MONAZOS: { betType:"ORDEN", selection:"1-2-3", amount }
 * Devuelve { apiPlays, playKeys } (playKeys[i] = item.key de apiPlays[i]).
 */
function isLottoItem(item) {
  return item.gameType === "LOTTO" || item.betType === "REGULAR";
}

function toLottoNumberArray(sel) {
  if (Array.isArray(sel)) return sel.map((n) => Number(n));
  return String(sel || "")
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((n) => Number(n));
}

function buildApiPlaysFromCartItems(cartItems = []) {
  const apiPlays = [];
  const playKeys = [];

  cartItems.forEach((item) => {
    const resolvedSel = item.selection || item.generatedSelection || undefined;

    const play = { betType: item.betType || "EXACTO" };

    if (isLottoItem(item)) {
      if (resolvedSel) play.selection = toLottoNumberArray(resolvedSel);
      if (item.expand) play.expand = true;
      play.amount = Number(item.amount || 600);
      if (item.revancha) {
        play.revancha = true;
        play.revanchaAmount = Number(item.revanchaAmount || 400);
        play.extras = {
          revancha: true,
          revanchaAmount: Number(item.revanchaAmount || 400),
        };
      }
    } else {
      play.amount = Number(item.amount || 0);
      if (
        resolvedSel !== undefined &&
        resolvedSel !== null &&
        resolvedSel !== ""
      ) {
        play.selection = String(resolvedSel);
      }
      if (Number(item.reventadosAmount) > 0) {
        play.reventadosAmount = Number(item.reventadosAmount);
      }
      if (Number(item.megaAmount) > 0) {
        play.megaAmount = Number(item.megaAmount);
        const megaSel = item.megaSelection || resolvedSel;
        if (megaSel) play.megaNumber = String(megaSel);
      }
      if (item.multiplier) {
        play.multiplier = true;
      }
    }

    apiPlays.push(play);
    playKeys.push(item.key);
  });

  return { apiPlays, playKeys };
}

/**
 * Evalúa si una jugada del carrito es admitida y soportada por un sorteo destino.
 * Valida tipo de juego, selección, modalidad (betType) y extras activos (Reventados, Mega, Multiplier, Revancha).
 */
function isPlaySupportedBySorteo(item, sorteo) {
  if (!item || !sorteo) return false;
  const gameType = sorteo.gameType || "TIEMPOS_V2";
  const betTypes = Array.isArray(sorteo.betTypes) ? sorteo.betTypes : [];

  // 1. Validar Tipo de Juego y formato de selección
  if (gameType === "TIEMPOS_V2") {
    if (Array.isArray(item.selection)) return false;
    const strSel = String(item.selection || "").trim();
    if (item.betType === "PRIMERO" || item.betType === "TERMINACION") {
      if (!/^\d{1}$/.test(strSel)) return false;
    } else {
      if (!/^\d{1,2}$/.test(strSel)) return false;
    }
  } else if (gameType === "MONAZOS") {
    const rawDigits = Array.isArray(item.selection)
      ? item.selection.join("")
      : String(item.selection || "").replace(/[^0-9]/g, "");
    if (!/^\d{3}$/.test(rawDigits)) return false;
  } else if (gameType === "LOTTO") {
    const rawSel = item.selection;
    if (Array.isArray(rawSel)) {
      if (rawSel.length !== 5) return false;
    } else if (typeof rawSel === "string") {
      const parts = rawSel.split(/[-,\s]+/);
      if (parts.length !== 5) return false;
    } else {
      return false;
    }
  }

  // 2. Validar que la modalidad (betType) exista en el sorteo
  const matchedBetType = betTypes.find(
    (bt) => bt.code === item.betType || bt.id === item.betType,
  );
  if (!matchedBetType) return false;

  // 3. Validar Extras requeridos por la jugada
  const supportedExtras = (matchedBetType.extras || []).map((e) => e.code);

  if (Number(item.reventadosAmount) > 0) {
    const hasReventadosSupport =
      supportedExtras.includes("REVENTADOS") ||
      sorteo.useReventado === true ||
      Boolean(sorteo.extraConfig?.reventados);
    if (!hasReventadosSupport) return false;
  }

  if (Number(item.megaAmount) > 0) {
    if (!supportedExtras.includes("MEGA")) return false;
  }

  if (item.multiplier === true) {
    if (!supportedExtras.includes("MULTIPLIER")) return false;
  }

  if (item.revancha === true || Number(item.revanchaAmount) > 0) {
    if (!supportedExtras.includes("REVANCHA")) return false;
  }

  return true;
}

export default function VentaV2Screen({ navigation }) {
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const isFocused = useIsFocused();
  const isFocusedRef = useRef(isFocused);
  useEffect(() => {
    isFocusedRef.current = isFocused;
  }, [isFocused]);

  const { userData, ticketProfile, logout } = useAuth();
  const { theme, paperTheme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { showSnackbar, showConfirm } = useSnackbar();
  const { checkVersion } = useCheckAppVersion(false);
  const hasCheckedVersionRef = useRef(false);

  const {
    sorteos,
    selectedSorteo,
    selectSorteo,
    selectedDrawIds,
    setSelectedDrawIds,
    freePlays,
    refreshFreePlays,
    refreshCatalog,
    loadingCatalog,
    catalogError,
    apiCall,
    backendUrl,
    token,
    filterOpenDraws,
    isDrawOpen,
  } = useV2Catalog();

  const {
    ticketV2,
    setTicketV2,
    idTicketRechazado,
    setIdTicketRechazado,
    resetTicketV2,
  } = useTicketV2();

  // Estado del carrito y validaciones optimistas
  const [items, setItems] = useState([]);
  const itemsQueueRef = useRef([]);
  const validationPromiseRef = useRef(Promise.resolve());
  const [pendingValidations, setPendingValidations] = useState(0);

  const {
    pendingCapture,
    isReviewModalOpen: screenCaptureModalVisible,
    openReviewModal,
    dismissPendingCapture,
    requestOcrScan,
  } = useScreenCapture();
  const [isExtractingScreenCapture, setIsExtractingScreenCapture] =
    useState(false);
  const processedCaptureIdRef = useRef(null);
  const screenCaptureMountedRef = useRef(true);
  const selectedSorteoCaptureRef = useRef(null);

  useEffect(() => {
    screenCaptureMountedRef.current = true;
    return () => {
      screenCaptureMountedRef.current = false;
    };
  }, []);

  const [clientName, setClientName] = useState("");
  const clientNameRef = useRef("");
  const clientInputRef = useRef(null);
  const entryCardRef = useRef(null);

  const {
    openKeypad,
    closeKeypad,
    toggleKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    setDockRect,
    setAmountLimits,
  } = useKeypad();

  const updateClientName = useCallback(
    (nextVal) => {
      const cleanVal = String(nextVal ?? "");
      clientNameRef.current = cleanVal;
      setClientName(cleanVal);
      updateValue("venta_clientName", cleanVal);
    },
    [updateValue],
  );

  useEffect(() => {
    clientNameRef.current = clientName;
    updateValue("venta_clientName", clientName);
  }, [clientName, updateValue]);

  const keypadVisible = Boolean(
    isKeypadVisible &&
      activeFieldId &&
      activeFieldId.startsWith("venta_entry_"),
  );
  const keypadField = keypadVisible
    ? activeFieldId.replace("venta_entry_", "")
    : null;

  const keypadSlotRef = useRef(null);
  const keypadSlotHeight = useMemo(
    () => getKeypadHeight(height, isWeb, true),
    [height, isWeb],
  );

  const buildEntryKeypadConfig = useCallback(
    (field = "monto") => ({
      fieldId: `venta_entry_${field}`,
      onPressDigit: (d) => entryCardRef.current?.onPressDigit?.(d),
      onPressDot: () => entryCardRef.current?.onPressDot?.(),
      onPressBackspace: () => entryCardRef.current?.onPressBackspace?.(),
      onPressEnter: () => entryCardRef.current?.onPressEnter?.(),
      onPressAmount: (amt) => entryCardRef.current?.onPressAmount?.(amt),
      onClose: () => {
        entryCardRef.current?.blur?.();
      },
      mode: "numeric",
      allowAmountsMode:
        field === "monto" || field === "montoRev" || field === "montoMega",
      amountLimits: selectedSorteo?.limits || null,
    }),
    [selectedSorteo?.limits],
  );

  useEffect(() => {
    if (isKeypadVisible && activeFieldId?.startsWith("venta_entry_")) {
      setAmountLimits(selectedSorteo?.limits || null);
    }
  }, [isKeypadVisible, activeFieldId, selectedSorteo?.limits, setAmountLimits]);

  const handleToggleKeypad = useCallback(
    (field) => {
      toggleKeypad(buildEntryKeypadConfig(field));
    },
    [toggleKeypad, buildEntryKeypadConfig],
  );

  const setKeypadVisible = useCallback(
    (vis, field = "monto") => {
      if (!vis) {
        closeKeypad();
      } else {
        openKeypad(buildEntryKeypadConfig(field));
      }
    },
    [closeKeypad, openKeypad, buildEntryKeypadConfig],
  );

  const setKeypadField = useCallback((_field) => {
    // Compatibilidad retroactiva
  }, []);
  const [selectedFreePlay, setSelectedFreePlay] = useState(null);
  const [quoteTotals, setQuoteTotals] = useState({
    linesCount: 0,
    amount: 0,
    freePlayApplied: 0,
    cashAmount: 0,
  });

  // Estado de tiquetes vendidos y vista previa de tiquete cargado
  const [soldTickets, setSoldTickets] = useState([]);
  const [loadingSoldTickets, setLoadingSoldTickets] = useState(false);
  const [selectedSoldTicket, setSelectedSoldTicket] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Estado de modales y fecha
  const [fecha, setFecha] = useState(
    () => mFechaSeleccionada.getFecha() || getServerNow(),
  );
  const fechaStr = useMemo(() => toDateString(fecha), [fecha]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [edicionModalVisible, setEdicionModalVisible] = useState(false);
  // Estado para colapsar sorteo/fecha/edición en Mobile únicamente cuando un campo de monto o número toma el focus
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);

  useEffect(() => {
    if (activeFieldId && !activeFieldId.startsWith("venta_entry_")) {
      entryCardRef.current?.blur?.();
    }
  }, [activeFieldId]);

  const handleEntryFocusChange = useCallback(
    (focused, fieldName) => {
      if (focused && !isWeb) {
        setIsHeaderCollapsed(true);
      }
      const targetField = fieldName || "monto";
      const targetFieldId = `venta_entry_${targetField}`;

      if (!isWeb || Platform.OS !== "web") {
        // En Móvil / Tablet (o App instalada):
        // Mostrar teclado automáticamente en focus y actualizar tipo de campo (monto vs número);
        // si ninguno tiene focus, ocultar solo si era de la tarjeta de venta.
        if (focused) {
          if (!isKeypadVisible || activeFieldId !== targetFieldId) {
            setKeypadVisible(true, targetField);
          }
        } else if (activeFieldId && activeFieldId.startsWith("venta_entry_")) {
          closeKeypad();
        }
      } else {
        // En Web Escritorio:
        // Si el teclado ya estaba abierto (ej. en modo alfanumérico o cambiando entre monto/número),
        // actualizar al campo actual automáticamente.
        if (focused) {
          if (isKeypadVisible && activeFieldId !== targetFieldId) {
            setKeypadVisible(true, targetField);
          }
        } else if (activeFieldId && activeFieldId.startsWith("venta_entry_")) {
          closeKeypad();
        }
      }
    },
    [isWeb, isKeypadVisible, activeFieldId, closeKeypad, setKeypadVisible],
  );

  useEffect(() => {
    if (fecha) {
      mFechaSeleccionada.setFecha(fecha);
    }
  }, [fecha]);

  useEffect(() => {
    if (!isFocused) return;
    const f = mFechaSeleccionada.getFecha();
    if (f) setFecha(f);
  }, [isFocused]);

  const [sorteoModalVisible, setSorteoModalVisible] = useState(false);
  const [categoriasModalVisible, setCategoriasModalVisible] = useState(false);
  const [vendidosModalVisible, setVendidosModalVisible] = useState(false);
  const [desgloseModalVisible, setDesgloseModalVisible] = useState(false);
  const [restringidosModalVisible, setRestringidosModalVisible] =
    useState(false);
  const [restringidoAvisoVisible, setRestringidoAvisoVisible] = useState(false);
  const [activeViolations, setActiveViolations] = useState([]);
  const cartMutationVersionRef = useRef(0);
  const restringidoAvisoVisibleRef = useRef(false);
  const pendingViolationAddedKeysRef = useRef([]);
  const pendingViolationContextRef = useRef(null);

  useEffect(() => {
    restringidoAvisoVisibleRef.current = restringidoAvisoVisible;
  }, [restringidoAvisoVisible]);
  const [freePlaysModalVisible, setFreePlaysModalVisible] = useState(false);
  const [precargarModalVisible, setPrecargarModalVisible] = useState(false);
  const [isPrecargando, setIsPrecargando] = useState(false);
  const [copyTargetModalVisible, setCopyTargetModalVisible] = useState(false);
  const [pendingCopyTicketInfo, setPendingCopyTicketInfo] = useState(null);

  // Showcase Tour (Gallo Tapado V2)
  const { isStepPending, markStepCompleted } = useTour();
  const [galloTourStep, setGalloTourStep] = useState(0); // 0 = inactivo, 1..4 = pasos del tour
  const galloTourStepRef = useRef(0);
  const jugadasRapidasBtnRef = useRef(null);
  const categoriaDropdownRef = useRef(null);
  const galloTapadoOptionRef = useRef(null);
  const galloCountSelectorRef = useRef(null);
  const [tourDropdownOpen, setTourDropdownOpen] = useState(false);
  const [tourSelectCategory, setTourSelectCategory] = useState(null);
  const tourTimerRef = useRef(null);

  const clearTourTimers = useCallback(() => {
    if (tourTimerRef.current) {
      clearTimeout(tourTimerRef.current);
      tourTimerRef.current = null;
    }
  }, []);

  const safeTourTimeout = useCallback(
    (fn, delay) => {
      clearTourTimers();
      tourTimerRef.current = setTimeout(() => {
        tourTimerRef.current = null;
        fn();
      }, delay);
    },
    [clearTourTimers],
  );

  useEffect(() => {
    return () => {
      clearTourTimers();
    };
  }, [clearTourTimers]);

  const updateGalloTourStep = useCallback((step) => {
    galloTourStepRef.current = step;
    setGalloTourStep(step);
  }, []);

  useEffect(() => {
    galloTourStepRef.current = galloTourStep;
  }, [galloTourStep]);

  // Transición Paso 1 -> Paso 2 (Abrir modal de Jugadas Rápidas con espera de animación en móvil: 350ms, web: 80ms)
  const handleGalloStep1To2 = useCallback(() => {
    if (
      !isStepPending("gallo_tapado_v2_tour") ||
      galloTourStepRef.current !== 1
    ) {
      return;
    }
    setCategoriasModalVisible(true);
    const delay = isWeb ? 80 : 350;
    safeTourTimeout(() => {
      updateGalloTourStep(2);
    }, delay);
  }, [isStepPending, isWeb, safeTourTimeout, updateGalloTourStep]);

  // Transición Paso 2 -> Paso 3 (Abrir dropdown de categorías con espera de animación: 280ms)
  const handleGalloStep2To3 = useCallback(() => {
    if (
      !isStepPending("gallo_tapado_v2_tour") ||
      galloTourStepRef.current !== 2
    ) {
      return;
    }
    updateGalloTourStep(0);
    setTourDropdownOpen(true);
    safeTourTimeout(() => {
      updateGalloTourStep(3);
    }, 280);
  }, [isStepPending, safeTourTimeout, updateGalloTourStep]);

  // Transición Paso 3 -> Paso 4 (Seleccionar Gallo, cerrar dropdown y mostrar selector de cantidad)
  const handleGalloStep3To4 = useCallback(() => {
    if (
      !isStepPending("gallo_tapado_v2_tour") ||
      galloTourStepRef.current !== 3
    ) {
      return;
    }
    updateGalloTourStep(0);
    setTourDropdownOpen(false);
    const galloCatId =
      selectedSorteo?.gameType === "LOTTO" ? "GALLOS_LOTTO" : "GALLOS";
    setTourSelectCategory(galloCatId);
    safeTourTimeout(() => {
      updateGalloTourStep(4);
    }, 380);
  }, [
    isStepPending,
    safeTourTimeout,
    selectedSorteo?.gameType,
    updateGalloTourStep,
  ]);

  // Cancelar o descartar tour
  const handleDismissGalloTour = useCallback(() => {
    clearTourTimers();
    updateGalloTourStep(0);
    setTourDropdownOpen(false);
    setTourSelectCategory(null);
    markStepCompleted("gallo_tapado_v2_tour");
  }, [clearTourTimers, markStepCompleted, updateGalloTourStep]);

  // Completar tour finalizando en el paso 4
  const handleFinishGalloTour = useCallback(() => {
    clearTourTimers();
    updateGalloTourStep(0);
    setTourDropdownOpen(false);
    setTourSelectCategory(null);
    markStepCompleted("gallo_tapado_v2_tour");
  }, [clearTourTimers, markStepCompleted, updateGalloTourStep]);

  // Auto-iniciar tour cuando se selecciona sorteo o se ingresa con sorteo seleccionado
  useEffect(() => {
    if (
      isFocused &&
      selectedSorteo?.id &&
      isStepPending("gallo_tapado_v2_tour") &&
      !sorteoModalVisible &&
      !categoriasModalVisible
    ) {
      const timer = setTimeout(() => {
        if (
          isFocusedRef.current &&
          galloTourStepRef.current === 0 &&
          isStepPending("gallo_tapado_v2_tour")
        ) {
          updateGalloTourStep(1);
        }
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [
    isFocused,
    selectedSorteo?.id,
    isStepPending,
    sorteoModalVisible,
    categoriasModalVisible,
    updateGalloTourStep,
  ]);

  // Grilla Lotto
  const [lottoGridVisible, setLottoGridVisible] = useState(false);
  const [lottoGridInitialBalls, setLottoGridInitialBalls] = useState([]);
  const [lottoGridRevancha, setLottoGridRevancha] = useState(true);

  // Confirmaciones de eliminación y alertas
  const [itemAEliminar, setItemAEliminar] = useState(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [confirmVaciarVisible, setConfirmVaciarVisible] = useState(false);
  const [incompatibleModalVisible, setIncompatibleModalVisible] =
    useState(false);
  const [incompatibleModalMessage, setIncompatibleModalMessage] = useState("");

  // Impresión y Compartir HTML / BLE
  const [dialogPrintVisible, setDialogPrintVisible] = useState(false);
  const [html, setHtml] = useState(null);

  // Showcase Tour: Nueva ubicación del botón Imprimir en barra inferior
  const printTotalBtnRef = useRef(null);
  const [printShowcaseVisible, setPrintShowcaseVisible] = useState(false);

  const handleFinishPrintShowcase = useCallback(() => {
    setPrintShowcaseVisible(false);
    markStepCompleted("venta_v2_print_button");
  }, [markStepCompleted]);

  useEffect(() => {
    const anyModalOpen =
      sorteoModalVisible ||
      edicionModalVisible ||
      categoriasModalVisible ||
      vendidosModalVisible ||
      desgloseModalVisible ||
      restringidosModalVisible ||
      restringidoAvisoVisible ||
      freePlaysModalVisible ||
      precargarModalVisible ||
      copyTargetModalVisible ||
      lottoGridVisible ||
      dialogPrintVisible;

    if (
      !isFocused ||
      anyModalOpen ||
      galloTourStep !== 0 ||
      isStepPending("gallo_tapado_v2_tour") ||
      !isStepPending("venta_v2_print_button")
    ) {
      setPrintShowcaseVisible(false);
      return;
    }

    const timer = setTimeout(() => {
      if (
        isFocusedRef.current &&
        galloTourStepRef.current === 0 &&
        !isStepPending("gallo_tapado_v2_tour") &&
        isStepPending("venta_v2_print_button")
      ) {
        setPrintShowcaseVisible(true);
      }
    }, 650);

    return () => clearTimeout(timer);
  }, [
    isFocused,
    sorteoModalVisible,
    edicionModalVisible,
    categoriasModalVisible,
    vendidosModalVisible,
    desgloseModalVisible,
    restringidosModalVisible,
    restringidoAvisoVisible,
    freePlaysModalVisible,
    precargarModalVisible,
    copyTargetModalVisible,
    lottoGridVisible,
    dialogPrintVisible,
    galloTourStep,
    isStepPending,
  ]);
  const [activePrintTicket, setActivePrintTicket] = useState(null);
  const isActivePrintTicketAnulado = useMemo(
    () => isVoidedTicket(activePrintTicket),
    [activePrintTicket],
  );
  // Mismos argumentos usados para generar la vista previa HTML; la impresión ESC/POS los reutiliza
  // para que el papel impreso coincida con el preview.
  const printRenderArgsRef = useRef({
    ticket: null,
    sorteo: null,
    model: null,
  });
  const paperSize =
    getPaperColumns(ticketProfile?.printerSize) >= 48 ? "80" : "58";
  const previewPaperWidth = paperSize === "80" ? 345 : 230;
  const [isReprintMode, setIsReprintMode] = useState(false);
  const [webviewHeight, setWebviewHeight] = useState(140);
  const [iframeHeight, setIframeHeight] = useState(140);
  const [loadedShare, setLoadedShare] = useState(false);
  const [generateImage, setGenerateImage] = useState(false);
  const isSharingRef = useRef(false);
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
  const ticketRef = useRef(null);
  const iframeRef = useRef(null);

  // Reloj en vivo para cuenta regresiva a closesAt
  const [countdownText, setCountdownText] = useState("");

  useEffect(() => {
    itemsQueueRef.current = items;
  }, [items]);

  const currentDrawsKey =
    selectedSorteo?.id && fechaStr ? `${selectedSorteo.id}_${fechaStr}` : "";
  const [dayDrawsState, setDayDrawsState] = useState({
    key: "",
    draws: [],
  });
  const isDayDrawsReady =
    !currentDrawsKey || dayDrawsState.key === currentDrawsKey;
  const dayDraws = useMemo(
    () => (isDayDrawsReady ? dayDrawsState.draws : []),
    [isDayDrawsReady, dayDrawsState.draws],
  );

  useEffect(() => {
    let active = true;
    if (!selectedSorteo?.id || !fechaStr) {
      setDayDrawsState({ key: "", draws: [] });
      return;
    }
    const requestKey = `${selectedSorteo.id}_${fechaStr}`;
    apiCallRef.current({
      path: "/draws",
      query: { drawDay: fechaStr, sorteoId: selectedSorteo.id },
      silent: true,
    })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data?.draws) ? res.data.draws : [];
        setDayDrawsState({ key: requestKey, draws: list });
      })
      .catch(() => {
        if (active) {
          setDayDrawsState({ key: requestKey, draws: [] });
        }
      });
    return () => {
      active = false;
    };
  }, [selectedSorteo?.id, fechaStr]);

  const allDrawsForDate = useMemo(() => {
    if (!selectedSorteo || !fecha) return [];
    const targetFechaStr = fechaStr;
    const map = new Map();
    (dayDraws || []).forEach((d) => {
      if (d && d.id) {
        map.set(d.id, {
          ...d,
          sorteoId: d.sorteoId || d.sorteo_id || selectedSorteo.id,
        });
      }
    });
    (selectedSorteo.upcomingDraws || []).forEach((d) => {
      if (d && d.id && resolveDrawDay(d) === targetFechaStr) {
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
  }, [selectedSorteo, fecha, fechaStr, dayDraws]);

  const allDrawsForDateRef = useRef([]);
  allDrawsForDateRef.current = allDrawsForDate;
  useEffect(() => {
    allDrawsForDateRef.current = allDrawsForDate;
  }, [allDrawsForDate]);

  const apiCallRef = useRef(apiCall);
  useEffect(() => {
    apiCallRef.current = apiCall;
  }, [apiCall]);

  const selectedDrawIdsKey = useMemo(
    () =>
      Array.isArray(selectedDrawIds)
        ? selectedDrawIds.map(String).sort().join(",")
        : "",
    [selectedDrawIds],
  );

  const drawsForDate = useMemo(() => {
    if (!selectedSorteo || !fecha) return [];
    const targetFechaStr = fechaStr;
    return (selectedSorteo.upcomingDraws || []).filter(
      (d) => resolveDrawDay(d) === targetFechaStr,
    );
  }, [selectedSorteo, fecha, fechaStr]);

  const openDraws = useMemo(() => {
    const list = allDrawsForDate.length > 0 ? allDrawsForDate : drawsForDate;
    return filterOpenDraws(list);
  }, [drawsForDate, allDrawsForDate, filterOpenDraws]);

  // Sincronizar selección de draw si la fecha cambia o el draw actual no pertenece a la fecha
  useEffect(() => {
    if (!isFocused) return;
    const list = allDrawsForDate.length > 0 ? allDrawsForDate : drawsForDate;
    if (list.length > 0) {
      const isCurrentInDate =
        selectedDrawIds.length > 0 &&
        selectedDrawIds.some((id) =>
          list.some((d) => String(d.id) === String(id)),
        );
      if (!isCurrentInDate && isDayDrawsReady) {
        const openOnDate = list.filter(isDrawOpen);
        if (openOnDate.length > 0) {
          setSelectedDrawIds([openOnDate[0].id]);
        } else {
          setSelectedDrawIds([list[0].id]);
        }
      }
    } else if (isDayDrawsReady && selectedDrawIds.length > 0) {
      setSelectedDrawIds([]);
    }
  }, [
    isFocused,
    isDayDrawsReady,
    fechaStr,
    allDrawsForDate,
    drawsForDate,
    isDrawOpen,
    selectedDrawIdsKey,
    selectedDrawIds.length,
    setSelectedDrawIds,
  ]);

  const isDrawSelectionSynced = useMemo(() => {
    if (!isDayDrawsReady) return false;
    const list = allDrawsForDate.length > 0 ? allDrawsForDate : drawsForDate;
    if (list.length === 0) return selectedDrawIds.length === 0;
    return (
      selectedDrawIds.length > 0 &&
      selectedDrawIds.some((id) =>
        list.some((d) => String(d.id) === String(id)),
      )
    );
  }, [isDayDrawsReady, allDrawsForDate, drawsForDate, selectedDrawIds]);

  // Sorteo/Edición actualmente seleccionada para la venta
  const activeSelectedDraw = useMemo(() => {
    const list = allDrawsForDate.length > 0 ? allDrawsForDate : drawsForDate;
    if (selectedDrawIds.length > 0) {
      const foundInList = list.find(
        (d) => String(d.id) === String(selectedDrawIds[0]),
      );
      if (foundInList) return foundInList;

      const foundInAll = allDrawsForDate.find(
        (d) => String(d.id) === String(selectedDrawIds[0]),
      );
      if (foundInAll) return foundInAll;

      const foundInUpcoming = (selectedSorteo?.upcomingDraws || []).find(
        (d) =>
          String(d.id) === String(selectedDrawIds[0]) &&
          resolveDrawDay(d) === fechaStr,
      );
      if (foundInUpcoming) return foundInUpcoming;
    }
    const openOnDate = filterOpenDraws(list);
    if (openOnDate.length > 0) return openOnDate[0];
    if (list.length > 0) return list[0];
    return null;
  }, [
    allDrawsForDate,
    drawsForDate,
    selectedDrawIdsKey,
    selectedSorteo,
    fechaStr,
    filterOpenDraws,
  ]);

  const formattedDrawDate = useMemo(() => {
    if (!activeSelectedDraw) return "";
    return formatDrawDayDisplay(activeSelectedDraw);
  }, [activeSelectedDraw]);

  // Edición más próxima a cerrar entre las seleccionadas para la cuenta regresiva
  const earliestClosingDraw = useMemo(() => {
    if (selectedDrawIds.length > 1) {
      const selected = openDraws.filter((d) =>
        selectedDrawIds.some((id) => String(id) === String(d.id)),
      );
      if (selected.length > 0) {
        return selected.reduce((earliest, d) => {
          if (!earliest?.closesAt) return d;
          if (!d.closesAt) return earliest;
          return new Date(d.closesAt).getTime() <
            new Date(earliest.closesAt).getTime()
            ? d
            : earliest;
        }, selected[0]);
      }
    }
    return activeSelectedDraw;
  }, [selectedDrawIdsKey, openDraws, activeSelectedDraw]);

  const showDatePickerRef = useRef(showDatePicker);
  useEffect(() => {
    showDatePickerRef.current = showDatePicker;
  }, [showDatePicker]);

  useEffect(() => {
    const updateTimer = () => {
      if (showDatePickerRef.current) return;
      const nextText = earliestClosingDraw?.closesAt
        ? formatCountdown(earliestClosingDraw.closesAt)
        : "";
      setCountdownText((prev) => (prev === nextText ? prev : nextText));
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [earliestClosingDraw?.closesAt, showDatePicker]);

  // Sincronizar barra de estado en Android
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === "android") {
        StatusBar.setBackgroundColor(theme.primary, false);
        StatusBar.setBarStyle("light-content", false);
      }
    }, [theme.primary]),
  );

  // Verificar nuevas versiones de APK al iniciar en Android
  useEffect(() => {
    if (
      Platform.OS === "android" &&
      backendUrl &&
      !hasCheckedVersionRef.current
    ) {
      hasCheckedVersionRef.current = true;
      checkVersion();
    }
  }, [backendUrl, checkVersion]);

  // Consultar /catalog al enfocar (refresca sorteos, ediciones abiertas y jackpot)
  useFocusEffect(
    useCallback(() => {
      refreshCatalog(sorteos.length === 0);
    }, [refreshCatalog, sorteos.length]),
  );

  // Cargar tiquetes vendidos de la edición seleccionada
  const loadingTicketsRef = useRef(false);
  const lastFetchedTicketsKeyRef = useRef("");
  const activeFetchTicketsKeyRef = useRef("");
  const fetchTicketsReqIdRef = useRef(0);
  const soldTicketsRef = useRef([]);
  const hydratedTicketsCacheRef = useRef(new Map());
  const activeFetchTicketsPromiseRef = useRef(null);

  useEffect(() => {
    soldTicketsRef.current = soldTickets;
  }, [soldTickets]);

  const fetchSoldTickets = useCallback(
    async (overrideDrawId = null, overrideDrawDay = null, force = false) => {
      if (!selectedSorteo?.id || !backendUrl || !token) {
        soldTicketsRef.current = [];
        setSoldTickets([]);
        setLoadingSoldTickets(false);
        return [];
      }

      const targetDrawDay = overrideDrawDay || fechaStr;
      let targetDrawId =
        overrideDrawId ||
        (selectedDrawIds.length > 0 && selectedDrawIds[0]) ||
        activeSelectedDraw?.id ||
        null;

      const currentAllDraws = allDrawsForDateRef.current || [];
      // Validar si targetDrawId pertenece realmente a la fecha seleccionada
      if (!overrideDrawId && currentAllDraws.length > 0 && targetDrawId) {
        const inDate = currentAllDraws.find(
          (d) => String(d.id) === String(targetDrawId),
        );
        if (!inDate) {
          const openOnDate = currentAllDraws.filter(isDrawOpen);
          targetDrawId = openOnDate[0]?.id || currentAllDraws[0]?.id || null;
        }
      }

      const fetchKey = `${selectedSorteo.id}_${targetDrawId || "none"}_${targetDrawDay || "none"}`;
      if (
        !force &&
        !loadingTicketsRef.current &&
        lastFetchedTicketsKeyRef.current === fetchKey
      ) {
        setLoadingSoldTickets(false);
        return soldTicketsRef.current;
      }

      if (
        !force &&
        loadingTicketsRef.current &&
        activeFetchTicketsKeyRef.current === fetchKey &&
        activeFetchTicketsPromiseRef.current
      ) {
        return activeFetchTicketsPromiseRef.current;
      }

      const reqId = ++fetchTicketsReqIdRef.current;
      loadingTicketsRef.current = true;
      lastFetchedTicketsKeyRef.current = "";
      activeFetchTicketsKeyRef.current = fetchKey;
      setLoadingSoldTickets(true);

      const runFetch = (async () => {
        try {
          const query = {
            limit: 500,
          };
          if (targetDrawDay) {
            query.drawDay = targetDrawDay;
          }
          if (targetDrawId) {
            query.drawId = targetDrawId;
          } else if (selectedSorteo?.id) {
            query.sorteoId = selectedSorteo.id;
          }

          const res = await apiCallRef.current({
            path: "/tickets",
            method: "GET",
            query,
            silent: true,
          });
          if (reqId !== fetchTicketsReqIdRef.current) {
            return soldTicketsRef.current;
          }
          const list = Array.isArray(res?.data?.items)
            ? res.data.items
            : Array.isArray(res?.data?.tickets)
              ? res.data.tickets
              : Array.isArray(res?.data)
                ? res.data
                : [];
          const sorted = [...list]
            .sort((a, b) => Number(b.id) - Number(a.id))
            .map((t) => {
              const cached = t?.id ? hydratedTicketsCacheRef.current.get(t.id) : null;
              const hasLines =
                Array.isArray(t?.lines) || Array.isArray(t?.plays);
              return !hasLines && cached ? { ...t, ...cached } : t;
            });
          lastFetchedTicketsKeyRef.current = fetchKey;
          soldTicketsRef.current = sorted;
          setSoldTickets(sorted);
          return sorted;
        } catch (err) {
          if (reqId !== fetchTicketsReqIdRef.current) {
            return soldTicketsRef.current;
          }
          if (
            err?.isAuthError ||
            (err?.status === 403 &&
              !err?.violations &&
              err?.code !== "LIMIT_EXCEEDED") ||
            err?.status === 401
          ) {
            showSnackbar("⚠️ El usuario no tiene permisos.", 3);
            if (logout) logout();
            soldTicketsRef.current = [];
            setSoldTickets([]);
            return [];
          }
          soldTicketsRef.current = [];
          setSoldTickets([]);
          return [];
        } finally {
          if (reqId === fetchTicketsReqIdRef.current) {
            loadingTicketsRef.current = false;
            activeFetchTicketsKeyRef.current = "";
            activeFetchTicketsPromiseRef.current = null;
            setLoadingSoldTickets(false);
          }
        }
      })();

      activeFetchTicketsPromiseRef.current = runFetch;
      return runFetch;
    },
    [
      selectedSorteo?.id,
      selectedDrawIdsKey,
      activeSelectedDraw?.id,
      fechaStr,
      backendUrl,
      token,
      isDrawOpen,
      logout,
      showSnackbar,
    ],
  );

  const handleHydrateTickets = useCallback((hydratedMap) => {
    if (!hydratedMap || Object.keys(hydratedMap).length === 0) return;
    Object.entries(hydratedMap).forEach(([id, data]) => {
      if (data) hydratedTicketsCacheRef.current.set(Number(id) || id, data);
    });
    setSoldTickets((prev) => {
      const next = prev.map((t) =>
        hydratedMap[t.id] ? { ...t, ...hydratedMap[t.id] } : t,
      );
      soldTicketsRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (isFocused && selectedSorteo?.id && isDayDrawsReady) {
      fetchSoldTickets();
    }
  }, [
    isFocused,
    selectedSorteo?.id,
    isDayDrawsReady,
    activeSelectedDraw?.id,
    selectedDrawIdsKey,
    fechaStr,
    fetchSoldTickets,
  ]);

  useEffect(() => {
    if (isFocused && selectedSorteo?.id) {
      refreshFreePlays();
    }
  }, [isFocused, selectedSorteo?.id, refreshFreePlays]);

  // Créditos JG disponibles para el sorteo seleccionado
  const availableFreePlaysCount = useMemo(() => {
    if (!Array.isArray(freePlays)) return 0;
    if (!selectedSorteo?.id) return freePlays.length;
    return freePlays.filter(
      (fp) => !fp.sorteoId || fp.sorteoId === selectedSorteo.id,
    ).length;
  }, [freePlays, selectedSorteo?.id]);

  // Recalcular totales locales de respaldo cuando cambia items, selectedDrawIds o selectedFreePlay
  const localTotals = useMemo(() => {
    const drawsMultiplier = Math.max(1, selectedDrawIds.length || 1);
    const singleDrawSum = items.reduce(
      (acc, it) => acc + computeRowBaseSubtotal(it),
      0,
    );
    const gross = singleDrawSum * drawsMultiplier;
    const fpCredit = Number(selectedFreePlay?.amount || 0);
    const applied = Math.min(gross, fpCredit);
    const cash = Math.max(0, gross - applied);
    return {
      linesCount: items.length * drawsMultiplier,
      amount: gross,
      freePlayApplied: applied,
      cashAmount: cash,
    };
  }, [items, selectedDrawIds, selectedFreePlay]);

  const effectiveTotals = useMemo(() => {
    if (items.length === 0) {
      return { linesCount: 0, amount: 0, freePlayApplied: 0, cashAmount: 0 };
    }
    if (quoteTotals.amount > 0 && pendingValidations === 0) {
      return quoteTotals;
    }
    return localTotals;
  }, [items.length, quoteTotals, pendingValidations, localTotals]);

  // Sincronizar contexto TicketV2
  useEffect(() => {
    setTicketV2((prev) => ({
      ...prev,
      sorteoId: selectedSorteo?.id || null,
      drawIds: selectedDrawIds,
      clientName,
      plays: items,
      freePlayId: selectedFreePlay?.id || null,
      freePlayObj: selectedFreePlay || null,
      quoteTotals: effectiveTotals,
    }));
  }, [
    selectedSorteo?.id,
    selectedDrawIds,
    clientName,
    items,
    selectedFreePlay,
    effectiveTotals,
    setTicketV2,
  ]);

  // Ejecutar cotización en la cola optimista validationPromiseRef
  const enqueueQuoteValidation = useCallback(
    (
      optimisticItems,
      addedKeys = [],
      overrideDrawIds = null,
      overrideSorteo = null,
      galloKeys = [],
      overrideDrawObjects = null,
    ) => {
      if (!isFocusedRef.current) return;
      const activeSorteo = overrideSorteo || selectedSorteo;
      if (!activeSorteo?.id) return;
      const extraDrawObjs = Array.isArray(overrideDrawObjects)
        ? overrideDrawObjects
        : [];
      let activeDrawIds =
        Array.isArray(overrideDrawIds) && overrideDrawIds.length > 0
          ? overrideDrawIds
          : selectedDrawIds.length > 0
            ? selectedDrawIds
            : activeSelectedDraw?.id
              ? [activeSelectedDraw.id]
              : [];

      // Validar que activeDrawIds pertenezcan a activeSorteo
      const validDrawIdsForSorteo = activeDrawIds.filter((id) => {
        const foundInOverride = extraDrawObjs.some(
          (d) => d && String(d.id) === String(id),
        );
        const foundInUpcoming = (activeSorteo?.upcomingDraws || []).some(
          (d) => d && String(d.id) === String(id),
        );
        const foundInDate = allDrawsForDate.some(
          (d) =>
            d &&
            String(d.id) === String(id) &&
            (!d.sorteoId ||
              d.sorteoId === activeSorteo.id ||
              d.sorteo_id === activeSorteo.id ||
              d.gameId === activeSorteo.id),
        );
        return foundInOverride || foundInUpcoming || foundInDate;
      });

      if (validDrawIdsForSorteo.length === 0) {
        setQuoteTotals({
          linesCount: 0,
          amount: 0,
          freePlayApplied: 0,
          cashAmount: 0,
        });
        if (itemsQueueRef.current.some((it) => it.isValidating)) {
          const settled = itemsQueueRef.current.map((it) => ({
            ...it,
            isValidating: false,
          }));
          itemsQueueRef.current = settled;
          setItems(settled);
        }
        return;
      }
      activeDrawIds = validDrawIdsForSorteo;

      // Validar que no enviemos cotizaciones a sorteos cerrados
      const isAnyClosed = activeDrawIds.some((id) => {
        const d =
          extraDrawObjs.find((x) => String(x.id) === String(id)) ||
          allDrawsForDate.find((x) => String(x.id) === String(id)) ||
          drawsForDate.find((x) => String(x.id) === String(id)) ||
          (activeSorteo?.upcomingDraws || []).find(
            (x) => String(x.id) === String(id),
          );
        return d ? !isDrawOpen(d) : false;
      });

      if (isAnyClosed) {
        setQuoteTotals({
          linesCount: 0,
          amount: 0,
          freePlayApplied: 0,
          cashAmount: 0,
        });
        if (itemsQueueRef.current.some((it) => it.isValidating)) {
          const settled = itemsQueueRef.current.map((it) => ({
            ...it,
            isValidating: false,
          }));
          itemsQueueRef.current = settled;
          setItems(settled);
        }
        return;
      }

      if (optimisticItems.length === 0 || activeDrawIds.length === 0) {
        setQuoteTotals({
          linesCount: 0,
          amount: 0,
          freePlayApplied: 0,
          cashAmount: 0,
        });
        if (itemsQueueRef.current.some((it) => it.isValidating)) {
          const settled = itemsQueueRef.current.map((it) => ({
            ...it,
            isValidating: false,
          }));
          itemsQueueRef.current = settled;
          setItems(settled);
        }
        return;
      }

      setPendingValidations((prev) => prev + 1);

      validationPromiseRef.current = validationPromiseRef.current.then(
        async () => {
          try {
            if (restringidoAvisoVisibleRef.current && addedKeys.length === 0) {
              return;
            }
            let currentSnapshot = [...itemsQueueRef.current];
            if (currentSnapshot.length === 0) return;

            const galloKeySet = new Set(galloKeys || []);
            let hydratedSoldTickets = soldTicketsRef.current || [];
            let limitRulesByDraw = [];
            const globalExcluded = new Set();
            const excludedByKey = {};

            const pendingGalloItems = currentSnapshot.filter(
              (it) => galloKeySet.has(it.key) && it.galloTapado && !it.selection,
            );

            if (pendingGalloItems.length > 0) {
              // Asegurar que los tiquetes vendidos estén cargados e hidratados para calcular menor venta
              const targetDrawId = activeDrawIds[0] || null;
              const expectedFetchKey = `${activeSorteo.id}_${targetDrawId || "none"}_${fechaStr || "none"}`;
              if (activeFetchTicketsPromiseRef.current) {
                await activeFetchTicketsPromiseRef.current;
              } else if (lastFetchedTicketsKeyRef.current !== expectedFetchKey) {
                await fetchSoldTickets(targetDrawId, fechaStr, true);
              }

              const [hydrated, limitsData] = await Promise.all([
                hydrateTicketsForGallo({
                  tickets: soldTicketsRef.current || [],
                  apiCall,
                  cacheMap: hydratedTicketsCacheRef.current,
                  onHydrateTickets: handleHydrateTickets,
                }),
                fetchLimitsForDraws({ drawIds: activeDrawIds, apiCall }),
              ]);

              hydratedSoldTickets = hydrated;
              limitRulesByDraw = limitsData;

              currentSnapshot = [...itemsQueueRef.current];
              const stillPending = currentSnapshot.filter(
                (it) =>
                  galloKeySet.has(it.key) && it.galloTapado && !it.selection,
              );
              if (stillPending.length === 0) {
                if (currentSnapshot.length === 0) return;
              } else {
                const { resolvedMap, failedKeys, reason } =
                  generateGalloTapadoSelections({
                    sorteo: activeSorteo,
                    galloItems: stillPending,
                    currentCartItems: currentSnapshot.filter(
                      (it) => !stillPending.some((p) => p.key === it.key),
                    ),
                    soldTickets: hydratedSoldTickets,
                    activeDrawIds,
                    limitRulesByDraw,
                    excludedByKey,
                    globalExcluded,
                  });

                const failedSet = new Set(failedKeys);
                const updated = itemsQueueRef.current
                  .filter((it) => !failedSet.has(it.key))
                  .map((it) =>
                    resolvedMap[it.key]
                      ? { ...it, selection: resolvedMap[it.key] }
                      : it,
                  );
                itemsQueueRef.current = updated;
                setItems([...updated]);

                if (failedKeys.length > 0) {
                  const okCount = Object.keys(resolvedMap).length;
                  if (okCount === 0) {
                    showSnackbar(
                      reason || "No hay números disponibles para Gallo Tapado.",
                      3,
                    );
                  } else {
                    showSnackbar(
                      `Solo se generaron ${okCount} de ${stillPending.length} Gallos Tapados disponibles.`,
                      2,
                    );
                  }
                }

                if (itemsQueueRef.current.length === 0) {
                  setQuoteTotals({
                    linesCount: 0,
                    amount: 0,
                    freePlayApplied: 0,
                    cashAmount: 0,
                  });
                  return;
                }
              }
            }

            const maxRetries = galloKeySet.size > 0 ? 2 : 0;

            const tryReassignViolatedGallo = (violations = [], attemptIdx = 0) => {
              if (galloKeySet.size === 0 || attemptIdx >= maxRetries) {
                return "NONE";
              }
              const snapshotNow = [...itemsQueueRef.current];
              const activeGallos = snapshotNow.filter(
                (it) => galloKeySet.has(it.key) && it.galloTapado,
              );
              if (activeGallos.length === 0) return "NONE";

              const gameTypeNow = activeSorteo?.gameType || "TIEMPOS_V2";
              const matchedGallos = new Map();

              violations.forEach((v) => {
                const rawVSel = v?.selection ?? v?.number ?? v?.numero ?? "";
                const vBt = String(v?.betType || "").toUpperCase();
                const normVSel = normalizeSelectionForGame(
                  rawVSel,
                  gameTypeNow,
                  vBt || activeGallos[0]?.betType,
                );

                activeGallos.forEach((g) => {
                  const gNorm = normalizeSelectionForGame(
                    g.selection,
                    gameTypeNow,
                    g.betType,
                  );
                  const gMegaNorm = g.megaSelection
                    ? normalizeSelectionForGame(
                        g.megaSelection,
                        gameTypeNow,
                        g.betType,
                      )
                    : gNorm;
                  if (
                    !normVSel ||
                    normVSel === gNorm ||
                    normVSel === gMegaNorm
                  ) {
                    matchedGallos.set(g.key, g);
                  }
                });
              });

              if (matchedGallos.size === 0) return "NONE";

              const toRegenerate = Array.from(matchedGallos.values());
              toRegenerate.forEach((g) => {
                const gNorm = normalizeSelectionForGame(
                  g.selection,
                  gameTypeNow,
                  g.betType,
                );
                if (gNorm) {
                  globalExcluded.add(gNorm);
                  if (!excludedByKey[g.key]) excludedByKey[g.key] = new Set();
                  excludedByKey[g.key].add(gNorm);
                }
              });

              const regenerateSet = new Set(toRegenerate.map((g) => g.key));
              const { resolvedMap, failedKeys } = generateGalloTapadoSelections({
                sorteo: activeSorteo,
                galloItems: toRegenerate.map((g) => ({ ...g, selection: null })),
                currentCartItems: snapshotNow.filter(
                  (it) => !regenerateSet.has(it.key),
                ),
                soldTickets: hydratedSoldTickets,
                activeDrawIds,
                limitRulesByDraw,
                excludedByKey,
                globalExcluded,
              });

              const failedSet = new Set(failedKeys);
              const nextList = itemsQueueRef.current
                .filter((it) => !failedSet.has(it.key))
                .map((it) =>
                  resolvedMap[it.key]
                    ? { ...it, selection: resolvedMap[it.key] }
                    : it,
                );
              itemsQueueRef.current = nextList;
              setItems([...nextList]);

              if (Object.keys(resolvedMap).length === 0) {
                showSnackbar(
                  "Todos los candidatos están restringidos. Intente más tarde.",
                  3,
                );
                if (nextList.length === 0) {
                  setQuoteTotals({
                    linesCount: 0,
                    amount: 0,
                    freePlayApplied: 0,
                    cashAmount: 0,
                  });
                }
                return "ABORTED";
              }

              return "RETRY";
            };

            const presentViolationsModal = (vList = []) => {
              const settled = itemsQueueRef.current.map((it) => ({
                ...it,
                isValidating: false,
              }));
              itemsQueueRef.current = settled;
              setItems([...settled]);

              if (addedKeys.length > 0) {
                pendingViolationAddedKeysRef.current = addedKeys;
              }
              pendingViolationContextRef.current = {
                drawIds: activeDrawIds,
                sorteo: activeSorteo,
              };
              restringidoAvisoVisibleRef.current = true;
              setActiveViolations(vList);
              setRestringidoAvisoVisible(true);
            };

            for (let attempt = 0; attempt <= maxRetries; attempt++) {
              const quoteSnapshot = [...itemsQueueRef.current];
              if (quoteSnapshot.length === 0) return;

              const requestCartVersion = cartMutationVersionRef.current;
              const { apiPlays } = buildApiPlaysFromCartItems(quoteSnapshot);

              try {
                const res = await apiCall({
                  path: "/tickets/quote",
                  method: "POST",
                  body: {
                    sorteoId: activeSorteo.id,
                    drawIds: activeDrawIds,
                    plays: apiPlays,
                    ...(selectedFreePlay?.id
                      ? { freePlayId: selectedFreePlay.id }
                      : {}),
                  },
                  silent: true,
                });

                if (
                  itemsQueueRef.current.length === 0 ||
                  cartMutationVersionRef.current !== requestCartVersion
                ) {
                  return;
                }

                const quote = res?.data?.quote || res?.data || {};

                // Verificar si limits.valid === false dentro de una respuesta 200
                if (quote?.limits?.valid === false) {
                  const vList = Array.isArray(quote.limits.violations)
                    ? quote.limits.violations
                    : [];
                  const retryAction = tryReassignViolatedGallo(vList, attempt);
                  if (retryAction === "RETRY") continue;
                  if (retryAction === "ABORTED") return;

                  presentViolationsModal(vList);
                  return;
                }

                pendingViolationAddedKeysRef.current = [];
                pendingViolationContextRef.current = null;

                const validatedItems = itemsQueueRef.current.map((it) => ({
                  ...it,
                  isValidating: false,
                }));

                itemsQueueRef.current = validatedItems;
                setItems([...validatedItems]);

                if (quote.totals && itemsQueueRef.current.length > 0) {
                  setQuoteTotals({
                    linesCount: Number(quote.totals.linesCount || 0),
                    amount: Number(quote.totals.amount || 0),
                    freePlayApplied: Number(quote.totals.freePlayApplied || 0),
                    cashAmount: Number(
                      quote.totals.cashAmount ?? quote.totals.amount ?? 0,
                    ),
                  });
                }
                return;
              } catch (err) {
                if (cartMutationVersionRef.current !== requestCartVersion) {
                  return;
                }
                if (
                  err?.code === "LIMIT_EXCEEDED" ||
                  err?.code === "RESTRICTED_NUMBER" ||
                  (err?.status === 403 &&
                    Array.isArray(err?.violations) &&
                    err.violations.length > 0) ||
                  (Array.isArray(err?.violations) && err.violations.length > 0)
                ) {
                  const vList = err.violations || [];
                  const retryAction = tryReassignViolatedGallo(vList, attempt);
                  if (retryAction === "RETRY") continue;
                  if (retryAction === "ABORTED") return;

                  presentViolationsModal(vList);
                  return;
                }
                throw err;
              }
            }
          } catch (err) {
            if (err?.status === 403 || err?.code === "FORBIDDEN") {
              // 403 en cotización/límites nunca se muestra como error al vendedor
              const settled = itemsQueueRef.current.map((it) => ({
                ...it,
                isValidating: false,
              }));
              itemsQueueRef.current = settled;
              setItems([...settled]);
            } else if (
              err?.code === "DRAW_CLOSED" ||
              err?.code === "DRAW_NOT_OPEN" ||
              err?.code === "DRAW_ALREADY_CLOSED" ||
              err?.status === 409 ||
              (typeof err?.message === "string" &&
                /cerrad|closed/i.test(err.message))
            ) {
              if (refreshCatalog) refreshCatalog(true);
              cartMutationVersionRef.current += 1;
              pendingViolationAddedKeysRef.current = [];
              pendingViolationContextRef.current = null;
              itemsQueueRef.current = [];
              setItems([]);
              updateClientName("");
              setSelectedFreePlay(null);
              setIdTicketRechazado(null);
              setKeypadVisible(false);
              setKeypadField(null);
              setQuoteTotals({
                linesCount: 0,
                amount: 0,
                freePlayApplied: 0,
                cashAmount: 0,
              });
              try {
                entryCardRef.current?.reset?.();
              } catch (_resetErr) {}
              showSnackbar(
                formatGamesApiError(err) ||
                  "La edición seleccionada ya cerró. Se limpió el tiquete.",
                3,
                3500,
              );
            } else if (
              err?.code === "INVALID_PLAY" ||
              err?.status === 400 ||
              err?.status === 422
            ) {
              if (isFocusedRef.current) {
                setIncompatibleModalMessage(
                  formatGamesApiError(err) ||
                    "Una o más jugadas no son soportadas en este sorteo.",
                );
                setIncompatibleModalVisible(true);
              }
              if (addedKeys.length > 0) {
                const keySet = new Set(addedKeys);
                const reverted = itemsQueueRef.current.filter(
                  (i) => !keySet.has(i.key),
                );
                itemsQueueRef.current = reverted;
                setItems([...reverted]);
              }
            } else {
              // Error de red transitorio: quitar spinner de las filas sin borrarlas
              const settled = itemsQueueRef.current.map((it) => ({
                ...it,
                isValidating: false,
              }));
              itemsQueueRef.current = settled;
              setItems([...settled]);
            }
          } finally {
            setPendingValidations((prev) => Math.max(0, prev - 1));
          }
        },
      );
    },
    [
      selectedSorteo,
      selectedDrawIds,
      activeSelectedDraw?.id,
      allDrawsForDate,
      drawsForDate,
      selectedFreePlay?.id,
      fechaStr,
      fetchSoldTickets,
      handleHydrateTickets,
      apiCall,
      refreshCatalog,
      isDrawOpen,
      setIdTicketRechazado,
      showSnackbar,
    ],
  );

  // Re-cotizar cuando cambian los sorteos seleccionados (Multi-Draw) o la Jugada Gratis
  useEffect(() => {
    if (isFocused && itemsQueueRef.current.length > 0 && !selectedSoldTicket) {
      enqueueQuoteValidation(itemsQueueRef.current, []);
    }
  }, [isFocused, selectedDrawIds, selectedFreePlay?.id]);

  // Plan de resolución de violaciones para el modal no descartable
  const violationResolutionPlan = useMemo(() => {
    if (!restringidoAvisoVisible) {
      return {
        canAcceptAvailable: false,
        hasZeroAvailableInMixed: false,
        availableActionLabel: "",
      };
    }
    const targetSorteo =
      pendingViolationContextRef.current?.sorteo || selectedSorteo;
    return computeViolationResolutionPlan({
      violations: activeViolations,
      cartItems: items,
      sorteo: targetSorteo,
      fallbackAddedKeys: pendingViolationAddedKeysRef.current,
    });
  }, [restringidoAvisoVisible, activeViolations, items, selectedSorteo]);

  const applyViolationDecision = useCallback(
    (mode) => {
      const targetCtx = pendingViolationContextRef.current;
      const targetSorteo = targetCtx?.sorteo || selectedSorteo;
      const targetDrawIds = targetCtx?.drawIds || null;

      const plan = computeViolationResolutionPlan({
        violations: activeViolations,
        cartItems: itemsQueueRef.current,
        sorteo: targetSorteo,
        fallbackAddedKeys: pendingViolationAddedKeysRef.current,
      });

      const { nextItems } =
        mode === "available"
          ? plan.applyAcceptAvailable()
          : plan.applyRemove();

      cartMutationVersionRef.current += 1;
      pendingViolationAddedKeysRef.current = [];
      pendingViolationContextRef.current = null;
      restringidoAvisoVisibleRef.current = false;
      setRestringidoAvisoVisible(false);
      setActiveViolations([]);

      itemsQueueRef.current = nextItems;
      setItems([...nextItems]);

      if (nextItems.length > 0) {
        enqueueQuoteValidation(nextItems, [], targetDrawIds, targetSorteo);
      } else {
        setQuoteTotals({
          linesCount: 0,
          amount: 0,
          freePlayApplied: 0,
          cashAmount: 0,
        });
      }
    },
    [activeViolations, selectedSorteo, enqueueQuoteValidation],
  );

  const handleAcceptRemoveViolations = useCallback(
    () => applyViolationDecision("remove"),
    [applyViolationDecision],
  );

  const handleAcceptAvailableViolations = useCallback(
    () => applyViolationDecision("available"),
    [applyViolationDecision],
  );

  // Agregar una jugada individual o acumular si coincide selección + modalidad
  const handleAddPlay = useCallback(
    (
      playPayload,
      overrideDrawIds = null,
      overrideSorteo = null,
      overrideDrawObjects = null,
    ) => {
      const activeSorteo = overrideSorteo || selectedSorteo;
      if (!activeSorteo) {
        showSnackbar("Seleccione un sorteo primero.", 2);
        return;
      }
      if (selectedSoldTicket) {
        setSelectedSoldTicket(null);
      }

      const hasOverrideDraws =
        Array.isArray(overrideDrawIds) && overrideDrawIds.length > 0;
      const activeTargetDrawIds = hasOverrideDraws
        ? overrideDrawIds
        : selectedDrawIds;
      const extraDrawObjs = Array.isArray(overrideDrawObjects)
        ? overrideDrawObjects
        : [];

      const isTargetClosed =
        !activeTargetDrawIds ||
        activeTargetDrawIds.length === 0 ||
        (!hasOverrideDraws && countdownText === "Cerrado") ||
        activeTargetDrawIds.some((id) => {
          const d =
            extraDrawObjs.find((x) => String(x.id) === String(id)) ||
            allDrawsForDate.find((x) => String(x.id) === String(id)) ||
            drawsForDate.find((x) => String(x.id) === String(id)) ||
            (activeSorteo?.upcomingDraws || []).find(
              (x) => String(x.id) === String(id),
            );
          return d ? !isDrawOpen(d) : true;
        }) ||
        (!hasOverrideDraws &&
          (activeSelectedDraw ? !isDrawOpen(activeSelectedDraw) : true));

      if (isTargetClosed) {
        showSnackbar(
          "El sorteo o edición seleccionado se encuentra cerrado. Seleccione una edición abierta para vender.",
          3,
          3500,
        );
        return;
      }

      const incomingList = Array.isArray(playPayload)
        ? playPayload
        : [playPayload];
      let nextQueue = [...itemsQueueRef.current];
      const affectedKeys = [];
      const galloKeys = [];

      incomingList.forEach((p) => {
        const isGallo = Boolean(p.galloTapado);
        const bt = p.betType || "EXACTO";
        const sel = isGallo ? null : String(p.selection || "");
        const isLotto = activeSorteo?.gameType === "LOTTO";

        // Acumular si ya existe el mismo número y misma modalidad (y no es Gallo Tapado ni Lotto)
        const existingIdx =
          !isGallo && !p.expand && !isLotto
            ? nextQueue.findIndex(
                (it) =>
                  !it.galloTapado &&
                  it.betType === bt &&
                  String(it.selection) === sel &&
                  String(it.megaSelection || "") ===
                    String(p.megaSelection || ""),
              )
            : -1;

        if (existingIdx !== -1) {
          const existing = nextQueue[existingIdx];
          const updated = {
            ...existing,
            amount: Number(existing.amount || 0) + Number(p.amount || 0),
            reventadosAmount:
              Number(existing.reventadosAmount || 0) +
              Number(p.reventadosAmount || 0),
            megaAmount:
              Number(existing.megaAmount || 0) + Number(p.megaAmount || 0),
            multiplier: Boolean(existing.multiplier || p.multiplier),
            multiplierAmount:
              Number(existing.multiplierAmount || 0) +
              Number(p.multiplierAmount || 0),
            revancha: Boolean(existing.revancha || p.revancha),
            revanchaAmount:
              Number(existing.revanchaAmount || 0) +
              Number(p.revanchaAmount || 0),
            isValidating: true,
          };
          nextQueue.splice(existingIdx, 1);
          nextQueue.unshift(updated);
          affectedKeys.push(updated.key);
        } else {
          const newKey = generateKey();
          const newItem = {
            key: newKey,
            gameType: activeSorteo?.gameType || "TIEMPOS_V2",
            betType: bt,
            selection: sel,
            generatedSelection: null,
            amount: Number(p.amount || 0),
            reventadosAmount: Number(p.reventadosAmount || 0),
            megaAmount: Number(p.megaAmount || 0),
            megaSelection: p.megaSelection || null,
            multiplier: Boolean(p.multiplier),
            multiplierAmount: Number(p.multiplierAmount || 0),
            revancha: Boolean(p.revancha),
            revanchaAmount: Number(p.revanchaAmount || 0),
            expand: Boolean(p.expand),
            combinationsCount: Number(p.combinationsCount || 1),
            galloTapado: isGallo,
            isValidating: true,
          };
          nextQueue = [newItem, ...nextQueue];
          affectedKeys.push(newKey);
          if (isGallo && !sel) {
            galloKeys.push(newKey);
          }
        }
      });

      cartMutationVersionRef.current += 1;
      itemsQueueRef.current = nextQueue;
      setItems([...nextQueue]);
      enqueueQuoteValidation(
        nextQueue,
        affectedKeys,
        activeTargetDrawIds,
        activeSorteo,
        galloKeys,
        extraDrawObjs,
      );
    },
    [
      selectedSorteo,
      selectedSoldTicket,
      selectedDrawIds,
      allDrawsForDate,
      drawsForDate,
      activeSelectedDraw,
      countdownText,
      isDrawOpen,
      enqueueQuoteValidation,
      showSnackbar,
    ],
  );

  // Eliminar una jugada del carrito
  const handleRemoveItem = useCallback(
    (itemToDelete) => {
      if (!itemToDelete) return;
      const nextQueue = itemsQueueRef.current.filter(
        (it) => it.key !== itemToDelete.key,
      );
      cartMutationVersionRef.current += 1;
      itemsQueueRef.current = nextQueue;
      setItems([...nextQueue]);
      setItemAEliminar(null);
      setConfirmVisible(false);

      if (nextQueue.length > 0) {
        enqueueQuoteValidation(nextQueue, []);
      } else {
        setQuoteTotals({
          linesCount: 0,
          amount: 0,
          freePlayApplied: 0,
          cashAmount: 0,
        });
      }
    },
    [enqueueQuoteValidation],
  );

  // Limpiar todo el formulario y carrito
  const handleClearAll = useCallback(() => {
    cartMutationVersionRef.current += 1;
    pendingViolationAddedKeysRef.current = [];
    pendingViolationContextRef.current = null;
    restringidoAvisoVisibleRef.current = false;
    itemsQueueRef.current = [];
    setItems([]);
    updateClientName("");
    setSelectedFreePlay(null);
    setSelectedSoldTicket(null);
    setIdTicketRechazado(null);
    setIncompatibleModalVisible(false);
    setIncompatibleModalMessage("");
    setRestringidoAvisoVisible(false);
    setActiveViolations([]);
    setQuoteTotals({
      linesCount: 0,
      amount: 0,
      freePlayApplied: 0,
      cashAmount: 0,
    });
    setIsHeaderCollapsed(false);
    try {
      entryCardRef.current?.reset?.();
    } catch (_resetErr) {
      console.warn("Error al resetear entry card:", _resetErr);
    }
    resetTicketV2(selectedSorteo?.id || null, selectedDrawIds);
  }, [
    resetTicketV2,
    selectedSorteo?.id,
    selectedDrawIds,
    setIdTicketRechazado,
  ]);

  // Limpiar tiquete cuando se selecciona o cierra un sorteo/edición con jugadas pendientes
  const clearTicketForClosedDraw = useCallback(
    (message) => {
      cartMutationVersionRef.current += 1;
      pendingViolationAddedKeysRef.current = [];
      pendingViolationContextRef.current = null;
      restringidoAvisoVisibleRef.current = false;
      itemsQueueRef.current = [];
      setItems([]);
      updateClientName("");
      setSelectedFreePlay(null);
      setIdTicketRechazado(null);
      setIncompatibleModalVisible(false);
      setIncompatibleModalMessage("");
      setRestringidoAvisoVisible(false);
      setActiveViolations([]);
      setQuoteTotals({
        linesCount: 0,
        amount: 0,
        freePlayApplied: 0,
        cashAmount: 0,
      });
      setKeypadVisible(false);
      setKeypadField(null);
      try {
        entryCardRef.current?.reset?.();
      } catch (_resetErr) {
        console.warn("Error al resetear entry card:", _resetErr);
      }
      resetTicketV2(selectedSorteo?.id || null, selectedDrawIds);
      if (message) {
        showSnackbar(message, 3, 3500);
      }
    },
    [
      resetTicketV2,
      selectedSorteo?.id,
      selectedDrawIds,
      setIdTicketRechazado,
      showSnackbar,
    ],
  );

  const handleClearAllRef = useRef(handleClearAll);
  useEffect(() => {
    handleClearAllRef.current = handleClearAll;
  });

  // Limpiar carrito y nombre del cliente SOLO cuando el vendedor abandona la pantalla de venta
  useFocusEffect(
    useCallback(() => {
      return () => {
        handleClearAllRef.current?.();
      };
    }, []),
  );

  useEffect(() => {
    const unsubscribe = navigation?.addListener?.("blur", () => {
      handleClearAllRef.current?.();
    });
    return unsubscribe;
  }, [navigation]);

  // Cambiar de sorteo desde el modal selector con validación de jugadas en carrito
  const handleSelectSorteoFromModal = useCallback(
    (newSorteo, initialDrawIds = null, initialDraws = null) => {
      if (!newSorteo) return;
      const isDifferentGame = newSorteo.id !== selectedSorteo?.id;
      selectSorteo(newSorteo);

      let targetDrawIds =
        Array.isArray(initialDrawIds) && initialDrawIds.length > 0
          ? initialDrawIds
          : null;

      if (!targetDrawIds || targetDrawIds.length === 0) {
        const currentFechaStr = fecha ? toDateString(fecha) : "";
        const onDate = (newSorteo.upcomingDraws || []).filter(
          (d) => resolveDrawDay(d) === currentFechaStr,
        );
        const openOnDate = onDate.filter(isDrawOpen);
        if (openOnDate.length > 0) {
          targetDrawIds = [openOnDate[0].id];
        } else if (onDate.length > 0) {
          targetDrawIds = [onDate[0].id];
        } else {
          targetDrawIds = [];
        }
      }

      if (targetDrawIds && targetDrawIds.length > 0) {
        setSelectedDrawIds(targetDrawIds);
      } else {
        setSelectedDrawIds([]);
      }

      const targetDraws =
        Array.isArray(initialDraws) && initialDraws.length > 0
          ? initialDraws
          : (targetDrawIds || [])
              .map((id) =>
                (newSorteo.upcomingDraws || []).find(
                  (d) => String(d.id) === String(id),
                ),
              )
              .filter(Boolean);

      const isTargetClosed =
        targetDraws.length > 0
          ? targetDraws.some((d) => !isDrawOpen(d))
          : !(targetDrawIds && targetDrawIds.length > 0);

      const currentItems = itemsQueueRef.current || [];
      if (isTargetClosed) {
        if (isDifferentGame) {
          setSelectedFreePlay(null);
          setSelectedSoldTicket(null);
          setIdTicketRechazado(null);
        }
        if (currentItems.length > 0) {
          clearTicketForClosedDraw(
            "El sorteo seleccionado se encuentra cerrado. Se limpió el tiquete.",
          );
        } else {
          setQuoteTotals({
            linesCount: 0,
            amount: 0,
            freePlayApplied: 0,
            cashAmount: 0,
          });
        }
        return;
      }

      if (isDifferentGame) {
        setSelectedFreePlay(null);
        setSelectedSoldTicket(null);
        setIdTicketRechazado(null);

        if (currentItems.length > 0) {
          cartMutationVersionRef.current += 1;
          pendingViolationAddedKeysRef.current = [];
          pendingViolationContextRef.current = null;
          // Evaluar si las jugadas existentes son soportadas por el nuevo sorteo
          const supportedItems = currentItems.filter((item) =>
            isPlaySupportedBySorteo(item, newSorteo),
          );
          const removedCount = currentItems.length - supportedItems.length;

          if (supportedItems.length === 0) {
            itemsQueueRef.current = [];
            setItems([]);
            setQuoteTotals({
              linesCount: 0,
              amount: 0,
              freePlayApplied: 0,
              cashAmount: 0,
            });
            setIncompatibleModalMessage(
              `Las jugadas en el carrito no son soportadas por ${newSorteo.name}. Se eliminaron del carrito.`,
            );
            setIncompatibleModalVisible(true);
          } else if (removedCount > 0) {
            itemsQueueRef.current = supportedItems;
            setItems(supportedItems);
            if (targetDrawIds && targetDrawIds.length > 0) {
              enqueueQuoteValidation(
                supportedItems,
                [],
                targetDrawIds,
                newSorteo,
              );
            }
            setIncompatibleModalMessage(
              `Se eliminaron ${removedCount} jugada(s) no soportada(s) por ${newSorteo.name}. Las jugadas compatibles se mantuvieron en el carrito.`,
            );
            setIncompatibleModalVisible(true);
          } else {
            // Todas las jugadas son compatibles: se conservan y se recotiza para el nuevo sorteo
            itemsQueueRef.current = supportedItems;
            setItems(supportedItems);
            if (targetDrawIds && targetDrawIds.length > 0) {
              enqueueQuoteValidation(
                supportedItems,
                [],
                targetDrawIds,
                newSorteo,
              );
            }
          }
        } else {
          setQuoteTotals({
            linesCount: 0,
            amount: 0,
            freePlayApplied: 0,
            cashAmount: 0,
          });
        }
      }
    },
    [
      selectedSorteo?.id,
      selectSorteo,
      setIdTicketRechazado,
      fecha,
      filterOpenDraws,
      isDrawOpen,
      setSelectedDrawIds,
      clearTicketForClosedDraw,
      enqueueQuoteValidation,
    ],
  );

  // Si la fecha cambia y el sorteo actual no tiene ninguna edición en esa fecha,
  // esperar a que carguen las ediciones del día y cambiar al primer sorteo disponible si no hay ninguna
  const prevFechaAutoSorteoRef = useRef(fechaStr);
  const pendingAutoSorteoFechaRef = useRef(null);
  useEffect(() => {
    if (prevFechaAutoSorteoRef.current !== fechaStr) {
      prevFechaAutoSorteoRef.current = fechaStr;
      pendingAutoSorteoFechaRef.current = fechaStr;
    }

    if (
      !isFocused ||
      !isDayDrawsReady ||
      pendingAutoSorteoFechaRef.current !== fechaStr
    ) {
      return;
    }

    pendingAutoSorteoFechaRef.current = null;
    if (
      allDrawsForDate.length === 0 &&
      drawsForDate.length === 0 &&
      fecha &&
      Array.isArray(sorteos) &&
      sorteos.length > 0
    ) {
      const sorteoValido = sorteos.find(
        (s) =>
          Array.isArray(s?.upcomingDraws) &&
          s.upcomingDraws.some((d) => resolveDrawDay(d) === fechaStr),
      );
      if (sorteoValido && sorteoValido.id !== selectedSorteo?.id) {
        handleSelectSorteoFromModal(sorteoValido);
      }
    }
  }, [
    isFocused,
    isDayDrawsReady,
    fechaStr,
    allDrawsForDate.length,
    drawsForDate.length,
    fecha,
    sorteos,
    selectedSorteo?.id,
    handleSelectSorteoFromModal,
  ]);

  // Abrir vista previa / reimpresión de un tiquete
  const openTicketPreview = useCallback(
    async (ticketObj, esReimpresion = false) => {
      if (!ticketObj) return;

      let fullTicket = ticketObj;
      const hasLines =
        (Array.isArray(ticketObj.lines) && ticketObj.lines.length > 0) ||
        (Array.isArray(ticketObj.plays) && ticketObj.plays.length > 0);
      const hasReceipt =
        ticketObj.receipt &&
        Array.isArray(ticketObj.receipt.lines) &&
        ticketObj.receipt.lines.length > 0;

      // Si el tiquete viene de una lista resumen sin lines[], hidratar desde /tickets/:id
      if ((!hasLines || !hasReceipt) && ticketObj.id) {
        try {
          const res = await apiCall({
            path: `/tickets/${ticketObj.id}`,
            method: "GET",
            silent: true,
          });
          const fetched = res?.data?.ticket || res?.data;
          if (fetched) {
            fullTicket = {
              ...ticketObj,
              ...fetched,
              status: fetched.status ?? ticketObj.status,
              queueStatus: fetched.queueStatus ?? ticketObj.queueStatus,
            };
          }
        } catch (_err) {
          // Si falla /tickets/:id, continuar con ticketObj
        }

        if (!fullTicket.receipt && ticketObj.id) {
          try {
            const receiptRes = await apiCall({
              path: `/tickets/${ticketObj.id}/receipt`,
              method: "GET",
              silent: true,
            });
            const r = receiptRes?.data?.receipt || receiptRes?.data;
            if (r && Array.isArray(r.lines)) {
              fullTicket.receipt = r;
            }
          } catch (_e) {}
        }
      }

      setActivePrintTicket(fullTicket);
      setIsReprintMode(esReimpresion);
      setWebviewHeight(140);
      setIframeHeight(140);

      const ticketFirstDrawId =
        fullTicket.drawId ||
        fullTicket.drawIds?.[0] ||
        fullTicket.coveredDrawIds?.[0] ||
        fullTicket.coveredDraws?.[0]?.id ||
        fullTicket.draws?.[0]?.id ||
        null;
      const matchedTicketDraw =
        fullTicket.draw ||
        fullTicket.coveredDraws?.[0] ||
        fullTicket.draws?.[0] ||
        (ticketFirstDrawId
          ? allDrawsForDate.find(
              (d) => String(d.id) === String(ticketFirstDrawId),
            ) ||
            (selectedSorteo?.upcomingDraws || []).find(
              (d) => String(d.id) === String(ticketFirstDrawId),
            )
          : null) ||
        activeSelectedDraw ||
        null;

      const ticketToRender = {
        ...fullTicket,
        draw: matchedTicketDraw,
        edition:
          fullTicket.edition ||
          fullTicket.drawLabel ||
          matchedTicketDraw?.label ||
          (matchedTicketDraw?.closesAt
            ? formatClosesAtHour(matchedTicketDraw.closesAt)
            : null),
      };
      try {
        const model = buildTicketViewModelV2(
          ticketToRender,
          selectedSorteo || fullTicket.sorteo,
          userData,
          ticketProfile,
          esReimpresion,
        );
        printRenderArgsRef.current = {
          ticket: ticketToRender,
          sorteo: selectedSorteo || fullTicket.sorteo,
          model,
        };
        const generated = renderEscPosPreviewHTML(model, {
          printerSize: paperSize,
        });
        setHtml(generated);
        setLoadedShare(false);
        setGenerateImage(false);
        isSharingRef.current = false;
        setDialogPrintVisible(true);
        Keyboard.dismiss();
        return true;
      } catch (err) {
        console.error("Error al generar vista previa de tiquete:", err);
        showSnackbar("Error al preparar vista previa del tiquete.", 3);
        return false;
      }
    },
    [
      apiCall,
      selectedSorteo,
      activeSelectedDraw,
      userData,
      ticketProfile,
      paperSize,
      showSnackbar,
    ],
  );

  // Copiar/Precargar jugadas de un tiquete vendido al carrito actual
  const handleCopyTicketPlays = useCallback(
    async (ticketObj) => {
      if (!ticketObj) return;

      let fullTicket = ticketObj;
      if (
        !Array.isArray(ticketObj.lines) &&
        !Array.isArray(ticketObj.plays) &&
        ticketObj.id
      ) {
        try {
          const res = await apiCall({
            path: `/tickets/${ticketObj.id}`,
            method: "GET",
            silent: true,
          });
          const fetched = res?.data?.ticket || res?.data;
          if (fetched) fullTicket = { ...ticketObj, ...fetched };
        } catch (_err) {}
      }

      const rawLines = Array.isArray(fullTicket.lines)
        ? fullTicket.lines
        : Array.isArray(fullTicket.plays)
          ? fullTicket.plays
          : [];

      if (rawLines.length === 0) {
        showSnackbar("Este tiquete no contiene jugadas para copiar.", 2);
        return;
      }

      // Filtrar solo el primer drawId cubierto para no duplicar si fue multi-sorteo
      const firstDrawId =
        ticketObj.drawIds?.[0] ||
        ticketObj.coveredDrawIds?.[0] ||
        rawLines[0]?.drawId ||
        null;
      const singleDrawLines = firstDrawId
        ? rawLines.filter((l) => !l.drawId || l.drawId === firstDrawId)
        : rawLines;

      // Convertir líneas (extras en línea, contrato r2) para agregar al carrito
      const isLottoTicket =
        (ticketObj.gameType || selectedSorteo?.gameType) === "LOTTO";
      const isMonazosTicket =
        (ticketObj.gameType || selectedSorteo?.gameType) === "MONAZOS";

      const playsToCopy = singleDrawLines.map((l) => {
        const ex = l.extras || {};
        const betType =
          l.betType ||
          (isMonazosTicket ? "ORDEN" : isLottoTicket ? "REGULAR" : "EXACTO");
        const isSingleDigitBet =
          betType === "PRIMERO" || betType === "TERMINACION";

        let formattedSel = l.selection;
        if (Array.isArray(l.selection)) {
          if (isMonazosTicket) {
            formattedSel = l.selection.map((n) => String(n)).join("-");
          } else if (isLottoTicket) {
            formattedSel = l.selection
              .map((n) => String(n).padStart(2, "0"))
              .join("-");
          } else if (isSingleDigitBet) {
            formattedSel = String(l.selection[0] ?? "");
          } else {
            formattedSel = String(l.selection[0] ?? "").padStart(2, "0");
          }
        } else if (
          typeof l.selection === "string" ||
          typeof l.selection === "number"
        ) {
          const raw = String(l.selection).trim();
          if (isMonazosTicket && /^\d{3}$/.test(raw)) {
            formattedSel = raw.split("").join("-");
          } else if (!isLottoTicket && !isMonazosTicket) {
            if (isSingleDigitBet) {
              formattedSel = raw;
            } else if (/^\d{1,2}$/.test(raw)) {
              formattedSel = raw.padStart(2, "0");
            } else {
              formattedSel = raw;
            }
          } else {
            formattedSel = raw;
          }
        }

        const base = {
          betType,
          selection: formattedSel,
          amount: Number(l.amount || 0),
          galloTapado: false,
        };
        if (isLottoTicket) {
          base.revancha = Boolean(ex.revancha);
          base.revanchaAmount = Number(ex.revanchaAmount || 0);
          return base;
        }
        if (Number(ex.reventadosAmount) > 0) {
          base.reventadosAmount = Number(ex.reventadosAmount);
        }
        if (Number(ex.megaAmount) > 0) {
          base.megaAmount = Number(ex.megaAmount);
          base.megaSelection = ex.megaNumber || null;
        }
        if (ex.multiplier) {
          base.multiplier = true;
          base.multiplierAmount = Number(ex.multiplierAmount || 0);
        }
        return base;
      });

      const sourceSorteo =
        sorteos.find((s) => s.id === fullTicket.sorteoId) ||
        (fullTicket.gameType
          ? sorteos.find((s) => s.gameType === fullTicket.gameType)
          : null) ||
        selectedSorteo;

      setPendingCopyTicketInfo({
        id: fullTicket.id,
        code:
          fullTicket.code ||
          fullTicket?.receipt?.barcode ||
          (fullTicket.id ? `#${fullTicket.id}` : ""),
        clientName: fullTicket.clientName || "",
        sourceSorteoId:
          fullTicket.sorteoId || sourceSorteo?.id || selectedSorteo?.id,
        gameType:
          fullTicket.gameType ||
          sourceSorteo?.gameType ||
          selectedSorteo?.gameType ||
          "TIEMPOS_V2",
        playsCount: playsToCopy.length,
        playsToCopy,
        isPrecargar: false,
      });
      setVendidosModalVisible(false);
      setCopyTargetModalVisible(true);
      return true;
    },
    [apiCall, sorteos, selectedSorteo, showSnackbar],
  );

  // Confirmar destino (Sorteo, Fecha, Edición única) al copiar o precargar un tiquete
  const handleConfirmCopyTicket = useCallback(
    ({
      targetSorteo,
      targetDate,
      targetDrawIds,
      targetDraws,
      allTargetDayDraws,
      ticketInfo,
    }) => {
      if (
        !targetSorteo ||
        !Array.isArray(targetDrawIds) ||
        targetDrawIds.length === 0 ||
        !ticketInfo
      ) {
        return;
      }

      const safeDate = targetDate || fecha || getServerNow();

      // Adaptar extras de jugadas si el sorteo destino no soporta algún extra (ej. Reventados/Mega/Multi-X)
      const betTypes = Array.isArray(targetSorteo.betTypes)
        ? targetSorteo.betTypes
        : [];
      const adaptedPlays = (ticketInfo.playsToCopy || [])
        .map((play) => {
          const copy = { ...play };
          const matchedBt = betTypes.find(
            (bt) => bt.code === copy.betType || bt.id === copy.betType,
          );
          const supportedExtras = (matchedBt?.extras || []).map((e) => e.code);
          const hasReventadosSupport =
            supportedExtras.includes("REVENTADOS") ||
            targetSorteo.useReventado === true ||
            Boolean(targetSorteo.extraConfig?.reventados);
          if (!hasReventadosSupport && Number(copy.reventadosAmount) > 0) {
            copy.reventadosAmount = 0;
          }
          if (!supportedExtras.includes("MEGA") && Number(copy.megaAmount) > 0) {
            copy.megaAmount = 0;
            copy.megaSelection = null;
          }
          if (!supportedExtras.includes("MULTIPLIER") && copy.multiplier) {
            copy.multiplier = false;
            copy.multiplierAmount = 0;
          }
          if (
            !supportedExtras.includes("REVANCHA") &&
            (copy.revancha || Number(copy.revanchaAmount) > 0)
          ) {
            copy.revancha = false;
            copy.revanchaAmount = 0;
          }
          return copy;
        })
        .filter((play) => isPlaySupportedBySorteo(play, targetSorteo));

      if (adaptedPlays.length === 0) {
        showSnackbar(
          `Las jugadas de este tiquete no son compatibles con ${targetSorteo.name}.`,
          3,
        );
        return;
      }

      const safeDateStr = toDateString(safeDate);
      const currentFechaStr = toDateString(fecha);
      const isSameTargetAsCurrent =
        Boolean(ticketInfo.isScreenCapture) &&
        String(targetSorteo.id) === String(selectedSorteo?.id) &&
        safeDateStr === currentFechaStr &&
        Array.isArray(selectedDrawIds) &&
        selectedDrawIds.length === 1 &&
        String(selectedDrawIds[0]) === String(targetDrawIds[0]);

      // Limpiar carrito anterior salvo si es una captura OCR sobre el mismo sorteo/fecha/edición ya activo
      if (!isSameTargetAsCurrent) {
        itemsQueueRef.current = [];
        setItems([]);
        setSelectedFreePlay(null);
        setSelectedSoldTicket(null);
        setIdTicketRechazado(null);
        setQuoteTotals({
          linesCount: 0,
          amount: 0,
          freePlayApplied: 0,
          cashAmount: 0,
        });
      }

      prevFechaAutoSorteoRef.current = safeDateStr;
      pendingAutoSorteoFechaRef.current = null;

      // Invalidar cualquier consulta previa de tiquetes vendidos del sorteo/fecha origen
      fetchTicketsReqIdRef.current += 1;
      loadingTicketsRef.current = false;
      activeFetchTicketsKeyRef.current = "";
      activeFetchTicketsPromiseRef.current = null;
      lastFetchedTicketsKeyRef.current = "";
      setLoadingSoldTickets(false);

      mFechaSeleccionada.setFecha(safeDate);
      setFecha(safeDate);

      const drawsToSeed =
        Array.isArray(allTargetDayDraws) && allTargetDayDraws.length > 0
          ? allTargetDayDraws
          : targetDraws;
      if (Array.isArray(drawsToSeed) && drawsToSeed.length > 0 && safeDateStr) {
        allDrawsForDateRef.current = drawsToSeed;
        setDayDrawsState({
          key: `${targetSorteo.id}_${safeDateStr}`,
          draws: drawsToSeed,
        });
        const firstClosesAt = targetDraws?.[0]?.closesAt;
        setCountdownText(firstClosesAt ? formatCountdown(firstClosesAt) : "");
      } else {
        setCountdownText("");
      }

      if (targetSorteo.id !== selectedSorteo?.id) {
        selectSorteo(targetSorteo);
      } else {
        fetchSoldTickets(targetDrawIds[0], safeDateStr, true);
      }

      setSelectedDrawIds(targetDrawIds);

      if (ticketInfo.clientName) {
        updateClientName(ticketInfo.clientName);
      }

      setCopyTargetModalVisible(false);
      setPendingCopyTicketInfo(null);

      handleAddPlay(adaptedPlays, targetDrawIds, targetSorteo, targetDraws);
      const drawLabels = Array.isArray(targetDraws) && targetDraws.length > 0
        ? targetDraws.map((d) => d.label || d.name || "Edición").join(", ")
        : "Edición abierta";
      const verb = ticketInfo.isScreenCapture
        ? "registraron"
        : ticketInfo.isPrecargar
          ? "precargaron"
          : "copiaron";
      showSnackbar(
        `Se ${verb} ${adaptedPlays.length} jugadas en ${targetSorteo.name} - ${drawLabels}.`,
        1,
      );
    },
    [
      fecha,
      selectedSorteo?.id,
      selectedDrawIds,
      selectSorteo,
      fetchSoldTickets,
      setSelectedDrawIds,
      setIdTicketRechazado,
      updateClientName,
      handleAddPlay,
      showSnackbar,
    ],
  );

  // Precargar tiquete desde modal mediante código o referencia (escaneado o manual)
  const handlePreCargarTicket = useCallback(
    async (codeToSearch) => {
      const cleanCode = String(codeToSearch || "").trim();
      if (!cleanCode) return;

      setIsPrecargando(true);
      try {
        let ticketObj = null;

        // 1. Intentar buscar por código alfanumérico / barcode
        try {
          const res = await apiCall({
            path: `/tickets/by-code/${encodeURIComponent(cleanCode)}`,
            method: "GET",
          });
          ticketObj = res?.data?.ticket || res?.data;
        } catch (_err) {}

        // 2. Si no se encontró y el código es puramente numérico, intentar por ID
        if ((!ticketObj || !ticketObj.id) && /^\d+$/.test(cleanCode)) {
          try {
            const res = await apiCall({
              path: `/tickets/${cleanCode}`,
              method: "GET",
            });
            ticketObj = res?.data?.ticket || res?.data;
          } catch (_err) {}
        }

        if (!ticketObj || !ticketObj.id) {
          showSnackbar("No se encontró el tiquete a precargar.", 3);
          return;
        }

        const rawLines = Array.isArray(ticketObj.lines)
          ? ticketObj.lines
          : Array.isArray(ticketObj.plays)
            ? ticketObj.plays
            : [];

        if (rawLines.length === 0) {
          showSnackbar("Este tiquete no contiene jugadas para precargar.", 2);
          return;
        }

        // 3. Determinar sorteo correspondiente
        const targetSorteo =
          sorteos.find((s) => s.id === ticketObj.sorteoId) ||
          sorteos.find((s) => s.gameType === ticketObj.gameType) ||
          selectedSorteo;

        // 4. Extraer líneas (primer drawId cubierto para evitar duplicidad si era multi-sorteo)
        const firstDrawId =
          ticketObj.drawIds?.[0] ||
          ticketObj.coveredDrawIds?.[0] ||
          rawLines[0]?.drawId ||
          null;
        const singleDrawLines = firstDrawId
          ? rawLines.filter((l) => !l.drawId || l.drawId === firstDrawId)
          : rawLines;

        const isLottoTicket =
          (ticketObj.gameType || targetSorteo?.gameType) === "LOTTO";
        const isMonazosTicket =
          (ticketObj.gameType || targetSorteo?.gameType) === "MONAZOS";

        const playsToCopy = singleDrawLines.map((l) => {
          const ex = l.extras || {};
          const betType =
            l.betType ||
            (isMonazosTicket ? "ORDEN" : isLottoTicket ? "REGULAR" : "EXACTO");
          const isSingleDigitBet =
            betType === "PRIMERO" || betType === "TERMINACION";

          let formattedSel = l.selection;
          if (Array.isArray(l.selection)) {
            if (isMonazosTicket) {
              formattedSel = l.selection.map((n) => String(n)).join("-");
            } else if (isLottoTicket) {
              formattedSel = l.selection
                .map((n) => String(n).padStart(2, "0"))
                .join("-");
            } else if (isSingleDigitBet) {
              formattedSel = String(l.selection[0] ?? "");
            } else {
              formattedSel = String(l.selection[0] ?? "").padStart(2, "0");
            }
          } else if (
            typeof l.selection === "string" ||
            typeof l.selection === "number"
          ) {
            const raw = String(l.selection).trim();
            if (isMonazosTicket && /^\d{3}$/.test(raw)) {
              formattedSel = raw.split("").join("-");
            } else if (!isLottoTicket && !isMonazosTicket) {
              if (isSingleDigitBet) {
                formattedSel = raw;
              } else if (/^\d{1,2}$/.test(raw)) {
                formattedSel = raw.padStart(2, "0");
              } else {
                formattedSel = raw;
              }
            } else {
              formattedSel = raw;
            }
          }

          const base = {
            betType,
            selection: formattedSel,
            amount: Number(l.amount || 0),
            galloTapado: false,
          };
          if (isLottoTicket) {
            base.revancha = Boolean(ex.revancha);
            base.revanchaAmount = Number(ex.revanchaAmount || 0);
            return base;
          }
          if (Number(ex.reventadosAmount) > 0) {
            base.reventadosAmount = Number(ex.reventadosAmount);
          }
          if (Number(ex.megaAmount) > 0) {
            base.megaAmount = Number(ex.megaAmount);
            base.megaSelection = ex.megaNumber || null;
          }
          if (ex.multiplier) {
            base.multiplier = true;
            base.multiplierAmount = Number(ex.multiplierAmount || 0);
          }
          return base;
        });

        setPrecargarModalVisible(false);
        setPendingCopyTicketInfo({
          id: ticketObj.id,
          code:
            ticketObj.code ||
            ticketObj?.receipt?.barcode ||
            (ticketObj.id ? `#${ticketObj.id}` : cleanCode),
          clientName: ticketObj.clientName || "",
          sourceSorteoId:
            ticketObj.sorteoId || targetSorteo?.id || selectedSorteo?.id,
          gameType:
            ticketObj.gameType ||
            targetSorteo?.gameType ||
            selectedSorteo?.gameType ||
            "TIEMPOS_V2",
          playsCount: playsToCopy.length,
          playsToCopy,
          isPrecargar: true,
        });
        setCopyTargetModalVisible(true);
      } catch (err) {
        showSnackbar(formatGamesApiError(err), 3);
      } finally {
        setIsPrecargando(false);
      }
    },
    [apiCall, sorteos, selectedSorteo, showSnackbar],
  );

  // Anular un tiquete vendido (DELETE /tickets/:id + polling hasta FNS/202)
  const handleVoidTicket = useCallback(
    (ticketObj) => {
      if (!ticketObj?.id) return;
      showConfirm({
        title: "ANULAR TIQUETE",
        message: `¿Está seguro de que desea anular el tiquete #${ticketObj.id}?`,
        confirmText: "ANULAR",
        cancelText: "CERRAR",
        confirmColor: "#DC2626",
        icon: "delete",
        position: "top",
        onConfirm: async () => {
          setLoading(true);
          try {
            const delRes = await apiCall({
              path: `/tickets/${ticketObj.id}`,
              method: "DELETE",
            });
            const initial = delRes?.data?.ticket || delRes?.data || ticketObj;
            const settled = await pollTicketUntilSettled({
              backendUrl,
              token,
              ticketId: ticketObj.id,
              initialTicket: initial,
            });
            const finalTicket = settled?.ticket || initial;
            if (
              finalTicket?.queueStatus === "FNS" &&
              Number(finalTicket?.status) === 202
            ) {
              showSnackbar(
                `Tiquete #${ticketObj.id} anulado correctamente.`,
                1,
              );
            } else {
              showSnackbar(
                `Solicitud de anulación enviada para el tiquete #${ticketObj.id}.`,
                2,
              );
            }
            await fetchSoldTickets(null, null, true);
            await refreshFreePlays();
            if (selectedSoldTicket?.id === ticketObj.id) {
              setSelectedSoldTicket(null);
            }
          } catch (err) {
            if (err?.isAuthError || (err?.status === 403 && !err?.violations && err?.code !== "LIMIT_EXCEEDED") || err?.status === 401) {
              showSnackbar("⚠️ El usuario no tiene permisos.", 3);
              if (logout) logout();
              return;
            }
            showSnackbar(formatGamesApiError(err), 3);
          } finally {
            setLoading(false);
          }
        },
      });
    },
    [
      showConfirm,
      apiCall,
      backendUrl,
      token,
      fetchSoldTickets,
      refreshFreePlays,
      selectedSoldTicket?.id,
      showSnackbar,
      logout,
    ],
  );

  // Guardar / Vender Tiquete (POST /tickets o PUT /tickets/:id/resubmit + Polling)
  const handleSaveTicket = useCallback(async () => {
    entryCardRef.current?.blur?.();
    setKeypadVisible(false);
    setKeypadField(null);
    if (isSaving || pendingValidations > 0) return;

    if (selectedSoldTicket) {
      await openTicketPreview(selectedSoldTicket, true);
      return;
    }

    if (!selectedSorteo?.id) {
      showSnackbar("Seleccione un sorteo válido.", 3);
      return;
    }

    const currentCart = [...itemsQueueRef.current];
    if (currentCart.length === 0) {
      showSnackbar("Agregue al menos una jugada al tiquete.", 3);
      return;
    }

    const activeDrawIds =
      selectedDrawIds.length > 0
        ? selectedDrawIds
        : activeSelectedDraw?.id
          ? [activeSelectedDraw.id]
          : [];

    if (activeDrawIds.length === 0) {
      showSnackbar("El sorteo seleccionado no tiene ediciones abiertas.", 3);
      return;
    }

    const isAnyMismatchedDate = activeDrawIds.some((id) => {
      const d =
        allDrawsForDate.find((x) => String(x.id) === String(id)) ||
        (selectedSorteo?.upcomingDraws || []).find(
          (x) => String(x.id) === String(id),
        );
      if (!d) return false;
      const drawDay = resolveDrawDay(d);
      return Boolean(drawDay && fechaStr && drawDay !== fechaStr);
    });

    if (isAnyMismatchedDate) {
      showSnackbar(
        "La edición seleccionada no corresponde a la fecha seleccionada en pantalla. Verifique la edición.",
        3,
      );
      return;
    }

    const isAnySelectedClosed = activeDrawIds.some((id) => {
      const d =
        allDrawsForDate.find((x) => x.id === id) ||
        (selectedSorteo?.upcomingDraws || []).find((x) => x.id === id);
      return d ? !isDrawOpen(d) : false;
    });

    if (isAnySelectedClosed) {
      showSnackbar(
        "La edición seleccionada ya cerró. Seleccione una edición abierta para vender.",
        3,
      );
      return;
    }

    const { apiPlays } = buildApiPlaysFromCartItems(currentCart);
    setIsSaving(true);
    setLoading(true);

    let clientRef = null;
    try {
      let res;
      if (idTicketRechazado) {
        // Reenvío de tiquete rechazado
        res = await apiCall({
          path: `/tickets/${idTicketRechazado}/resubmit`,
          method: "PUT",
          body: {
            clientName: clientName.trim() || undefined,
            plays: apiPlays,
          },
        });
      } else {
        // Nueva venta con X-Client-Ref y Outbox persistente
        clientRef = generateUuidV4();
        const requestBody = {
          sorteoId: selectedSorteo.id,
          drawIds: activeDrawIds,
          clientName: clientName.trim() || undefined,
          plays: apiPlays,
          ...(selectedFreePlay?.id ? { freePlayId: selectedFreePlay.id } : {}),
        };

        await saveOutboxItem({
          clientRef,
          body: requestBody,
          sorteoId: selectedSorteo.id,
        });

        res = await apiCall({
          path: "/tickets",
          method: "POST",
          headers: {
            "X-Client-Ref": clientRef,
          },
          body: requestBody,
        });
      }

      if (clientRef) {
        await removeOutboxItem(clientRef);
      }

      const initialTicket = res?.data?.ticket || res?.data;
      if (!initialTicket?.id) {
        showSnackbar(
          "Respuesta inesperada del servidor al crear el tiquete.",
          3,
        );
        return;
      }

      const pollResult = await pollTicketUntilSettled({
        backendUrl,
        token,
        ticketId: initialTicket.id,
        initialTicket,
      });

      const finalTicket = pollResult?.ticket || initialTicket;

      if (
        finalTicket.queueStatus === "FNS" &&
        Number(finalTicket.status) === 201
      ) {
        // Enriquecer líneas de LOTTO con Revancha desde el carrito para visualización inmediata
        if (
          (activeGameType === "LOTTO" ||
            selectedSorteo?.gameType === "LOTTO") &&
          Array.isArray(finalTicket.lines)
        ) {
          finalTicket.lines = finalTicket.lines.map((l, idx) => {
            const matchingCartItem =
              currentCart[idx] ||
              currentCart.find(
                (c) =>
                  String(c.selection) === String(l.selection) ||
                  (Array.isArray(l.selection) &&
                    l.selection
                      .map((n) => String(n).padStart(2, "0"))
                      .join("-") === String(c.selection)),
              );
            if (matchingCartItem?.revancha) {
              return {
                ...l,
                revancha: true,
                revanchaAmount: Number(matchingCartItem.revanchaAmount || 400),
                extras: {
                  ...(l.extras || {}),
                  revancha: true,
                  revanchaAmount: Number(
                    matchingCartItem.revanchaAmount || 400,
                  ),
                },
              };
            }
            return l;
          });
        }

        setIdTicketRechazado(null);
        handleClearAll();
        await fetchSoldTickets(null, null, true);
        await refreshFreePlays();
        showSnackbar("Tiquete registrado correctamente.", 1);
        await openTicketPreview(finalTicket, false);
      } else if (
        finalTicket.queueStatus === "RJT" ||
        Number(finalTicket.status) === 403
      ) {
        setIdTicketRechazado(finalTicket.id);
        pendingViolationAddedKeysRef.current = [];
        pendingViolationContextRef.current = {
          drawIds: selectedDrawIds,
          sorteo: selectedSorteo,
        };
        restringidoAvisoVisibleRef.current = true;
        setActiveViolations(finalTicket.violations || []);
        setRestringidoAvisoVisible(true);
        showSnackbar(
          "Tiquete rechazado por límite de venta. Ajuste las jugadas e intente de nuevo.",
          3,
        );
      } else if (pollResult?.timedOut) {
        await fetchSoldTickets(null, null, true);
        showSnackbar(
          `El tiquete #${finalTicket.id} sigue en proceso. Verifique en Tiquetes Vendidos.`,
          2,
        );
      } else {
        showSnackbar(
          finalTicket.errorMessage ||
            "El tiquete no pudo ser procesado. Intente de nuevo.",
          3,
        );
      }
    } catch (err) {
      if (
        err?.code === "LIMIT_EXCEEDED" ||
        err?.status === 422 ||
        (err?.status === 403 &&
          Array.isArray(err?.violations) &&
          err.violations.length > 0) ||
        (Array.isArray(err?.violations) && err.violations.length > 0)
      ) {
        if (clientRef) await removeOutboxItem(clientRef);
        pendingViolationAddedKeysRef.current = [];
        pendingViolationContextRef.current = {
          drawIds: selectedDrawIds,
          sorteo: selectedSorteo,
        };
        restringidoAvisoVisibleRef.current = true;
        setActiveViolations(err.violations || []);
        setRestringidoAvisoVisible(true);
      } else if (
        err?.isAuthError ||
        (err?.status === 403 &&
          !err?.violations &&
          err?.code !== "LIMIT_EXCEEDED") ||
        err?.status === 401
      ) {
        if (clientRef) await removeOutboxItem(clientRef);
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        if (logout) logout();
        return;
      } else if (
        err?.code === "DRAW_CLOSED" ||
        err?.code === "DRAW_NOT_OPEN" ||
        err?.code === "DRAW_ALREADY_CLOSED" ||
        (typeof err?.message === "string" && /cerrad|closed/i.test(err.message))
      ) {
        if (clientRef) await removeOutboxItem(clientRef);
        if (refreshCatalog) await refreshCatalog(true);
        const closedId = err?.drawId || err?.closedDrawId;
        if (closedId) {
          setSelectedDrawIds((prev) => prev.filter((id) => id !== closedId));
        } else {
          setSelectedDrawIds((prev) =>
            prev.filter((id) => {
              const d = (selectedSorteo?.upcomingDraws || []).find(
                (x) => x.id === id,
              );
              return d ? isDrawOpen(d) : false;
            }),
          );
        }
        showSnackbar(
          formatGamesApiError(err) ||
            "El sorteo ya cerró. Se actualizó la selección de sorteos.",
          4,
        );
      } else if (err?.status && err.status >= 400 && err.status < 500) {
        if (clientRef) await removeOutboxItem(clientRef);
        showSnackbar(formatGamesApiError(err), 3);
      } else {
        showSnackbar(formatGamesApiError(err), 3);
      }
    } finally {
      setIsSaving(false);
      setLoading(false);
    }
  }, [
    isSaving,
    pendingValidations,
    selectedSoldTicket,
    openTicketPreview,
    selectedSorteo,
    selectedSorteo?.upcomingDraws,
    selectedDrawIds,
    activeSelectedDraw?.id,
    idTicketRechazado,
    apiCall,
    clientName,
    selectedFreePlay?.id,
    backendUrl,
    token,
    refreshCatalog,
    isDrawOpen,
    setSelectedDrawIds,
    setIdTicketRechazado,
    handleClearAll,
    fetchSoldTickets,
    refreshFreePlays,
    showSnackbar,
    logout,
  ]);

  const isWebMobile = () => {
    if (typeof navigator === "undefined") return false;
    return /Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(
      navigator.userAgent,
    );
  };

  // Impresión Bluetooth ESC/POS (Móvil) o iframe.print() (Web)
  const handlePrintBLE = useCallback(async () => {
    if (isActivePrintTicketAnulado) return;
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

      if (!activePrintTicket) return;
      let receiptToPrint = activePrintTicket.receipt;

      if (!receiptToPrint && activePrintTicket.id) {
        try {
          const res = await apiCall({
            path: `/tickets/${activePrintTicket.id}/receipt`,
            method: "GET",
            silent: true,
          });
          const r = res?.data?.receipt || res?.data;
          if (r && Array.isArray(r.lines)) {
            receiptToPrint = r;
          }
        } catch (_e) {
          // continuar
        }
      }

      const renderArgs = printRenderArgsRef.current || {};
      const ticketForPrint =
        renderArgs.ticket && renderArgs.ticket.id === activePrintTicket.id
          ? { ...renderArgs.ticket, receipt: receiptToPrint || renderArgs.ticket.receipt }
          : { ...activePrintTicket, receipt: receiptToPrint };

      const ok = await printReceiptV2BLE({
        receipt: receiptToPrint,
        ticket: ticketForPrint,
        sorteo: renderArgs.sorteo || selectedSorteo || activePrintTicket.sorteo,
        vendedorData: userData,
        ticketProfile,
        esReimpresion: isReprintMode,
        onError: (msg) => showSnackbar(msg, 3),
      });

      if (ok) {
        showSnackbar("Impresión enviada correctamente.", 1);
        setDialogPrintVisible(false);
      }
    } catch (e) {
      console.error("Error al imprimir:", e);
      showSnackbar(
        "Hubo un error al imprimir. Revisa la conexión con la impresora.",
        3,
      );
    }
  }, [
    activePrintTicket,
    isActivePrintTicketAnulado,
    apiCall,
    ticketProfile,
    isReprintMode,
    showSnackbar,
    selectedSorteo,
    userData,
  ]);

  // Efecto para compartir imagen en Web (html2canvas -> portapapeles -> WhatsApp)
  useEffect(() => {
    if (!html || !loadedShare) return;
    if (isActivePrintTicketAnulado) {
      setGenerateImage(false);
      setLoadedShare(false);
      return;
    }

    const shareTicketImage = async () => {
      if (Platform.OS === "web") {
        let container = null;
        try {
          const html2canvas = getHtml2Canvas();
          if (!html2canvas) {
            showSnackbar("html2canvas no disponible en este navegador.", 3);
            return;
          }

          container = window.document.createElement("div");
          container.innerHTML = html;
          container.style.width = `${previewPaperWidth}px`;
          container.style.padding = "4px";
          container.style.backgroundColor = "white";
          container.style.position = "fixed";
          container.style.left = "-9999px";
          container.style.top = "0";
          window.document.body.appendChild(container);

          hydrateEscPosPreviewDOM(container, JsBarcode);
          await new Promise((r) => window.setTimeout(r, 120));

          const captureTarget = container.querySelector("#paper") || container;
          const canvas = await html2canvas(captureTarget, {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
          });
          const blob = await new Promise((resolve) =>
            canvas.toBlob((b) => resolve(b), "image/png"),
          );
          if (blob) {
            const ClipboardItemCtor =
              window.ClipboardItem || window.clipboardItem;
            const clipboardItem = new ClipboardItemCtor({ "image/png": blob });
            await navigator.clipboard.write([clipboardItem]);
            showSnackbar(
              "✅ Imagen copiada. Pegala en WhatsApp Web (Ctrl+V).",
              1,
            );
            setDialogPrintVisible(false);
            window.location.href = "whatsapp://";
          } else {
            showSnackbar("No fue posible generar la imagen del ticket.", 3);
          }
        } catch (_err) {
          showSnackbar("No fue posible copiar la imagen al portapapeles.", 3);
        } finally {
          if (container && container.parentNode) {
            container.parentNode.removeChild(container);
          }
          setGenerateImage(false);
          setLoadedShare(false);
        }
      } else {
        setGenerateImage(true);
      }
    };

    shareTicketImage();
  }, [
    html,
    loadedShare,
    isActivePrintTicketAnulado,
    previewPaperWidth,
    showSnackbar,
  ]);

  // Escuchar altura dinámica del iframe en Web
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const handleMessage = (event) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        event.data.type === "htmlHeight"
      ) {
        const newHeight = parseInt(event.data.height, 10);
        if (!Number.isNaN(newHeight) && newHeight > 0) {
          setIframeHeight(newHeight);
        }
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Verificar si la edición o sorteo seleccionado está cerrado
  const isCurrentDrawClosed = useMemo(() => {
    if (!activeSelectedDraw) return true;

    const activeDrawIds =
      selectedDrawIds.length > 0
        ? selectedDrawIds
        : activeSelectedDraw?.id
          ? [activeSelectedDraw.id]
          : [];

    if (activeDrawIds.length === 0) return true;

    return activeDrawIds.some((id) => {
      const d =
        allDrawsForDate.find((x) => String(x.id) === String(id)) ||
        drawsForDate.find((x) => String(x.id) === String(id)) ||
        (selectedSorteo?.upcomingDraws || []).find(
          (x) => String(x.id) === String(id),
        );
      return d
        ? !isDrawOpen(d)
        : activeSelectedDraw
          ? !isDrawOpen(activeSelectedDraw)
          : true;
    });
  }, [
    countdownText,
    selectedDrawIds,
    activeSelectedDraw,
    allDrawsForDate,
    drawsForDate,
    selectedSorteo?.upcomingDraws,
    isDrawOpen,
  ]);

  // Ocultar teclado si el sorteo/edición pasa a estado cerrado
  useEffect(() => {
    if (isCurrentDrawClosed) {
      setKeypadVisible(false);
      setKeypadField(null);
    }
  }, [isCurrentDrawClosed]);

  selectedSorteoCaptureRef.current = selectedSorteo;

  // Extracción con IA al recibir captura OCR desde la burbuja flotante
  // reutilizando /api/ai/extract-numbers y permitiendo elegir Fecha / Sorteo / Edición destino
  useEffect(() => {
    if (!pendingCapture || !pendingCapture.id || !isFocused) {
      return;
    }
    if (processedCaptureIdRef.current === pendingCapture.id) {
      return;
    }
    processedCaptureIdRef.current = pendingCapture.id;

    const captureSnapshot = pendingCapture;

    (async () => {
      setIsExtractingScreenCapture(true);
      try {
        const res = await extractNumbersWithAi({
          message: captureSnapshot.rawText,
          userData,
          logout,
          showSnackbar,
          sanitizeForScreenCapture: true,
          silentErrors: true,
        });
        if (!screenCaptureMountedRef.current) return;

        setIsExtractingScreenCapture(false);

        if (res.ok && res.plays.length > 0) {
          const activeSorteo = selectedSorteoCaptureRef.current;
          const defaultTiemposSorteoId =
            activeSorteo?.gameType === "TIEMPOS_V2" ? activeSorteo.id : null;
          setPendingCopyTicketInfo({
            id: captureSnapshot.id,
            code: "",
            clientName: captureSnapshot.contactHint || "",
            sourceSorteoId: defaultTiemposSorteoId,
            gameType: "TIEMPOS_V2",
            playsCount: res.plays.length,
            playsToCopy: res.plays,
            isPrecargar: false,
            isScreenCapture: true,
          });
          setCopyTargetModalVisible(true);
          dismissPendingCapture();
        } else if (!res.unauthorized) {
          showSnackbar(
            res.errorMessage ||
              "No se encontraron jugadas automáticamente. Puedes revisar o editar el texto.",
            2,
          );
          openReviewModal();
        } else {
          dismissPendingCapture();
        }
      } catch (_err) {
        if (screenCaptureMountedRef.current) {
          setIsExtractingScreenCapture(false);
          showSnackbar(
            "Error consultando el servicio de extracción. Revisa el texto capturado.",
            3,
          );
          openReviewModal();
        }
      } finally {
        if (screenCaptureMountedRef.current) {
          setIsExtractingScreenCapture(false);
        }
      }
    })();
  }, [
    pendingCapture,
    isFocused,
    userData,
    logout,
    showSnackbar,
    dismissPendingCapture,
    openReviewModal,
  ]);

  const measureKeypadSlot = useCallback(() => {
    if (
      Platform.OS !== "web" ||
      !isFocused ||
      !isKeypadVisible ||
      selectedSoldTicket ||
      isCurrentDrawClosed
    ) {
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
  }, [
    isFocused,
    isKeypadVisible,
    selectedSoldTicket,
    isCurrentDrawClosed,
    setDockRect,
  ]);

  useEffect(() => {
    if (
      Platform.OS !== "web" ||
      !isFocused ||
      !isKeypadVisible ||
      selectedSoldTicket ||
      isCurrentDrawClosed
    ) {
      setDockRect(null);
      return;
    }
    const raf = requestAnimationFrame(measureKeypadSlot);
    return () => cancelAnimationFrame(raf);
  }, [
    isWeb,
    isFocused,
    isKeypadVisible,
    selectedSoldTicket,
    isCurrentDrawClosed,
    isHeaderCollapsed,
    items.length,
    width,
    height,
    measureKeypadSlot,
    setDockRect,
  ]);

  useEffect(() => {
    return () => setDockRect(null);
  }, [setDockRect]);

  // Si había jugadas en el tiquete con sorteo abierto y pasa a cerrado (por selección o cierre en tiempo real),
  // avisar al vendedor y limpiar el tiquete
  useEffect(() => {
    if (
      !isFocused ||
      selectedSoldTicket ||
      !isDayDrawsReady ||
      !isDrawSelectionSynced ||
      !selectedSorteo?.id
    ) {
      return;
    }
    if (isCurrentDrawClosed && itemsQueueRef.current.length > 0) {
      clearTicketForClosedDraw(
        "El sorteo o edición seleccionado se encuentra cerrado. Se limpió el tiquete.",
      );
    }
  }, [
    isFocused,
    selectedSoldTicket,
    isDayDrawsReady,
    isDrawSelectionSynced,
    selectedSorteo?.id,
    isCurrentDrawClosed,
    clearTicketForClosedDraw,
  ]);

  // Configurar Header Superior con los 5 botones requeridos
  const canPrintOrSave =
    (items.length > 0 &&
      pendingValidations === 0 &&
      !isSaving &&
      !isCurrentDrawClosed) ||
    Boolean(selectedSoldTicket);

  const isTicketsLoading =
    loadingSoldTickets ||
    Boolean(loadingCatalog && !selectedSorteo?.id) ||
    Boolean(selectedSorteo?.id && !isDayDrawsReady);

  const { validSoldTicketsCount, voidedTicketsCount } = useMemo(() => {
    let valid = 0;
    let voided = 0;
    for (const t of soldTickets) {
      if (isValidSoldTicket(t)) {
        valid += 1;
      } else if (isVoidedTicket(t)) {
        voided += 1;
      }
    }
    return { validSoldTicketsCount: valid, voidedTicketsCount: voided };
  }, [soldTickets]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: selectedSoldTicket
        ? `TIQUETE #${selectedSoldTicket.id}`
        : idTicketRechazado
          ? `REENVIAR #${idTicketRechazado}`
          : "VENTA",
      headerStyle: {
        backgroundColor: theme.primary,
        ...(theme.isDarkMode && {
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.headerBorder,
        }),
      },
      headerTintColor: "#fff",
      headerRight: () => (
        <View style={styles.headerIcons}>
          {/* 1. Badge Jugadas Gratis [JG: N] */}
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              entryCardRef.current?.blur?.();
              closeKeypad();
              setFreePlaysModalVisible(true);
            }}
            style={[
              styles.jgHeaderBadge,
              selectedFreePlay && styles.jgHeaderBadgeActive,
            ]}
          >
            <MaterialIcons
              name="local-activity"
              size={14}
              color={
                selectedFreePlay
                  ? theme.isDarkMode
                    ? "#FBBF24"
                    : "#B45309"
                  : "#FFFFFF"
              }
            />
            <Text
              style={[
                styles.jgHeaderBadgeText,
                selectedFreePlay && {
                  color: theme.isDarkMode ? "#FBBF24" : "#B45309",
                },
              ]}
            >
              JG:{" "}
              {selectedFreePlay
                ? `-₡${Number(selectedFreePlay.amount || 0).toLocaleString()}`
                : availableFreePlaysCount}
            </Text>
          </TouchableOpacity>

          {/* Pre-cargar tiquete (qr-code-scanner) */}
          <TouchableOpacity
            onPress={() => {
              entryCardRef.current?.blur?.();
              closeKeypad();
              setPrecargarModalVisible(true);
            }}
            style={styles.headerIconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityLabel="Pre-cargar tiquete"
          >
            <MaterialIcons name="qr-code-scanner" size={23} color="#FFFFFF" />
          </TouchableOpacity>

          {/* 2. Jugadas Rápidas (bolt) */}
          <TouchableOpacity
            ref={jugadasRapidasBtnRef}
            collapsable={false}
            onPress={() => {
              if (
                isStepPending("gallo_tapado_v2_tour") &&
                galloTourStepRef.current === 1
              ) {
                handleGalloStep1To2();
              } else if (isCurrentDrawClosed) {
                showSnackbar(
                  "El sorteo o edición seleccionado se encuentra cerrado.",
                  3,
                );
              } else {
                entryCardRef.current?.blur?.();
                closeKeypad();
                setCategoriasModalVisible(true);
              }
            }}
            style={styles.headerIconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <MaterialIcons name="bolt" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          {/* 3. Tiquetes Vendidos (format-list-numbered + badges de válidos y anulados) */}
          <TouchableOpacity
            onPress={() => {
              fetchSoldTickets(null, null, true);
              setVendidosModalVisible(true);
            }}
            style={[styles.headerIconBtn, { marginRight: 10 }]}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityLabel={`Tiquetes vendidos: ${validSoldTicketsCount} válidos, ${voidedTicketsCount} anulados`}
          >
            <MaterialIcons
              name="format-list-numbered"
              size={23}
              color="#FFFFFF"
            />
            {isTicketsLoading ? (
              <View style={styles.headerCountBadge}>
                <ActivityIndicator size={10} color="#FFFFFF" />
              </View>
            ) : (
              <>
                {validSoldTicketsCount > 0 && (
                  <View style={styles.headerCountBadge}>
                    <Text style={styles.headerCountBadgeText}>
                      {validSoldTicketsCount > 99
                        ? "99+"
                        : validSoldTicketsCount}
                    </Text>
                  </View>
                )}
                {voidedTicketsCount > 0 && (
                  <View style={styles.headerVoidedCountBadge}>
                    <Text style={styles.headerCountBadgeText}>
                      {voidedTicketsCount > 99 ? "99+" : voidedTicketsCount}
                    </Text>
                  </View>
                )}
              </>
            )}
          </TouchableOpacity>
        </View>
      ),
    });
  }, [
    navigation,
    theme.primary,
    theme.isDarkMode,
    theme.colors.headerBorder,
    styles,
    selectedSoldTicket,
    idTicketRechazado,
    selectedFreePlay,
    availableFreePlaysCount,
    validSoldTicketsCount,
    voidedTicketsCount,
    isTicketsLoading,
    isCurrentDrawClosed,
    showSnackbar,
    fetchSoldTickets,
    setPrecargarModalVisible,
  ]);

  const activeGameType = selectedSorteo?.gameType || "TIEMPOS_V2";
  const isWideTable = useMemo(() => {
    return (
      activeGameType === "LOTTO" ||
      items.some((it) => String(it.selection || "").length > 5)
    );
  }, [activeGameType, items]);

  // Render de cada fila de la tabla del carrito
  const renderItem = ({ item, index }) => {
    const isGallo = Boolean(item.galloTapado);
    const displaySelection = isGallo ? "??" : item.selection || "--";
    const rowSubtotal = computeRowBaseSubtotal(item);

    const hasExtras =
      Number(item.reventadosAmount) > 0 ||
      Number(item.megaAmount) > 0 ||
      Boolean(item.multiplier) ||
      Boolean(item.revancha);

    const isWideSelection = String(displaySelection).length > 3;

    return (
      <TouchableHighlight
        onPress={() => {
          entryCardRef.current?.blur?.();
          setKeypadVisible(false);
          setKeypadField(null);
          if (!isWeb) {
            showSnackbar("Mantenga presionada una jugada para eliminarla", 2);
          }
        }}
        onLongPress={() => {
          if (!item.isValidating && !selectedSoldTicket) {
            setItemAEliminar(item);
            setConfirmVisible(true);
          }
        }}
        underlayColor={theme.isDarkMode ? theme.colors.surfaceSubtle : "#F1F5F9"}
        disabled={Boolean(selectedSoldTicket) || item.isValidating}
      >
        <View
          style={[
            styles.tableRow,
            index % 2 === 1 && styles.tableRowAlt,
            index % 2 === 1 &&
              theme.isDarkMode && { backgroundColor: theme.colors.rowAlt },
          ]}
        >
          {/* Columna Nº / Selección */}
          <View
            style={[
              styles.colNumero,
              isWideTable && styles.colNumeroWide,
            ]}
          >
            <View
              style={[
                styles.numeroBadge,
                isWideSelection && styles.numeroBadgeWide,
                isGallo && styles.numeroBadgeGallo,
              ]}
            >
              {item.isValidating ? (
                <ActivityIndicator size={12} color="#FFFFFF" />
              ) : (
                <Text
                  style={[
                    styles.numeroBadgeText,
                    isWideSelection && styles.numeroBadgeTextWide,
                  ]}
                  numberOfLines={1}
                >
                  {displaySelection}
                </Text>
              )}
            </View>
          </View>

          {/* Columna Apuesta Base + Modalidad */}
          <View style={styles.colNormal}>
            <Text style={styles.cellNormalText}>
              ₡{Number(item.amount || 0).toLocaleString()}
            </Text>
            <Text style={styles.cellBetTypeSub}>
              {item.betType || "EXACTO"}
              {item.combinationsCount > 1
                ? ` (${item.combinationsCount}x)`
                : ""}
            </Text>
          </View>

          {/* Columna Extras (Reventados / Mega / Multi-X / Revancha) */}
          <View style={styles.colReventado}>
            {hasExtras ? (
              <View style={styles.extrasColStack}>
                {Number(item.reventadosAmount) > 0 && (
                  <View style={styles.extraCellItem}>
                    <Text style={styles.cellNormalText}>
                      ₡{Number(item.reventadosAmount).toLocaleString()}
                    </Text>
                    <Text style={[styles.cellBetTypeSub, styles.extraSubRev]}>
                      💣 Rev
                    </Text>
                  </View>
                )}
                {Number(item.megaAmount) > 0 && (
                  <View style={styles.extraCellItem}>
                    <Text style={styles.cellNormalText}>
                      ₡{Number(item.megaAmount).toLocaleString()}
                    </Text>
                    <Text style={[styles.cellBetTypeSub, styles.extraSubMega]}>
                      ⚡ Mega
                      {item.megaSelection &&
                      item.megaSelection !== item.selection
                        ? ` #${item.megaSelection}`
                        : ""}
                    </Text>
                  </View>
                )}
                {item.multiplier && (
                  <View style={styles.extraCellItem}>
                    <Text
                      style={[styles.cellNormalText, { opacity: 0 }]}
                      aria-hidden={true}
                    >
                      ₡0
                    </Text>
                    <Text style={[styles.cellBetTypeSub, styles.extraSubMulti]}>
                      ✖️ Multi-X
                    </Text>
                  </View>
                )}
                {item.revancha && Number(item.revanchaAmount) > 0 && (
                  <View style={styles.extraCellItem}>
                    <Text style={styles.cellNormalText}>
                      ₡{Number(item.revanchaAmount).toLocaleString()}
                    </Text>
                    <Text
                      style={[
                        styles.cellBetTypeSub,
                        styles.extraSubRevancha,
                        theme.isDarkMode && { color: "#4ADE80" },
                      ]}
                    >
                      +Revancha
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <Text style={styles.cellEmptyText}>-</Text>
            )}
          </View>

          {/* Columna Subtotal */}
          <View style={styles.colSubtotal}>
            <Text style={styles.cellSubtotalText}>
              ₡{rowSubtotal.toLocaleString()}
            </Text>
          </View>

          {/* Columna Acciones (Solo en Web/pantallas grandes) */}
          {isWeb && (
            <View style={styles.colActions}>
              {item.isValidating ? (
                <ActivityIndicator
                  size={18}
                  color={theme.accentText}
                  style={{ width: 18, height: 18 }}
                />
              ) : !selectedSoldTicket ? (
                <TouchableOpacity
                  onPress={() => {
                    setItemAEliminar(item);
                    setConfirmVisible(true);
                  }}
                  style={styles.deleteButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons
                    name="delete-outline"
                    size={20}
                    color={theme.isDarkMode ? "#F87171" : "#EF4444"}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </View>
      </TouchableHighlight>
    );
  };

  const isBusy = loading || isSaving;
  const lottoJackpotRaw =
    selectedSorteo?.jackpot ??
    activeSelectedDraw?.jackpot ??
    selectedSorteo?.accumulatedJackpot ??
    null;
  const numJackpot =
    typeof lottoJackpotRaw === "object" && lottoJackpotRaw !== null
      ? Number(lottoJackpotRaw?.amount ?? lottoJackpotRaw?.value ?? 0)
      : Number(lottoJackpotRaw);
  const hasValidJackpot = Number.isFinite(numJackpot) && numJackpot > 0;

  return (
    <Provider theme={paperTheme}>
      <View style={{ flex: 1 }}>
        {loading && (
          <TouchableWithoutFeedback onPress={() => {}}>
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          </TouchableWithoutFeedback>
        )}

        <View style={styles.container}>
          <View
            style={[styles.formAndListContainer, isWeb && styles.webLayout]}
          >
            {/* Columna Izquierda: Selector de Sorteo + Cliente + EntryCard dinámica */}
            <View
              style={[styles.formContainer, isWeb && styles.webFormContainer]}
            >
              {!isWeb && isHeaderCollapsed ? (
                <Pressable
                  style={styles.formCardSummary}
                  onPress={() => {
                    entryCardRef.current?.blur?.();
                    setKeypadVisible(false);
                    setKeypadField(null);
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
                      color={theme.isDarkMode ? theme.colors.icon : "#475569"}
                    />
                  </View>
                </Pressable>
              ) : (
                <View style={styles.formCard}>
                  {/* Fila 1: Selector de Sorteo + Selector de Fecha (Restringidos removido del header) */}
                  <View style={styles.formRow}>
                    {/* Dropdown Selector de Sorteo */}
                    <Pressable
                      style={[
                        styles.selectorDropdown,
                        { flex: 1 },
                        theme.isDarkMode && {
                          backgroundColor: theme.colors.inputBg,
                        },
                      ]}
                      onPress={() => { entryCardRef.current?.blur?.(); setKeypadVisible(false); setKeypadField(null); setSorteoModalVisible(true); }}
                    >
                      <View style={{ flex: 1, justifyContent: "center" }}>
                        <Text style={styles.selectorLabelSub}>SORTEO</Text>
                        <Text
                          style={[
                            styles.selectorValue,
                            !selectedSorteo && {
                              color: theme.isDarkMode
                                ? theme.colors.placeholder
                                : "#94A3B8",
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {selectedSorteo?.name ||
                            (loadingCatalog
                              ? "Cargando..."
                              : catalogError
                              ? "Sin sorteos"
                              : "Seleccionar Sorteo")}
                        </Text>
                      </View>
                      <MaterialIcons
                        name="arrow-drop-down"
                        size={24}
                        color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                      />
                    </Pressable>

                    {/* Selector de Fecha */}
                    <View style={{ flex: 1 }}>
                      {Platform.OS === "web" ? (
                        <DatePickerWeb
                          value={fecha}
                          label="FECHA"
                          isDropdown={true}
                          onChange={(newDate) => {
                            if (newDate) {
                              setSoldTickets([]);
                              setFecha(newDate);
                              mFechaSeleccionada.setFecha(newDate);
                            }
                          }}
                        />
                      ) : (
                        <Pressable
                          style={[
                            styles.selectorDropdown,
                            theme.isDarkMode && {
                              backgroundColor: theme.colors.inputBg,
                            },
                          ]}
                          onPress={() => { entryCardRef.current?.blur?.(); setKeypadVisible(false); setKeypadField(null); setShowDatePicker(true); }}
                        >
                          <View style={{ flex: 1, justifyContent: "center" }}>
                            <Text style={styles.selectorLabelSub}>FECHA</Text>
                            <Text
                              style={styles.selectorValue}
                              numberOfLines={1}
                            >
                              {formatDateDisplay(fecha) || "Seleccionar Fecha"}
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
                      )}
                    </View>
                  </View>

                  {/* Fila 2: Selector de Edición para el sorteo y fecha seleccionados */}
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
                          entryCardRef.current?.blur?.();
                          setKeypadVisible(false);
                          setKeypadField(null);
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
                              <View
                                style={[
                                  styles.countdownBadge,
                                  countdownText === "Cerrado" &&
                                    styles.countdownBadgeClosed,
                                ]}
                              >
                                <MaterialIcons
                                  name={
                                    countdownText === "Cerrado"
                                      ? "lock-clock"
                                      : "timer"
                                  }
                                  size={11}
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
                                    styles.countdownBadgeText,
                                    countdownText === "Cerrado" &&
                                      styles.countdownBadgeTextClosed,
                                  ]}
                                >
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

                  {/* Jackpot de Lotto si aplica */}
                  {activeGameType === "LOTTO" && hasValidJackpot ? (
                    <View style={styles.jackpotBanner}>
                      <MaterialIcons
                        name="emoji-events"
                        size={16}
                        color={theme.isDarkMode ? "#FBBF24" : "#B45309"}
                      />
                      <Text style={styles.jackpotText}>
                        Acumulado: ₡{numJackpot.toLocaleString()}
                      </Text>
                    </View>
                  ) : null}

                  {/* Barra Multi-Sorteo */}
                  {selectedSorteo?.multiDraw?.enabled && (
                    <MultiDrawSelectorBar
                      selectedSorteo={selectedSorteo}
                      openDraws={openDraws}
                      selectedDrawIds={selectedDrawIds}
                      onSelectDrawIds={setSelectedDrawIds}
                      onOpenDrawModal={() => {
                        setEdicionModalVisible(true);
                      }}
                      primaryColor={theme.primary}
                    />
                  )}

                  {/* Fila Cliente + Botón Teclado Alfanumérico + Botón Limpiar (bloqueados si sorteo cerrado) + Botón Colapsar en móvil */}
                  <View
                    style={[styles.formRow, { marginTop: 8, marginBottom: 0 }]}
                  >
                    <Pressable
                      style={{ flex: 1 }}
                      disabled={!isCurrentDrawClosed}
                      onPress={() => {
                        if (isCurrentDrawClosed) {
                          showSnackbar(
                            "El sorteo o edición seleccionado se encuentra cerrado. Seleccione una edición abierta para vender.",
                            3,
                            3000,
                          );
                        }
                      }}
                    >
                      <View
                        style={[
                          styles.formRow,
                          { marginBottom: 0 },
                          isCurrentDrawClosed && { opacity: 0.5 },
                        ]}
                        pointerEvents={isCurrentDrawClosed ? "none" : "auto"}
                      >
                        <View
                          style={{
                            flex: 1,
                            position: "relative",
                            justifyContent: "center",
                          }}
                        >
                          <TextInput
                            ref={clientInputRef}
                            placeholder="Nombre Cliente (Opcional)"
                            placeholderTextColor={
                              theme.isDarkMode
                                ? theme.colors.placeholder
                                : "#94A3B8"
                            }
                            showSoftInputOnFocus={false}
                            inputMode="none"
                            style={[
                              styles.clientInput,
                              theme.isDarkMode &&
                                !(isCurrentDrawClosed || selectedSoldTicket) && {
                                  backgroundColor: theme.colors.inputBg,
                                },
                              !!clientName && { paddingRight: 32 },
                              (isCurrentDrawClosed || selectedSoldTicket) && {
                                backgroundColor: theme.isDarkMode
                                  ? theme.colors.surfaceSubtle
                                  : "#F1F5F9",
                              },
                            ]}
                            value={clientName}
                            onChangeText={(t) => {
                              if (isCurrentDrawClosed || selectedSoldTicket) return;
                              updateClientName(t);
                            }}
                            onPressIn={() => {
                              if (isCurrentDrawClosed || selectedSoldTicket) return;
                              entryCardRef.current?.blur?.();
                              if (Platform.OS !== "web" || !isWeb || isKeypadVisible) {
                                openKeypad({
                                  fieldId: "venta_clientName",
                                  value: clientNameRef.current,
                                  onChangeText: (v) => {
                                    updateClientName(v);
                                  },
                                  mode: "alphanumeric",
                                });
                              }
                            }}
                            onFocus={() => {
                              if (isCurrentDrawClosed || selectedSoldTicket) return;
                              entryCardRef.current?.blur?.();
                              if (Platform.OS !== "web" || !isWeb || isKeypadVisible) {
                                openKeypad({
                                  fieldId: "venta_clientName",
                                  value: clientNameRef.current,
                                  onChangeText: (v) => {
                                    updateClientName(v);
                                  },
                                  mode: "alphanumeric",
                                });
                              }
                            }}
                            editable={!selectedSoldTicket && !isCurrentDrawClosed}
                          />

                          {!!clientName &&
                            !selectedSoldTicket &&
                            !isCurrentDrawClosed && (
                              <TouchableOpacity
                                onPress={() => {
                                  entryCardRef.current?.blur?.();
                                  updateClientName("");
                                  clientInputRef.current?.focus();
                                }}
                                style={styles.clientClearBtn}
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                accessibilityLabel="Limpiar nombre de cliente"
                              >
                                <MaterialIcons
                                  name="cancel"
                                  size={18}
                                  color={
                                    theme.isDarkMode
                                      ? theme.colors.textMuted
                                      : "#94A3B8"
                                  }
                                />
                              </TouchableOpacity>
                            )}
                        </View>

                        {isWeb && !selectedSoldTicket && (
                          <TouchableOpacity
                            disabled={Boolean(isCurrentDrawClosed)}
                            style={[
                              styles.iconButton,
                              isKeypadVisible &&
                                activeFieldId === "venta_clientName" && {
                                  backgroundColor: theme.isDarkMode
                                    ? theme.colors.surfaceMuted
                                    : "#E2E8F0",
                                },
                              isCurrentDrawClosed && {
                                backgroundColor: theme.isDarkMode
                                  ? theme.colors.surfaceSubtle
                                  : "#F1F5F9",
                                ...(Platform.OS === "web"
                                  ? { cursor: "not-allowed" }
                                  : {}),
                              },
                            ]}
                            onPress={() => {
                              if (isCurrentDrawClosed) return;
                              entryCardRef.current?.blur?.();
                              toggleKeypad({
                                fieldId: "venta_clientName",
                                value: clientNameRef.current,
                                onChangeText: (v) => {
                                  updateClientName(v);
                                },
                                mode: "alphanumeric",
                              });
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                            accessibilityLabel="Mostrar teclado alfanumérico"
                          >
                            <MaterialIcons
                              name="keyboard"
                              size={19}
                              color={
                                isCurrentDrawClosed
                                  ? theme.isDarkMode
                                    ? theme.colors.textMuted
                                    : "#94A3B8"
                                  : isKeypadVisible &&
                                      activeFieldId === "venta_clientName"
                                    ? theme.accentText
                                    : theme.isDarkMode
                                      ? theme.colors.icon
                                      : "#475569"
                              }
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                    </Pressable>

                    {!isWeb && selectedSorteo?.id && (
                      <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => setIsHeaderCollapsed(true)}
                        accessibilityLabel="Colapsar cabecera"
                      >
                        <MaterialIcons
                          name="expand-less"
                          size={22}
                          color={
                            theme.isDarkMode ? theme.colors.icon : "#475569"
                          }
                        />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}

              {/* EntryCard Dinámica según gameType */}
              {!selectedSoldTicket && selectedSorteo && (
                <>
                  {activeGameType === "TIEMPOS_V2" && (
                    <TiemposV2EntryCard
                      ref={entryCardRef}
                      selectedSorteo={selectedSorteo}
                      onAddPlay={handleAddPlay}
                      primaryColor={theme.primary}
                      disabled={isBusy}
                      isDrawClosed={isCurrentDrawClosed}
                      onFocusChange={handleEntryFocusChange}
                      isWeb={Platform.OS === "web"}
                      keypadVisible={keypadVisible}
                      onToggleKeypad={handleToggleKeypad}
                    />
                  )}

                  {activeGameType === "MONAZOS" && (
                    <MonazosEntryCard
                      ref={entryCardRef}
                      selectedSorteo={selectedSorteo}
                      onAddPlay={handleAddPlay}
                      primaryColor={theme.primary}
                      disabled={isBusy}
                      isDrawClosed={isCurrentDrawClosed}
                      onFocusChange={handleEntryFocusChange}
                      isWeb={Platform.OS === "web"}
                      keypadVisible={keypadVisible}
                      onToggleKeypad={handleToggleKeypad}
                    />
                  )}

                  {activeGameType === "LOTTO" && (
                    <LottoEntryCard
                      ref={entryCardRef}
                      selectedSorteo={selectedSorteo}
                      onAddPlay={handleAddPlay}
                      onOpenGridModal={(currentBalls, revancha) => {
                        setLottoGridInitialBalls(currentBalls || []);
                        setLottoGridRevancha(Boolean(revancha));
                        setLottoGridVisible(true);
                      }}
                      primaryColor={theme.primary}
                      disabled={isBusy}
                      isDrawClosed={isCurrentDrawClosed}
                      onFocusChange={handleEntryFocusChange}
                      isWeb={Platform.OS === "web"}
                      keypadVisible={keypadVisible}
                      onToggleKeypad={handleToggleKeypad}
                    />
                  )}
                </>
              )}

              {/* Mensaje cuando no hay sorteos disponibles o hay error de catálogo */}
              {!selectedSoldTicket && !selectedSorteo && (
                <View style={styles.catalogStatusContainer}>
                  {loadingCatalog ? (
                    <>
                      <ActivityIndicator size="large" color={theme.accentText} />
                      <Text style={styles.catalogStatusTitle}>
                        Cargando sorteos...
                      </Text>
                    </>
                  ) : (
                    <>
                      <MaterialIcons
                        name="error-outline"
                        size={48}
                        color={theme.isDarkMode ? "#F87171" : "#EF4444"}
                      />
                      <Text style={styles.catalogStatusTitle}>
                        Sin sorteos disponibles
                      </Text>
                      <Text style={styles.catalogStatusMessage}>
                        {catalogError ||
                          "El servidor no tiene sorteos creados o activos."}
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.catalogRetryBtn,
                          {
                            backgroundColor: theme.primary,
                            ...(theme.isDarkMode && {
                              borderWidth: 1,
                              borderColor: theme.colors.borderStrong,
                            }),
                          },
                        ]}
                        onPress={() => refreshCatalog && refreshCatalog(true)}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons
                          name="refresh"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text style={styles.catalogRetryBtnText}>Reintentar</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              )}
            </View>

            {/* Columna Derecha / Inferior: Tabla de Jugadas */}
            <View style={styles.listContainer}>
              <View style={styles.tableMetaBar}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Text style={styles.tableMetaTitle}>JUGADAS DEL TICKET</Text>
                  <View style={styles.tableCountBadge}>
                    <Text style={styles.tableCountText}>
                      {items.length} {items.length === 1 ? "jugada" : "jugadas"}
                      {selectedDrawIds.length > 1
                        ? ` × ${selectedDrawIds.length} sorteos`
                        : ""}
                    </Text>
                  </View>
                  {!isWeb && items.length > 0 && (
                    <Text style={styles.longPressHint}>
                      (Mantén para borrar)
                    </Text>
                  )}
                </View>

                {items.length > 0 && !selectedSoldTicket && (
                  <TouchableOpacity
                    onPress={() => {
                      entryCardRef.current?.blur?.();
                      setKeypadVisible(false);
                      setKeypadField(null);
                      setConfirmVaciarVisible(true);
                    }}
                  >
                    <Text style={styles.vaciarText}>Vaciar</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.tableCard}>
                <View
                  style={[
                    styles.tableHeaderRow,
                    {
                      backgroundColor: theme?.primary || "#1B8755",
                      borderBottomColor: theme.isDarkMode
                        ? theme.colors.headerBorder
                        : "rgba(255, 255, 255, 0.12)",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.colNumero,
                      isWideTable && styles.colNumeroWide,
                    ]}
                  >
                    <Text
                      style={[
                        styles.tableHeaderText,
                        { color: "#ffffff" },
                      ]}
                    >
                      Nº
                    </Text>
                  </View>
                  <View style={styles.colNormal}>
                    <Text
                      style={[
                        styles.tableHeaderText,
                        { color: "#ffffff" },
                      ]}
                    >
                      APUESTA
                    </Text>
                  </View>
                  <View style={styles.colReventado}>
                    <Text
                      style={[
                        styles.tableHeaderText,
                        { color: "#ffffff" },
                      ]}
                    >
                      EXTRAS
                    </Text>
                  </View>
                  <View style={styles.colSubtotal}>
                    <Text
                      style={[
                        styles.tableHeaderText,
                        { color: "#ffffff" },
                      ]}
                    >
                      SUBTOTAL
                    </Text>
                  </View>
                  {isWeb && <View style={styles.colActions} />}
                </View>

                <FlatList
                  data={items}
                  renderItem={renderItem}
                  keyExtractor={(item) => item.key}
                  style={{ flex: 1 }}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={
                    items.length === 0
                      ? { flexGrow: 1 }
                      : { flexGrow: 1, paddingBottom: 8 }
                  }
                  ListEmptyComponent={
                    <TouchableOpacity
                      activeOpacity={1}
                      onPress={() => {
                        entryCardRef.current?.blur?.();
                        setKeypadVisible(false);
                        setKeypadField(null);
                      }}
                      style={styles.emptyTableContainer}
                    >
                      <MaterialIcons
                        name="receipt-long"
                        size={38}
                        color={
                          theme.isDarkMode
                            ? theme.colors.borderStrong
                            : "#CBD5E1"
                        }
                      />
                      <Text style={styles.emptyTableTitle}>
                        Sin jugadas agregadas
                      </Text>
                      <Text style={styles.emptyTableSubtitle}>
                        Agregá jugadas desde el panel para cotizar este tiquete
                      </Text>
                    </TouchableOpacity>
                  }
                />
              </View>

              {/* Slot medido para anclar el teclado digital flotante exactamente al panel derecho en Web y Tablets */}
              {isWeb && isKeypadVisible && !selectedSoldTicket && !isCurrentDrawClosed && (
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

          {/* Slot medido en Móvil para anclar el teclado encima de la barra inferior de totales */}
          {!isWeb && isKeypadVisible && !selectedSoldTicket && !isCurrentDrawClosed && (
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

          {/* Barra Inferior de Totales */}
          <View
            style={[
              styles.totalBar,
              !isWeb &&
                isKeypadVisible &&
                !selectedSoldTicket &&
                !isCurrentDrawClosed && { marginTop: 2 },
            ]}
          >
            <View style={styles.totalBarInner}>
              <View style={styles.totalLeftIcons}>
                <TouchableOpacity
                  onPress={() => setRestringidosModalVisible(true)}
                  style={styles.iconButtonRestringidos}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Ver límites y restricciones"
                >
                  <MaterialIcons
                    name="warning"
                    size={22}
                    color={theme.accentText}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    fetchSoldTickets(null, null, true);
                    setDesgloseModalVisible(true);
                  }}
                  style={styles.iconButtonRestringidos}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Ver desglose de venta"
                >
                  <MaterialIcons
                    name="price-change"
                    size={22}
                    color={theme.accentText}
                  />
                </TouchableOpacity>

                {effectiveTotals.freePlayApplied > 0 && (
                  <View style={styles.freePlayDiscountPill}>
                    <MaterialIcons
                      name="local-activity"
                      size={13}
                      color={theme.isDarkMode ? "#4ADE80" : "#15803D"}
                    />
                    <Text style={styles.freePlayDiscountText}>
                      -₡{effectiveTotals.freePlayApplied.toLocaleString()}
                    </Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                ref={printTotalBtnRef}
                collapsable={false}
                disabled={!canPrintOrSave}
                onPress={handleSaveTicket}
                activeOpacity={0.82}
                accessibilityLabel="Guardar e imprimir tiquete"
                style={[
                  styles.printTotalButton,
                  {
                    backgroundColor: theme.primary,
                    opacity: canPrintOrSave ? 1 : 0.45,
                    ...(theme.isDarkMode && {
                      borderWidth: 1,
                      borderColor: theme.colors.borderStrong,
                    }),
                  },
                ]}
              >
                <MaterialIcons name="print" size={18} color="#FFFFFF" />
                <Text
                  style={styles.printTotalText}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.82}
                >
                  IMPRIMIR · ₡
                  {(effectiveTotals.freePlayApplied > 0
                    ? effectiveTotals.cashAmount
                    : effectiveTotals.amount
                  ).toLocaleString()}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      <Portal>
        {/* Modal Vista Previa e Impresión BLE / WhatsApp */}
        <PrintTicketV2Modal
          visible={dialogPrintVisible}
          paperSize={paperSize}
          title={
            isActivePrintTicketAnulado ? "TICKET ANULADO" : "TICKET DE VENTA"
          }
          onClose={() => {
            setDialogPrintVisible(false);
            setGenerateImage(false);
            setLoadedShare(false);
            isSharingRef.current = false;
            setWebviewHeight(140);
            setIframeHeight(140);
          }}
          onShare={
            isActivePrintTicketAnulado
              ? undefined
              : () => {
                  if (!html || generateImage || loadedShare) return;
                  if (
                    Platform.OS !== "web" &&
                    !printRenderArgsRef.current?.model
                  ) {
                    showSnackbar("No hay datos del ticket para compartir.", 3);
                    return;
                  }
                  isSharingRef.current = false;
                  setLoadedShare(true);
                  if (Platform.OS !== "web") {
                    setGenerateImage(true);
                  }
                }
          }
          onPrint={isActivePrintTicketAnulado ? undefined : handlePrintBLE}
          loadingShare={generateImage || loadedShare}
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
                    ? theme.colors.surfaceSubtle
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
                    borderColor: theme.isDarkMode
                      ? theme.colors.borderStrong
                      : "#CBD5E1",
                    borderRadius: 6,
                    overflow: "hidden",
                    backgroundColor: "#FFFFFF",
                  }}
                >
                  {Platform.OS === "web" ? (
                    <iframe
                      key={`ticket-iframe-${paperSize}-${activePrintTicket?.id || 0}`}
                      ref={iframeRef}
                      title="ticket-preview"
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
                      key={`ticket-webview-${paperSize}-${activePrintTicket?.id || 0}`}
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

              {/* WebView oculto para generar imagen en dispositivos móviles */}
              {Platform.OS !== "web" &&
                !isActivePrintTicketAnulado &&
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
                          "No se pudo generar la imagen del ticket.",
                          3,
                        );
                        setGenerateImage(false);
                        setLoadedShare(false);
                      }}
                      onMessage={async (event) => {
                        if (isSharingRef.current) return;
                        isSharingRef.current = true;
                        try {
                          const rawData = event.nativeEvent.data;
                          if (!rawData || typeof rawData !== "string") {
                            showSnackbar(
                              "Error: no se recibió imagen del ticket.",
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
                              "No se pudo generar la imagen del ticket.",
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
                          const path = `${FileSystem.documentDirectory}ticket_v2_${Date.now()}.png`;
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
                              dialogTitle: "Compartir ticket",
                            });
                          } else {
                            showSnackbar(
                              "La opción de compartir no está disponible en este dispositivo.",
                              3,
                            );
                          }
                        } catch (err) {
                          console.error("Error al compartir ticket:", err);
                          showSnackbar(
                            "Error al compartir la imagen del ticket.",
                            3,
                          );
                        } finally {
                          isSharingRef.current = false;
                          setGenerateImage(false);
                          setLoadedShare(false);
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

        {/* Selector de Sorteo V2 */}
        <SorteoSelectorV2Modal
          visible={sorteoModalVisible}
          onClose={() => setSorteoModalVisible(false)}
          sorteos={sorteos}
          selectedSorteo={selectedSorteo}
          selectedDrawIds={selectedDrawIds}
          selectedDate={fecha}
          onSelectSorteo={(sorteo, chosenDrawIds, chosenDraws) => {
            handleSelectSorteoFromModal(sorteo, chosenDrawIds, chosenDraws);
            if (isStepPending("gallo_tapado_v2_tour")) {
              setTimeout(() => {
                updateGalloTourStep(1);
              }, 450);
            }
          }}
          onSelectDrawIds={setSelectedDrawIds}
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
          onSelectDrawIds={(ids) => {
            setSelectedDrawIds(ids);
          }}
          primaryColor={theme.primary}
          draws={dayDraws}
        />

        {/* Selector de Fecha Nativo (Android / iOS) */}
        {Platform.OS !== "web" && (
          <DatePickerNativeModal
            visible={showDatePicker}
            value={fecha}
            onClose={() => setShowDatePicker(false)}
            onChange={(newDate) => {
              if (newDate) {
                setSoldTickets([]);
                setFecha(newDate);
                mFechaSeleccionada.setFecha(newDate);
              }
            }}
          />
        )}

        {/* Categorías Predeterminadas / Jugadas Rápidas V2 */}
        <CategoriasPredeterminadasV2Modal
          visible={categoriasModalVisible}
          onClose={() => {
            setCategoriasModalVisible(false);
            if (galloTourStepRef.current > 0) {
              handleDismissGalloTour();
            }
          }}
          selectedSorteo={selectedSorteo}
          onAddBatchPlays={(playsArray) => handleAddPlay(playsArray)}
          categoriaDropdownRef={categoriaDropdownRef}
          galloTapadoOptionRef={galloTapadoOptionRef}
          galloCountSelectorRef={galloCountSelectorRef}
          forceDropdownOpen={tourDropdownOpen}
          forceSelectCategory={tourSelectCategory}
          onOpenDropdownFromTour={
            isStepPending("gallo_tapado_v2_tour") && galloTourStep === 2
              ? handleGalloStep2To3
              : undefined
          }
          onSelectGalloFromTour={
            isStepPending("gallo_tapado_v2_tour") && galloTourStep === 3
              ? handleGalloStep3To4
              : undefined
          }
        />

        {/* Tiquetes Vendidos V2 */}
        <TiemposVendidosV2Modal
          visible={vendidosModalVisible}
          onClose={() => setVendidosModalVisible(false)}
          tickets={soldTickets}
          loading={isTicketsLoading}
          selectedTicket={selectedSoldTicket}
          selectedSorteo={selectedSorteo}
          selectedDraw={activeSelectedDraw}
          onSelectTicket={(t) => openTicketPreview(t, true)}
          onCopyTicketPlays={handleCopyTicketPlays}
          onVoidTicket={handleVoidTicket}
          onReprintTicket={(t) => openTicketPreview(t, true)}
        />

        {/* Desglose de Venta V2 */}
        <DesgloseVentaV2Modal
          visible={desgloseModalVisible}
          onClose={() => setDesgloseModalVisible(false)}
          tickets={soldTickets}
          selectedSorteo={selectedSorteo}
          selectedDraw={activeSelectedDraw}
          apiCall={apiCall}
          onHydrateTickets={handleHydrateTickets}
        />

        {/* Restringidos y Límites V2 */}
        <RestringidosV2Modal
          visible={restringidosModalVisible}
          onClose={() => setRestringidosModalVisible(false)}
          selectedSorteo={selectedSorteo}
          drawId={selectedDrawIds[0] || activeSelectedDraw?.id || null}
          draw={activeSelectedDraw}
          onSelectNumero={(num) => {
            if (isCurrentDrawClosed) {
              showSnackbar(
                "El sorteo o edición seleccionado se encuentra cerrado.",
                3,
              );
              return;
            }
            if (
              activeGameType === "TIEMPOS_V2" &&
              entryCardRef.current?.setNumero
            ) {
              entryCardRef.current.setNumero(num);
            }
          }}
        />

        {/* Aviso de Límite de Venta Superado V2 */}
        <RestringidoAvisoV2Modal
          visible={restringidoAvisoVisible}
          onClose={handleAcceptRemoveViolations}
          onAcceptRemove={handleAcceptRemoveViolations}
          onAcceptAvailable={handleAcceptAvailableViolations}
          violations={activeViolations}
          canAcceptAvailable={violationResolutionPlan.canAcceptAvailable}
          availableActionLabel={violationResolutionPlan.availableActionLabel}
          hasZeroAvailableInMixed={
            violationResolutionPlan.hasZeroAvailableInMixed
          }
        />

        {/* Grilla 00-40 de Lotto V2 */}
        <LottoGridV2Modal
          visible={lottoGridVisible}
          onClose={() => setLottoGridVisible(false)}
          selectedSorteo={selectedSorteo}
          initialSelectedBalls={lottoGridInitialBalls}
          revanchaEnabled={lottoGridRevancha}
          onConfirmSelection={(playObj) => handleAddPlay(playObj)}
          onQuickGalloTapado={(count, revancha) => {
            const lottoBet = (selectedSorteo?.betTypes || []).find(
              (b) => b.code === "REGULAR" || b.code === "LOTTO",
            );
            const revExtra = (lottoBet?.extras || []).find(
              (e) => e.code === "REVANCHA",
            );
            const basePrice = Number(lottoBet?.price ?? 600);
            const revPrice = Number(revExtra?.price ?? 400);
            const lottoBetCode = lottoBet?.code || "REGULAR";
            const batch = [];
            for (let i = 0; i < count; i++) {
              batch.push({
                betType: lottoBetCode,
                amount: basePrice,
                revancha: Boolean(revancha && revExtra),
                revanchaAmount: revancha && revExtra ? revPrice : 0,
                galloTapado: true,
              });
            }
            handleAddPlay(batch);
          }}
        />

        {/* Modal de Créditos de Jugada Gratis (JG) */}
        <FreePlaysV2Modal
          visible={freePlaysModalVisible}
          onClose={() => setFreePlaysModalVisible(false)}
          selectedSorteo={selectedSorteo}
          selectedFreePlay={selectedFreePlay}
          onSelectFreePlay={(fp) => setSelectedFreePlay(fp)}
        />

        {/* Confirmación eliminar una jugada */}
        <ConfirmModal
          visible={confirmVisible}
          onClose={() => setConfirmVisible(false)}
          title="CONFIRMAR ELIMINACIÓN"
          message={`¿Eliminar la jugada ${
            itemAEliminar?.galloTapado
              ? "Gallo Tapado"
              : itemAEliminar?.selection || ""
          }?`}
          confirmText="ELIMINAR"
          onConfirm={() => handleRemoveItem(itemAEliminar)}
          position="bottom"
          icon="delete"
        />

        {/* Confirmación vaciar tiquete */}
        <ConfirmModal
          visible={confirmVaciarVisible}
          onClose={() => setConfirmVaciarVisible(false)}
          title="CONFIRMAR ELIMINACIÓN"
          message="¿Eliminar todas las jugadas del tiquete?"
          confirmText="VACIAR"
          onConfirm={() => {
            itemsQueueRef.current = [];
            setItems([]);
            setQuoteTotals({
              linesCount: 0,
              amount: 0,
              freePlayApplied: 0,
              cashAmount: 0,
            });
            setConfirmVaciarVisible(false);
          }}
          position="top"
          icon="delete-outline"
        />

        {/* Modal de Alerta: Jugadas No Soportadas */}
        <ConfirmModal
          visible={incompatibleModalVisible}
          onClose={() => setIncompatibleModalVisible(false)}
          title="JUGADAS NO SOPORTADAS"
          message={incompatibleModalMessage}
          confirmText="ENTENDIDO"
          cancelText="CERRAR"
          onConfirm={() => setIncompatibleModalVisible(false)}
          confirmColor="#D97706"
          icon="warning"
          position="top"
        />

        {/* Modal Pre-cargar Tiquete V2 */}
        <PreCargarV2Modal
          visible={precargarModalVisible}
          onClose={() => setPrecargarModalVisible(false)}
          onPreCargar={handlePreCargarTicket}
          loading={isPrecargando}
        />

        {/* Modal Revisión de Jugadas Capturadas desde Burbuja Flotante / OCR (respaldo si no detecta automáticamente) */}
        <ScreenCaptureImportV2Modal
          visible={screenCaptureModalVisible}
          capturePayload={pendingCapture}
          selectedSorteo={selectedSorteo}
          isDrawClosed={isCurrentDrawClosed}
          onClose={dismissPendingCapture}
          onRequestOcrScan={requestOcrScan}
          onConfirmPlays={(capturedPlays, clientHint) => {
            if (clientHint && !clientNameRef.current) {
              updateClientName(clientHint);
            }
            handleAddPlay(capturedPlays);
            showSnackbar(
              `Se agregaron ${capturedPlays.length} jugada${
                capturedPlays.length === 1 ? "" : "s"
              } al tiquete.`,
              1,
            );
          }}
        />

        {/* Overlay de carga mientras /api/ai/extract-numbers procesa la captura OCR */}
        {isExtractingScreenCapture && (
          <View
            pointerEvents="auto"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(0, 0, 0, 0.42)",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
            }}
          >
            <View
              style={{
                backgroundColor: theme.colors.surface,
                borderRadius: 14,
                paddingHorizontal: 22,
                paddingVertical: 18,
                alignItems: "center",
                gap: 10,
                borderWidth: 1,
                borderColor: theme.colors.border,
                elevation: 8,
              }}
            >
              <ActivityIndicator
                size="large"
                color={theme.isDarkMode ? theme.accentText : theme.primary}
              />
              <Text
                style={{
                  color: theme.colors.text,
                  fontSize: 14,
                  fontWeight: "700",
                }}
              >
                Extrayendo jugadas...
              </Text>
            </View>
          </View>
        )}

        {/* Modal Destino al Copiar / Precargar Tiquete V2 (Sorteo, Fecha <= Hoy, Edición) */}
        <CopiarTiqueteV2Modal
          visible={copyTargetModalVisible}
          onClose={() => {
            setCopyTargetModalVisible(false);
            setPendingCopyTicketInfo(null);
          }}
          ticketInfo={pendingCopyTicketInfo}
          sorteos={sorteos}
          initialSorteo={selectedSorteo}
          initialDate={fecha}
          initialDrawIds={selectedDrawIds}
          onConfirmCopy={handleConfirmCopyTicket}
        />
      </Portal>

      {/* Showcase Multi-Step V2: Paso 1 - Botón Jugadas Rápidas en Header */}
      <ShowcaseSpotlight
        visible={isStepPending("gallo_tapado_v2_tour") && galloTourStep === 1}
        targetRef={jugadasRapidasBtnRef}
        usePortal={true}
        step={1}
        totalSteps={4}
        theme={theme}
        badgeText="GALLO TAPADO"
        title="Jugadas Rápidas"
        description="Toca el botón de Jugadas Rápidas (⚡) en la cabecera para abrir las categorías y opciones especiales."
        primaryButtonText="Siguiente"
        onPrimaryAction={handleGalloStep1To2}
        onTargetPress={handleGalloStep1To2}
        onDismiss={handleDismissGalloTour}
      />

      {/* Showcase Multi-Step V2: Paso 2 - Dropdown Selecciona Categoría */}
      <ShowcaseSpotlight
        visible={
          isStepPending("gallo_tapado_v2_tour") &&
          galloTourStep === 2 &&
          categoriasModalVisible
        }
        targetRef={categoriaDropdownRef}
        usePortal={true}
        step={2}
        totalSteps={4}
        theme={theme}
        badgeText="GALLO TAPADO"
        title="Selecciona Categoría"
        description="Toca el selector para desplegar las categorías y jugadas automáticas disponibles."
        primaryButtonText="Siguiente"
        onPrimaryAction={handleGalloStep2To3}
        onTargetPress={handleGalloStep2To3}
        onDismiss={handleDismissGalloTour}
      />

      {/* Showcase Multi-Step V2: Paso 3 - Novedad: Gallos Tapados */}
      <ShowcaseSpotlight
        visible={
          isStepPending("gallo_tapado_v2_tour") &&
          galloTourStep === 3 &&
          categoriasModalVisible
        }
        targetRef={galloTapadoOptionRef}
        usePortal={true}
        step={3}
        totalSteps={4}
        theme={theme}
        badgeText="NOVEDAD: GALLOS TAPADOS"
        title="¡Nueva opción: Gallos Tapados!"
        description="Esta opción te permite generar automáticamente jugadas con números sorpresa al azar sin tener que digitarlos manualmente."
        primaryButtonText="Siguiente"
        onPrimaryAction={handleGalloStep3To4}
        onTargetPress={handleGalloStep3To4}
        onDismiss={handleDismissGalloTour}
      />

      {/* Showcase Multi-Step V2: Paso 4 - Cantidad de Gallos Tapados */}
      <ShowcaseSpotlight
        visible={
          isStepPending("gallo_tapado_v2_tour") &&
          galloTourStep === 4 &&
          categoriasModalVisible
        }
        targetRef={galloCountSelectorRef}
        usePortal={true}
        step={4}
        totalSteps={4}
        theme={theme}
        badgeText="CANTIDAD DE JUGADAS"
        title="Cantidad de Gallos Tapados"
        description="Elige cuántos números sorpresa deseas generar (1, 3, 5 o 10 jugadas). Al presionar 'Aplicar', se agregarán al carrito con su monto."
        primaryButtonText="¡Entendido!"
        onPrimaryAction={handleFinishGalloTour}
        onTargetPress={handleFinishGalloTour}
        onDismiss={handleDismissGalloTour}
      />

      {/* Showcase V2: Nueva ubicación del botón Imprimir */}
      <ShowcaseSpotlight
        visible={
          printShowcaseVisible && isStepPending("venta_v2_print_button")
        }
        targetRef={printTotalBtnRef}
        usePortal={true}
        theme={theme}
        badgeText="NUEVA UBICACIÓN"
        title="Botón Imprimir en la barra inferior"
        description="Ahora el botón de Imprimir está aquí abajo integrado con el total del tiquete para un acceso más rápido. Mantiene exactamente la misma función de guardar e imprimir."
        primaryButtonText="¡Entendido!"
        onPrimaryAction={handleFinishPrintShowcase}
        onTargetPress={handleFinishPrintShowcase}
        onDismiss={handleFinishPrintShowcase}
      />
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
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
  },
  headerIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIconBtn: {
    paddingHorizontal: 3,
    paddingVertical: 4,
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  headerCountBadge: {
    position: "absolute",
    top: -2,
    right: -4,
    backgroundColor: "rgb(27, 135, 85)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.85)",
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  headerVoidedCountBadge: {
    position: "absolute",
    bottom: -2,
    right: -4,
    backgroundColor: "#EF4444",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.85)",
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCountBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
  },
  jgHeaderBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  jgHeaderBadgeActive: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FCD34D",
  },
  jgHeaderBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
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
  summaryClientWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    minWidth: 0,
  },
  summaryClientText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
    flexShrink: 1,
  },
  summaryClientPlaceholder: {
    color: "#94A3B8",
    fontWeight: "500",
  },
  summaryEditBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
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
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  countdownBadgeClosed: {
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  countdownBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#B45309",
  },
  countdownBadgeTextClosed: {
    color: "#DC2626",
  },
  drawSubLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 1,
  },
  jackpotBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 8,
  },
  jackpotText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#B45309",
  },
  clientInput: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 13,
    color: "#0F172A",
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  clientClearBtn: {
    position: "absolute",
    right: 8,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 2,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  listContainer: {
    flex: 1,
    minHeight: 0,
  },
  tableMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  vaciarText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#EF4444",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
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
  tableHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingVertical: 6,
    paddingHorizontal: 6,
    minHeight: 46,
    backgroundColor: "#ffffff",
  },
  tableRowAlt: {
    backgroundColor: "#FAFAFA",
  },
  colNumero: {
    width: 58,
    alignItems: "center",
    justifyContent: "center",
  },
  colNumeroWide: {
    width: 104,
    alignItems: "flex-start",
    paddingLeft: 2,
  },
  colNormal: {
    flex: 1,
    alignItems: "flex-end",
    paddingRight: 6,
  },
  colReventado: {
    flex: 1.15,
    alignItems: "flex-end",
    paddingRight: 6,
  },
  colSubtotal: {
    flex: 1.1,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingRight: 4,
  },
  colActions: {
    width: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  numeroBadge: {
    minWidth: 32,
    height: 30,
    paddingHorizontal: 6,
    borderRadius: 7,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
    elevation: 1,
  },
  numeroBadgeWide: {
    width: "auto",
    paddingHorizontal: 6,
    minWidth: 42,
  },
  numeroBadgeGallo: {
    backgroundColor: "#0F172A",
  },
  numeroBadgeText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },
  numeroBadgeTextWide: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
  longPressHint: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "600",
    marginLeft: 4,
  },
  cellNormalText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  cellBetTypeSub: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
    marginTop: 2,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  extrasColStack: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "flex-end",
    gap: 8,
  },
  extraCellItem: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  extraSubRev: {
    color: "#DC2626",
    textTransform: "none",
  },
  extraSubMega: {
    color: "#7C3AED",
    textTransform: "none",
  },
  extraSubMulti: {
    color: "#2563EB",
    textTransform: "none",
  },
  extraSubRevancha: {
    color: "#166534",
    textTransform: "none",
  },
  extrasPillsStack: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 3,
  },
  pillReventado: {
    backgroundColor: "#E6F4EA",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  pillReventadoText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#1B8755",
  },
  pillMega: {
    backgroundColor: "#F3E8FF",
    borderColor: "#DDD6FE",
  },
  pillMegaText: {
    color: "#6D28D9",
  },
  pillMulti: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  pillMultiText: {
    color: "#1D4ED8",
  },
  cellEmptyText: {
    fontSize: 13,
    color: "#94A3B8",
    fontWeight: "500",
  },
  cellSubtotalText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  deleteButton: {
    padding: 4,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
    borderRadius: 4,
  },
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
  },
  dockedKeypadContainer: {
    width: "100%",
    marginTop: 6,
    marginBottom: 4,
  },
  dockedKeypadRightContainer: {
    width: "100%",
    marginTop: 8,
  },
  totalBar: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
  totalBarInner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    width: "100%",
  },
  totalLeftIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  iconButtonRestringidos: {
    width: 27,
    height: 27,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  freePlayDiscountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#DCFCE7",
    borderWidth: 1,
    borderColor: "#86EFAC",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  freePlayDiscountText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#15803D",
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
  catalogStatusContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  catalogStatusTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
    marginTop: 10,
    marginBottom: 6,
    textAlign: "center",
  },
  catalogStatusMessage: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  catalogRetryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  catalogRetryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
