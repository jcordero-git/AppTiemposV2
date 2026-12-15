import React, { useCallback, useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  FlatList,
  useWindowDimensions,
  Alert,
  Platform,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Keyboard,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from "react-native";
import { Provider, Portal, Dialog, Button } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import {
  subMonths,
  addDays,
  subDays,
  format,
  startOfWeek,
  startOfMonth,
} from "date-fns";
import { es } from "date-fns/locale";
import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";
import HistorialResumenModal from "../components/HistorialResumenModal";
import HistorialTicketsPremiadosModal from "../components/HistorialTicketsPremiadosModal";
import Constants from "expo-constants";

import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import mDraws from "../models/mDraws";
import mBanking from "../models/mBanking";
import { convertNumero, toFloat } from "../utils/numeroUtils";
import { useSnackbar } from "../context/SnackbarContext";
import {
  getInternetDate,
  toLocalMidnight,
  formatDate,
  formatHourStr,
} from "../utils/datetimeUtils";

let crashlytics;
if (Platform.OS !== "web") {
  crashlytics = require("@react-native-firebase/crashlytics").default;
}

// Helper para banderas y países de sorteos
const getCountryInfo = (name = "") => {
  const lower = name.toLowerCase();
  if (
    lower.includes("tica") ||
    lower.includes("nuevos") ||
    lower.includes("monazos")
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

export default function HistorialScreen({ navigation }) {
  const { showSnackbar, showConfirm } = useSnackbar();
  const { userData, logout } = useAuth();
  const { theme } = useTheme();

  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const isMediumScreen = width >= 768;

  // Estados de fechas (Por defecto: Mes actual)
  const [apiDesde] = useState(subMonths(getInternetDate(), 2));
  const [fechaDesde, setfechaDesde] = useState(
    toLocalMidnight(startOfMonth(getInternetDate())),
  );
  const [fechaHasta, setfechaHasta] = useState(
    toLocalMidnight(getInternetDate()),
  );
  const [activePreset, setActivePreset] = useState("mes"); // "hoy" | "semana" | "mes" | "custom"
  const [showCustomDates, setShowCustomDates] = useState(false);

  const [showPickerDesde, setShowPickerDesde] = useState(false);
  const [showPickerHasta, setShowPickerHasta] = useState(false);

  // Estados de datos
  const [allItems, setAllItems] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  // Totales
  const [ventaTotalFloat, setVentaTotalFloat] = useState(0);
  const [comisionTotalFloat, setcomisionTotalFloat] = useState(0);
  const [premiosTotalFloat, setpremiosTotalFloat] = useState(0);
  const [total, setTotal] = useState(0);

  // Modales
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogTicketsPremiadosVisible, setDialogTicketsPremiadosVisible] =
    useState(false);
  const [tiemposPremiados, setTiemposPremiados] = useState([]);
  const [ticketFilterTab, setTicketFilterTab] = useState("todos"); // "todos" | "pendientes" | "pagados"
  const [searchTicketId, setSearchTicketId] = useState("");
  const [currentDrawTitle, setCurrentDrawTitle] = useState("");

  useEffect(() => {
    if (Platform.OS !== "web" && crashlytics) {
      crashlytics().setAttributes({ screen: "historial_v2" });
      crashlytics().log("📌 Entrando a pantalla historial v2");
    }
  }, [userData, backend_url]);

  // Selección de presets rápidos
  const handleSelectPreset = (preset) => {
    setActivePreset(preset);
    const hoy = getInternetDate();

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

  // Carga de Draws & Banking desde Backend
  const fetchDraws = useCallback(async () => {
    if (!userData?.id || !backend_url) return false;
    const hoy = new Date();
    const desde = formatDate(apiDesde, "yyyy-MM-dd");
    const hasta = formatDate(addDays(hoy, 1), "yyyy-MM-dd");

    try {
      // 1. Obtener categorías para conocer la hora límite de cada sorteo
      const categoryMap = {};
      try {
        const catRes = await fetch(
          `${backend_url}/api/drawCategory/user/${userData.id}`,
        );
        if (catRes.ok) {
          const cats = await catRes.json();
          if (Array.isArray(cats)) {
            cats.forEach((c) => {
              if (c.id && c.limitTime) {
                categoryMap[c.id] = formatHourStr(c.limitTime);
              }
            });
          }
        }
      } catch (e) {
        console.warn("No se pudieron cargar categorías para hora límite:", e);
      }

      // 2. Obtener Draws y Banking
      const drawsResponse = await fetch(
        `${backend_url}/api/draw/consolidated/${desde}/${hasta}?userId=${userData.id}`,
      );
      const dataDraws = await drawsResponse.json();

      let draws_history = [];
      if (Array.isArray(dataDraws)) {
        draws_history = dataDraws.map((drawData) => new mDraws(drawData));
      }

      const bankingResponse = await fetch(
        `${backend_url}/api/banking/byUser/${userData.id}/${desde}/${hasta}`,
      );
      const dataBanking = await bankingResponse.json();

      let banking_history = [];
      if (Array.isArray(dataBanking)) {
        banking_history = dataBanking.map(
          (bankingData) => new mBanking(bankingData),
        );
      }

      const history_history = [];

      for (const draw of draws_history) {
        if (draw.consolidated && draw.priceNumber != null) {
          const limitHour =
            categoryMap[draw.idDrawCategory] ||
            format(new Date(draw.date), "hh:mm a", {
              locale: es,
            }).toUpperCase();

          history_history.push({
            id: draw.id,
            isDraw: true,
            description: draw.name,
            date: draw.consolidatedDate,
            drawDate: draw.date,
            limitHour,
            amount: toFloat(draw.getTotalDraw()) || 0,
            price: toFloat(draw.price) || 0,
            priceNumber: draw.priceNumber,
            subTotal: 0,
            cancelDebt: false,
            sellerPercent: toFloat(draw.sellerPercent) || 0,
            revAmount: toFloat(draw.getTotalRevDraw()) || 0,
            revPrice: toFloat(draw.revPrice) || 0,
            revSellerPercent: toFloat(draw.revSellerPercent) || 0,
            isPrizeRev: draw.isPrizeRev,
          });
        }
      }

      for (const banking of banking_history) {
        history_history.push({
          id: banking.id,
          isDraw: false,
          description: banking.description,
          date: banking.date,
          amount: toFloat(banking.amount) || 0,
          price: 0,
          priceNumber: 0,
          subTotal: 0,
          cancelDebt: banking.cancelDebt,
          sellerPercent: 0,
          revAmount: 0,
          revPrice: 0,
          revSellerPercent: 0,
          isPrizeRev: false,
        });
      }

      history_history.sort((a, b) => new Date(a.date) - new Date(b.date));

      let ventaTotal = 0;
      let premiosTotal = 0;
      let comisionTotal = 0;
      let totalAcumulado = 0;
      let acumulado = 0;

      for (const history of history_history) {
        if (!history.cancelDebt) {
          const amount = Number(history.amount) || 0;
          const revAmount = Number(history.revAmount) || 0;
          const price = Number(history.price) || 0;
          const revPrice = Number(history.revPrice) || 0;
          const sellerPercent = Number(history.sellerPercent) || 0;
          const revSellerPercent = Number(history.revSellerPercent) || 0;

          if (history.isDraw) {
            const comision =
              amount * (sellerPercent / 100) +
              revAmount * (revSellerPercent / 100);

            const subtotal = amount + revAmount - comision - price - revPrice;

            history.comision = comision;
            history.subTotal = subtotal;

            ventaTotal += amount + revAmount;
            premiosTotal += price + revPrice;
            comisionTotal += comision;
            totalAcumulado += subtotal;
          } else {
            const subtotal = amount + revAmount;
            history.subTotal = subtotal;
            totalAcumulado += subtotal;
          }

          acumulado += history.subTotal;
          history.acumulado = acumulado;
        } else {
          history.subTotal = 0;
          acumulado = 0;
          totalAcumulado = 0;
        }
      }

      setVentaTotalFloat(ventaTotal);
      setpremiosTotalFloat(premiosTotal);
      setcomisionTotalFloat(comisionTotal);
      setTotal(Number(totalAcumulado) || 0);
      setAllItems([...history_history].reverse());

      return true;
    } catch (error) {
      console.error("Error al obtener datos del historial:", error);
      Alert.alert("Error", "No se pudieron cargar los datos del historial.");
      return false;
    }
  }, [apiDesde, backend_url, userData?.id]);

  const actualizaHistorial = useCallback(async () => {
    if (!fechaDesde || !fechaHasta || !userData?.id) return;
    try {
      setLoading(true);
      const ok = await fetchDraws();
      if (!ok) {
        showSnackbar("Error al actualizar el historial.", 3);
      }
    } catch (err) {
      console.error(err);
      showSnackbar("Error al actualizar el historial.", 3);
    } finally {
      setLoading(false);
    }
  }, [fechaDesde, fechaHasta, userData?.id, fetchDraws, showSnackbar]);

  // Actualizar en el foco
  useFocusEffect(
    useCallback(() => {
      actualizaHistorial();
    }, [actualizaHistorial]),
  );

  // Filtrado de elementos por rango de fechas
  useEffect(() => {
    if (allItems.length > 0) {
      const fechaDesdeLocal = toLocalMidnight(fechaDesde);
      const fechaHastaLocal = toLocalMidnight(fechaHasta);

      const filtered = allItems.filter((item) => {
        const itemDate = toLocalMidnight(new Date(item.date));
        return itemDate >= fechaDesdeLocal && itemDate <= fechaHastaLocal;
      });
      setItems(filtered);
    } else {
      setItems([]);
    }
  }, [allItems, fechaDesde, fechaHasta]);

  // Recálculo de totales del periodo filtrado
  useEffect(() => {
    let ventaPeriodo = 0;
    let premiosPeriodo = 0;
    let comisionPeriodo = 0;

    for (const history of items) {
      if (!history.cancelDebt && history.isDraw) {
        const amount = Number(history.amount) || 0;
        const revAmount = Number(history.revAmount) || 0;
        const price = Number(history.price) || 0;
        const revPrice = Number(history.revPrice) || 0;
        const sellerPercent = Number(history.sellerPercent) || 0;
        const revSellerPercent = Number(history.revSellerPercent) || 0;

        const comision =
          amount * (sellerPercent / 100) + revAmount * (revSellerPercent / 100);

        ventaPeriodo += amount + revAmount;
        premiosPeriodo += price + revPrice;
        comisionPeriodo += comision;
      }
    }

    setVentaTotalFloat(ventaPeriodo);
    setpremiosTotalFloat(premiosPeriodo);
    setcomisionTotalFloat(comisionPeriodo);
  }, [items]);

  // Configuración del Header de Navegación
  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: "HISTORIAL",
      headerStyle: { backgroundColor: theme.primary },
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
  }, [navigation, theme, actualizaHistorial]);

  // Consulta y cobro de tickets premiados
  const fetchTiemposPremiados = async (drawCategoryId) => {
    try {
      setLoading(true);
      if (!drawCategoryId) {
        setTiemposPremiados([]);
        return;
      }
      const apkVersion =
        Constants.manifest?.version || Constants.expoConfig?.version;
      const response = await fetch(
        `${backend_url}/api/ticketPrize/draw/${drawCategoryId}?token=${userData.token}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "jj-apk-version": apkVersion,
          },
        },
      );

      if (response.status === 403) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        logout();
        setTiemposPremiados([]);
        return;
      }

      if (response.status !== 200) {
        showSnackbar("⚠️ Error al obtener tickets premiados", 3);
        setTiemposPremiados([]);
        return;
      }

      const data = await response.json();
      const sorted = (data?.data || []).sort((a, b) => b.ticketId - a.ticketId);
      setTiemposPremiados(sorted);
    } catch (err) {
      console.error(err);
      setTiemposPremiados([]);
    } finally {
      setLoading(false);
    }
  };

  const openTicketsModal = (item) => {
    Keyboard.dismiss();
    setCurrentDrawTitle(item.description || "Sorteo");
    fetchTiemposPremiados(item.id);
    setDialogTicketsPremiadosVisible(true);
  };

  const markTicketAsPaid = async (ticket) => {
    try {
      const updatedTicket = {
        ...ticket,
        isPaid: true,
        paymentMethod: "Efectivo",
      };

      const response = await fetch(
        `${backend_url}/api/ticketPrize/${ticket.id}?token=${userData.token}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedTicket),
        },
      );

      if (response.status !== 200) {
        showSnackbar("⚠️ Error al marcar como pagado", 3);
        return;
      }

      showSnackbar("✅ Ticket marcado como pagado", 1);
      await fetchTiemposPremiados(ticket.drawId);
    } catch (error) {
      console.error("Error al actualizar ticket:", error);
      showSnackbar("⚠️ Error de conexión al pagar ticket", 3);
    }
  };

  // Filtrado de tickets premiados en el modal
  const filteredTickets = useMemo(() => {
    let result = tiemposPremiados;

    if (ticketFilterTab === "pendientes") {
      result = result.filter((t) => !t.isPaid);
    } else if (ticketFilterTab === "pagados") {
      result = result.filter((t) => t.isPaid);
    }

    if (searchTicketId.trim()) {
      const q = searchTicketId.toLowerCase().trim();
      result = result.filter(
        (t) =>
          t.ticketId?.toString().includes(q) ||
          t.ticket?.clientName?.toLowerCase().includes(q),
      );
    }

    return result;
  }, [tiemposPremiados, ticketFilterTab, searchTicketId]);

  const countPagados = useMemo(
    () => tiemposPremiados.filter((t) => t.isPaid).length,
    [tiemposPremiados],
  );
  const countPendientes = useMemo(
    () => tiemposPremiados.filter((t) => !t.isPaid).length,
    [tiemposPremiados],
  );

  // Render Item unificado (Sorteos y Movimientos con la misma estructura)
  const renderItem = ({ item }) => {
    const isDraw = item.isDraw;
    const countryInfo = isDraw ? getCountryInfo(item.description) : null;
    const accentColor = isDraw ? countryInfo.color || theme.primary : "#0284C7";

    const mainAmount = isDraw ? Number(item.subTotal) : Number(item.amount);
    const mainPositive = mainAmount >= 0;
    const mainLabel = isDraw ? "SUBTOTAL" : "MONTO";

    const totalVentaSorteo = isDraw ? Number(item.amount + item.revAmount) : 0;
    const totalPremiosSorteo = isDraw ? Number(item.price + item.revPrice) : 0;

    return (
      <View style={[styles.itemRowCard, { borderLeftColor: accentColor }]}>
        <View style={styles.itemMainRow}>
          {/* Icono */}
          <View
            style={[styles.itemIconBox, { backgroundColor: accentColor + "1A" }]}
          >
            <MaterialIcons
              name={isDraw ? "confirmation-number" : "account-balance"}
              size={18}
              color={accentColor}
            />
          </View>

          {/* Título y fecha */}
          <View style={styles.itemInfoCol}>
            <View style={styles.itemTitleRow}>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {item.description}
              </Text>
              {isDraw && (
                <View
                  style={[
                    styles.winnerBadge,
                    {
                      backgroundColor: item.isPrizeRev ? "#DC2626" : "#0F172A",
                    },
                  ]}
                >
                  <Text style={styles.winnerBadgeText}>
                    #{convertNumero(parseInt(`${item.priceNumber}`))}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.itemSubtitle}>
              {isDraw
                ? `${format(new Date(item.date), "dd/MM/yyyy", { locale: es })} • ${item.limitHour || "00:00"}`
                : format(new Date(item.date), "dd/MM/yyyy • hh:mm a", {
                    locale: es,
                  })}
            </Text>
            {!isDraw && item.cancelDebt && (
              <View style={styles.cancelDebtBadge}>
                <Text style={styles.cancelDebtText}>CUENTA LIQUIDADA</Text>
              </View>
            )}
          </View>

          {/* Monto principal + Acumulado (alineados a la derecha) */}
          <View style={styles.itemAmountCol}>
            <Text style={styles.metricCellLabel}>{mainLabel}</Text>
            <Text
              style={[
                styles.itemMainAmount,
                { color: mainPositive ? "#16A34A" : "#DC2626" },
              ]}
            >
              {!isDraw && mainPositive ? "+" : ""}
              {formatCurrency(mainAmount)}
            </Text>
            <Text style={styles.acumuladoInline}>
              Acum. {formatCurrency(item.acumulado)}
            </Text>
          </View>
        </View>

        {/* Franja inferior para métricas del sorteo */}
        {isDraw && (
          <View style={styles.drawMetricsStrip}>
            <View style={styles.metricCell}>
              <Text style={styles.metricCellLabel}>VENTA</Text>
              <Text style={styles.metricCellValue} numberOfLines={1}>
                {formatCurrency(totalVentaSorteo)}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricCellLabel}>COMISIÓN</Text>
              <Text style={styles.metricCellValue} numberOfLines={1}>
                {formatCurrency(item.comision)}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricCellLabel}>PREMIOS</Text>
              <Text
                style={[
                  styles.metricCellValue,
                  { color: totalPremiosSorteo > 0 ? "#DC2626" : "#475569" },
                ]}
                numberOfLines={1}
              >
                {formatCurrency(totalPremiosSorteo)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.btnPremiadosCompact}
              onPress={() => openTicketsModal(item)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="receipt" size={15} color={theme.primary} />
              <Text style={[styles.btnPremiadosText, { color: theme.primary }]}>
                Premiados
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const balancePeriodo =
    ventaTotalFloat - comisionTotalFloat - premiosTotalFloat;

  return (
    <Provider>
      <View style={styles.container}>
        {loading && (
          <TouchableWithoutFeedback onPress={() => {}}>
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          </TouchableWithoutFeedback>
        )}

        {/* Contenedor Principal (2 paneles en Web Grande igual que Venta 2) */}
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
                  ]}
                  onPress={() => handleSelectPreset("mes")}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      activePreset === "mes" && {
                        color: theme.primary,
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
                  ]}
                  onPress={() => handleSelectPreset("semana")}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      activePreset === "semana" && {
                        color: theme.primary,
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
                  ]}
                  onPress={() => handleSelectPreset("hoy")}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      activePreset === "hoy" && {
                        color: theme.primary,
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
                  ]}
                  onPress={() => handleSelectPreset("custom")}
                  activeOpacity={0.7}
                >
                  <MaterialIcons
                    name="date-range"
                    size={18}
                    color={
                      showCustomDates || activePreset === "custom"
                        ? theme.primary
                        : "#64748B"
                    }
                  />
                </TouchableOpacity>
              </View>

              {/* Rango Personalizado Expandible dentro de la misma Card */}
              {showCustomDates && (
                <View style={styles.customDateRow}>
                  {Platform.OS === "web" ? (
                    <>
                      <View style={styles.webDateItem}>
                        <DatePickerWeb
                          value={fechaDesde}
                          isDropdown={true}
                          onChange={(d) => setfechaDesde(d)}
                        />
                      </View>
                      <View style={styles.webDateItem}>
                        <DatePickerWeb
                          value={fechaHasta}
                          isDropdown={true}
                          onChange={(d) => setfechaHasta(d)}
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      <Pressable
                        style={styles.nativeDateButton}
                        onPress={() => setShowPickerDesde(true)}
                      >
                        <MaterialIcons name="event" size={16} color="#64748B" />
                        <Text style={styles.nativeDateText}>
                          {formatDate(fechaDesde, "dd/MM/yyyy")}
                        </Text>
                      </Pressable>

                      <Pressable
                        style={styles.nativeDateButton}
                        onPress={() => setShowPickerHasta(true)}
                      >
                        <MaterialIcons name="event" size={16} color="#64748B" />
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

            {/* 2. CARD DE KPIS (Grid 2x2 limpio con divisores internos, sin texto 'A favor:') */}
            <View style={styles.kpiCardUnified}>
              <View style={styles.kpiGridRow}>
                <View style={[styles.kpiCell, styles.kpiCellRightBorder]}>
                  <Text style={styles.kpiLabel}>Ganancia</Text>
                  <Text
                    style={[
                      styles.kpiAmountMain,
                      { color: balancePeriodo >= 0 ? "#16A34A" : "#DC2626" },
                    ]}
                  >
                    {formatCurrency(balancePeriodo)}
                  </Text>
                </View>

                <View style={styles.kpiCell}>
                  <Text style={styles.kpiLabel}>Venta reportada</Text>
                  <Text style={styles.kpiAmountDark}>
                    {formatCurrency(ventaTotalFloat)}
                  </Text>
                </View>
              </View>

              <View style={styles.kpiRowSeparator} />

              <View style={styles.kpiGridRow}>
                <View style={[styles.kpiCell, styles.kpiCellRightBorder]}>
                  <Text style={styles.kpiLabel}>Premio</Text>
                  <Text
                    style={[
                      styles.kpiAmountAccent,
                      { color: premiosTotalFloat > 0 ? "#DC2626" : "#475569" },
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
                      { color: comisionTotalFloat > 0 ? "#B91C1C" : "#475569" },
                    ]}
                  >
                    {formatCurrency(comisionTotalFloat)}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* PANEL DERECHO: Meta Barra + Contenedor de Movimientos (Estilo Venta 2) */}
          <View style={styles.rightPanel}>
            {isMediumScreen && (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderText}>MOVIMIENTOS</Text>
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
                data={items}
                renderItem={renderItem}
                keyExtractor={(item) => item.id.toString()}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={() => (
                  <View style={styles.emptyContainer}>
                    <MaterialIcons
                      name="receipt-long"
                      size={48}
                      color="#CBD5E1"
                    />
                    <Text style={styles.emptyTitle}>Sin movimientos</Text>
                    <Text style={styles.emptySubtitle}>
                      No se registraron sorteos ni abonos en el periodo
                      seleccionado.
                    </Text>
                  </View>
                )}
              />
            </View>
          </View>
        </View>

        {/* 4. FOOTER (Estilo Venta 2) */}
        <View style={styles.totalBar}>
          <View style={styles.totalBarLeft}>
            <View
              style={[
                styles.statusPill,
                total > 0
                  ? { backgroundColor: "#DCFCE7", borderColor: "#86EFAC" }
                  : total < 0
                  ? { backgroundColor: "#FEE2E2", borderColor: "#FCA5A5" }
                  : { backgroundColor: "#F1F5F9", borderColor: "#CBD5E1" },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  {
                    color:
                      total > 0
                        ? "#16A34A"
                        : total < 0
                        ? "#DC2626"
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
                      total > 0 ? "#16A34A" : total < 0 ? "#DC2626" : "#0F172A",
                  },
                ]}
              >
                {formatCurrency(Math.abs(total))}
              </Text>
            </View>
          </View>

        {/* PORTAL: DIÁLOGO DE INFORMACIÓN / RESUMEN */}
        <Portal>
        {/* Modal de Resumen del Periodo (Top Sheet / Web Dialog) */}
        <HistorialResumenModal
          visible={dialogVisible}
          onClose={() => setDialogVisible(false)}
          fechaDesde={fechaDesde}
          fechaHasta={fechaHasta}
          ventaTotalFloat={ventaTotalFloat}
          comisionTotalFloat={comisionTotalFloat}
          premiosTotalFloat={premiosTotalFloat}
          balancePeriodo={balancePeriodo}
          formatCurrency={formatCurrency}
        />

        {/* Modal de Tickets Premiados (Bottom Sheet / Web Dialog) */}
        <HistorialTicketsPremiadosModal
          visible={dialogTicketsPremiadosVisible}
          onClose={() => setDialogTicketsPremiadosVisible(false)}
          currentDrawTitle={currentDrawTitle}
          tiemposPremiados={tiemposPremiados}
          formatCurrency={formatCurrency}
          markTicketAsPaid={markTicketAsPaid}
          showConfirm={showConfirm}
        />
        </Portal>
      </View>
    </Provider>
  );
}

const styles = StyleSheet.create({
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

  // 1. Card de Filtros rápidos y fechas (Estilo formCard de Venta 2)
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

  // Fechas Personalizadas dentro de filterCard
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

  // 2. Dashboard de KPIs (Grid 2x2 con Divisores Internos, estilo entryCard de Venta 2)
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

  // 3. Listado y Cards (estructura unificada Sorteo / Movimiento)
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
    gap: 12,
  },
  itemIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  itemInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  itemTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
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
  drawMetricsInlineDesktop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 8,
  },
  metricCellDesktop: {
    alignItems: "center",
    minWidth: 68,
  },
  itemAmountCol: {
    alignItems: "flex-end",
    minWidth: 100,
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
    gap: 8,
  },
  metricCell: {
    flex: 1,
    minWidth: 0,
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

  // 4. Footer (idéntico a Venta 2)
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
  iconButton: {
    justifyContent: "center",
    alignItems: "center",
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

  // Modales
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginVertical: 8,
  },
  modalDialog: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
  },
  modalTitle: {
    paddingBottom: 0,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  modalTitleInline: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    marginLeft: 8,
  },
  modalDrawTitleInline: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
    marginLeft: 6,
    flexShrink: 1,
  },
  modalTitleText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#0F172A",
  },
  modalSubTitleText: {
    fontSize: 12,
    color: "#64748B",
  },
  modalDateBadge: {
    backgroundColor: "#F1F5F9",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignSelf: "flex-start",
    marginBottom: 14,
  },
  modalDateText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  modalBreakdownList: {
    gap: 10,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  breakdownRowHighlight: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
  },
  breakdownLabel: {
    fontSize: 13,
    color: "#64748B",
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  breakdownLabelBold: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#0F172A",
  },
  breakdownValueBold: {
    fontSize: 16,
    fontWeight: "bold",
  },

  // Modal Tickets Premiados
  ticketTabsContainer: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 10,
  },
  ticketTab: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
  },
  ticketTabText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  ticketTabTextActive: {
    color: "#FFFFFF",
  },
  ticketSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    marginBottom: 12,
    gap: 6,
  },
  ticketSearchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    padding: 0,
  },
  ticketCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  ticketCardPaid: {
    opacity: 0.85,
    backgroundColor: "#F1F5F9",
  },
  ticketCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  ticketCardId: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#0F172A",
  },
  ticketCardClient: {
    fontSize: 12,
    color: "#64748B",
  },
  ticketBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  ticketNumBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ticketNumBadgeText: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#0F172A",
  },
  ticketPaidTag: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ticketPaidTagText: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#16A34A",
  },
  ticketPendingTag: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ticketPendingTagText: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#DC2626",
  },
  ticketCardBody: {
    paddingVertical: 6,
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    gap: 2,
  },
  ticketLine: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  ticketLineLabel: {
    fontSize: 12,
    color: "#64748B",
  },
  ticketLineVal: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  ticketTotalLabel: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#0F172A",
  },
  ticketTotalVal: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#16A34A",
  },
  btnPagarTicket: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 8,
  },
  btnPagarTicketText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "bold",
  },
});
