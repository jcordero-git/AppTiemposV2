/* global setTimeout */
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
  StatusBar,
  ScrollView,
  FlatList,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";
import { Provider, Portal, Dialog, Button } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSnackbar } from "../context/SnackbarContext";
import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";
import mSorteo from "../models/mSorteoSingleton.js";
import SorteoSelectorModal from "../components/SorteoSelectorModal";
import PrintTicketModal from "../components/PrintTicketModal";
import { formatDate, formatHour_custom } from "../utils/datetimeUtils";
import {
  isAvailableOn,
  resetSorteoSingleton,
} from "../utils/drawCategoryAvailability";
import Constants from "expo-constants";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton.js";
import PrinterUtils from "../utils/print/printerUtils";
import { generateHTMLPremios } from "../utils/share/generateHTMLPremios";
import { WebView } from "react-native-webview";

import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import getHtml2Canvas from "../utils/getHtml2Canvas";

export default function PremiosScreen({ navigation }) {
  const ticketRef = useRef(null);
  const iframeRef = useRef(null);
  const [iframeHeight, setIframeHeight] = useState(100);

  const [webviewHeight, setWebviewHeight] = useState(100);
  const [generateImage, setGenerateImage] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [html, setHtml] = useState(null);
  const [dialogPrintVisible, setDialogPrintVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;
  const { showSnackbar } = useSnackbar();
  const [modalVisible, setModalVisible] = useState(false);

  const { userData, logout, ticketProfile } = useAuth();
  const { theme } = useTheme();
  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";

  const [sorteoNombre, setSorteoNombre] = useState("");
  const [sorteoId, setSorteoId] = useState(null);
  const [fecha, setFecha] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);

  const formattedDate = formatDate(fecha, "EE dd/MM/yyyy");
  const [numero, setNumero] = useState("");
  const numeroRef = useRef(null);

  const [tiemposAnteriores, setTiemposAnteriores] = useState([]);

  const [colorIndex, setColorIndex] = useState(0);
  const colors = ["white", "red"];
  const currentColor = colors[colorIndex];
  const toggleColor = () => setColorIndex((prev) => (prev + 1) % colors.length);

  const tiemposFiltrados = useMemo(() => {
    if (numero.trim().length !== 2) return [];
    return tiemposAnteriores
      .filter((item) => item.numbers?.some((n) => n.numero === numero.trim()))
      .map((item) => {
        const numeroCoincidente = item.numbers.find(
          (n) => n.numero === numero.trim(),
        );
        const monto = Number(numeroCoincidente?.monto || 0);
        const prizeTimes = Number(mSorteo?.userValues?.prizeTimes || 0);
        const premio = monto * prizeTimes;
        const isReventado = currentColor === "red";
        const montoReventado = isReventado
          ? Number(numeroCoincidente?.montoReventado || 0)
          : 0;
        const revPrizeTimes = isReventado
          ? Number(mSorteo?.userValues?.revPrizeTimes || 0)
          : 0;
        const revPremio = montoReventado * revPrizeTimes;

        return {
          ...item,
          monto,
          prizeTimes,
          premio,
          montoReventado,
          revPrizeTimes,
          revPremio,
        };
      });
  }, [numero, tiemposAnteriores, currentColor, sorteoId]);

  const {
    totalPremioNormal,
    totalPremioRev,
    total,
    totalApostado,
  } = useMemo(() => {
    let normalPrizeSum = 0;
    let revPrizeSum = 0;
    let betSum = 0;

    tiemposFiltrados.forEach((item) => {
      const pNormal = parseFloat(item.premio) || 0;
      const pRev = currentColor === "red" ? parseFloat(item.revPremio) || 0 : 0;
      normalPrizeSum += pNormal;
      revPrizeSum += pRev;
      betSum +=
        (Number(item.monto) || 0) +
        (currentColor === "red" ? Number(item.montoReventado) || 0 : 0);
    });

    return {
      totalPremioNormal: normalPrizeSum,
      totalPremioRev: revPrizeSum,
      total: normalPrizeSum + revPrizeSum,
      totalApostado: betSum,
    };
  }, [tiemposFiltrados, currentColor]);

  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: "PREMIOS",
      headerStyle: { backgroundColor: theme.primary },
      headerTintColor: "#fff",
      headerRight: () => (
        <TouchableOpacity onPress={handlePrint} style={{ marginRight: 16 }}>
          <MaterialIcons name="print" size={24} color="#fff" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, tiemposFiltrados, total, numero, currentColor, theme]);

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

  const handlePrint = async () => {
    setIframeHeight(100);
    setWebviewHeight(100);

    const htmlGenerado = await generateHTMLPremios(
      tiemposFiltrados,
      total,
      mSorteo,
      userData,
      ticketProfile,
      numero,
      currentColor === "red",
      mFechaSeleccionada.getFecha(),
    );
    setHtml(htmlGenerado);
    setLoaded(false);
    setDialogPrintVisible(true);
    Keyboard.dismiss();
  };

  const isWebMobile = () => {
    if (typeof navigator === "undefined") return false;
    return /Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(
      navigator.userAgent,
    );
  };

  const handlePrintBt = async () => {
    try {
      if (Platform.OS === "android" || Platform.OS === "ios") {
        const mac = ticketProfile.lastPrinterMacAddress;
        try {
          await PrinterUtils.connectToDevice(mac);
        } catch {
          showSnackbar(
            "Impresora no encontrada. Por favor empareje desde ajustes.",
            3,
          );
          return;
        }
        await PrinterUtils.printPremios({
          items: tiemposFiltrados,
          total,
          sorteoSeleccionado: mSorteo,
          vendedorData: userData,
          ticketProfile,
          numeroPremiado: numero,
          reventado: currentColor === "red",
          fecha: mFechaSeleccionada.getFecha(),
        });
        await PrinterUtils.disconnect();
      } else if (Platform.OS === "web") {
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
        const html2canvas = getHtml2Canvas();
        if (!html2canvas) {
          showSnackbar("html2canvas no disponible en esta plataforma.", 3);
          return;
        }

        const container = window.document.createElement("div");

        container.innerHTML = html;
        container.style.width = "60mm";
        container.style.padding = "10px";
        container.style.margin = "10";
        container.style.boxSizing = "border-box";
        container.style.backgroundColor = "white";

        window.document.body.appendChild(container);
        await new Promise((r) => window.setTimeout(r, 100));
        await new Promise((r) => window.setTimeout(r, 100));

        const canvas = await html2canvas(container, {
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
            window.location.href = "whatsapp://";
            setDialogPrintVisible(false);
          } catch (error) {
            console.error("❌ Error copiando al portapapeles:", error);
            showSnackbar(
              "Tu navegador no permite copiar imágenes al portapapeles.",
              3,
            );
          }
        }

        window.document.body.removeChild(container);
      } else {
        setGenerateImage(true);
      }
    };

    compartir();
  }, [loaded]);

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (event?.type === "dismissed") return;
    if (selectedDate) {
      setFecha(selectedDate);
      mFechaSeleccionada.setFecha(selectedDate);
      if (mSorteo.id !== 0 && !isAvailableOn(mSorteo, selectedDate)) {
        resetSorteoSingleton(mSorteo);
        setSorteoId(null);
        setSorteoNombre("");
        setTiemposAnteriores([]);
        return;
      }
      fetchTiemposAnteriores(mSorteo.id, formatDate(selectedDate, "yyyy-MM-dd"));
    }
  };

  const fetchTiemposAnteriores = async (drawCategoryId, drawDate) => {
    try {
      if (!drawCategoryId || drawCategoryId === 0 || !drawDate) {
        setTiemposAnteriores([]);
        return;
      }
      setLoading(true);
      const apkVersion =
        Constants.manifest?.version || Constants.expoConfig?.version;
      const response = await fetch(
        `${backend_url}/api/ticket/${drawCategoryId}/${drawDate}/${userData.id}?token=${userData.token}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "jj-apk-version": apkVersion,
          },
        },
      );
      if (response.status === 403) {
        showSnackbar("⚠️ El usuario no tiene permisos.");
        logout();
        setTiemposAnteriores([]);
        return;
      }
      if (response.status !== 200) {
        setTiemposAnteriores([]);
        return;
      }
      const data = await response.json();
      const sortedData = data
        .filter((item) => item.status === 201)
        .sort((a, b) => b.id - a.id);

      setTiemposAnteriores(sortedData);
    } catch (error) {
      console.error("Error al cargar premios:", error);
      setTiemposAnteriores([]);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const load = async () => {
        const fechaActual = mFechaSeleccionada.getFecha();
        if (mSorteo.id !== 0 && !isAvailableOn(mSorteo, fechaActual)) {
          resetSorteoSingleton(mSorteo);
        }
        const currentDrawId = mSorteo.id;

        setFecha(fechaActual);
        setSorteoId(currentDrawId);
        setSorteoNombre(mSorteo.name);
        setNumero("");

        if (fechaActual && currentDrawId && currentDrawId !== 0) {
          await fetchTiemposAnteriores(
            currentDrawId,
            formatDate(fechaActual, "yyyy-MM-dd"),
          );
        } else {
          setTiemposAnteriores([]);
        }
      };

      load();
    }, [userData?.id]),
  );

  useEffect(() => {
    if (!fecha) return;
    if (mSorteo.id !== 0 && !isAvailableOn(mSorteo, fecha)) {
      resetSorteoSingleton(mSorteo);
      setSorteoId(null);
      setSorteoNombre("");
      setTiemposAnteriores([]);
      return;
    }
    if (mSorteo.id && mSorteo.id !== 0) {
      fetchTiemposAnteriores(mSorteo.id, formatDate(fecha, "yyyy-MM-dd"));
    }
  }, [fecha]);

  const headerTextColor = useMemo(
    () => (theme?.isDarkSecondary ? "#ffffff" : "#334155"),
    [theme?.isDarkSecondary],
  );

  const renderPrizeItem = ({ item }) => {
    const hasRevPrize = currentColor === "red" && item.montoReventado > 0;
    const totalTicketPrize = (Number(item.premio) || 0) + (Number(item.revPremio) || 0);

    return (
      <View style={styles.prizeCard}>
        {/* Fila Superior: Icono + Ticket # / Cliente / Hora + Premio Total */}
        <View style={styles.prizeCardTopRow}>
          <View style={styles.prizeIconBadge}>
            <MaterialIcons
              name="emoji-events"
              size={20}
              color={theme.primary || "#16A34A"}
            />
          </View>

          <View style={styles.prizeInfoCol}>
            <View style={styles.prizeTitleRow}>
              <Text style={styles.prizeTicketCode}>
                Código #{item.id || ""}
              </Text>
              <View style={styles.prizeNumberPill}>
                <Text style={styles.prizeNumberPillText}>#{numero.trim()}</Text>
              </View>
            </View>
            <Text style={styles.prizeClientText} numberOfLines={1}>
              {item.clientName || "Sin nombre"}
            </Text>
            <Text style={styles.prizeTimeText}>
              {formatHour_custom(new Date(item.createdAt), "hh:mm:ss a")}
            </Text>
          </View>

          <View style={styles.prizeAmountCol}>
            <Text style={styles.prizeAmountLabel}>TOTAL A PAGAR</Text>
            <Text style={styles.prizeAmountValue}>
              ₡{totalTicketPrize.toLocaleString()}
            </Text>
          </View>
        </View>

        {/* Desglose Inferior (Normal / Reventado) */}
        <View style={styles.prizeBreakdownStrip}>
          <View style={styles.prizeBreakdownItem}>
            <Text style={styles.prizeBreakdownLabel}>PREMIO NORMAL</Text>
            <Text style={styles.prizeBreakdownFormula}>
              ₡{Number(item.monto).toLocaleString()} × {item.prizeTimes} ={" "}
              <Text style={styles.prizeBreakdownStrong}>
                ₡{Number(item.premio).toLocaleString()}
              </Text>
            </Text>
          </View>

          {hasRevPrize && (
            <View
              style={[
                styles.prizeBreakdownItem,
                styles.prizeBreakdownItemRight,
              ]}
            >
              <Text style={[styles.prizeBreakdownLabel, { color: "#DC2626" }]}>
                PREMIO REVENTADO
              </Text>
              <Text style={styles.prizeBreakdownFormula}>
                ₡{Number(item.montoReventado).toLocaleString()} ×{" "}
                {item.revPrizeTimes} ={" "}
                <Text style={[styles.prizeBreakdownStrong, { color: "#DC2626" }]}>
                  ₡{Number(item.revPremio).toLocaleString()}
                </Text>
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <Provider>
      <View style={{ flex: 1 }}>
        {loading && (
          <TouchableWithoutFeedback>
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={theme.primary} />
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
              {/* Card 1: Sorteo, Fecha y Número Premiado */}
              <View style={styles.formCard}>
                <View style={styles.formRow}>
                  <Pressable
                    style={styles.selectorDropdown}
                    onPress={() => setModalVisible(true)}
                  >
                    <View style={{ flex: 1, justifyContent: "center" }}>
                      <Text
                        style={[
                          styles.selectorValue,
                          !sorteoNombre && { color: "#94A3B8" },
                        ]}
                        numberOfLines={1}
                      >
                        {sorteoNombre || "Seleccionar Sorteo"}
                      </Text>
                    </View>
                    <MaterialIcons
                      name="arrow-drop-down"
                      size={24}
                      color="#64748B"
                    />
                  </Pressable>

                  {Platform.OS === "web" ? (
                    <View style={{ flex: 1 }}>
                      <DatePickerWeb
                        value={fecha}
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
                        style={styles.selectorDropdown}
                      >
                        <View style={{ flex: 1, justifyContent: "center" }}>
                          <Text style={styles.selectorValue} numberOfLines={1}>
                            {formattedDate || "Selecciona fecha"}
                          </Text>
                        </View>
                        <MaterialIcons
                          name="calendar-today"
                          size={18}
                          color="#64748B"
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

                {/* Fila de Número Premiado + Bolita (Normal / Reventado) */}
                <View style={styles.numeroInputRow}>
                  <TextInput
                    ref={numeroRef}
                    placeholder="Número"
                    placeholderTextColor="#94A3B8"
                    style={styles.numeroInput}
                    value={numero}
                    onChangeText={(text) =>
                      setNumero(text.replace(/[^0-9]/g, "").slice(0, 2))
                    }
                    keyboardType="number-pad"
                    returnKeyType="done"
                    blurOnSubmit={false}
                    maxLength={2}
                  />

                  {mSorteo?.useReventado && (
                    <TouchableOpacity
                      style={[
                        styles.bolitaButton,
                        currentColor === "red" && styles.bolitaButtonRed,
                      ]}
                      onPress={toggleColor}
                      activeOpacity={0.8}
                    >
                      <View
                        style={[
                          styles.bolitaCircle,
                          currentColor === "red"
                            ? styles.bolitaCircleRed
                            : styles.bolitaCircleWhite,
                        ]}
                      />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Card 2: Resumen de Premios (Visible en Web Grande en el panel izquierdo) */}
              {isWeb && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryGridRow}>
                    <View
                      style={[
                        styles.summaryCell,
                        styles.summaryCellRightBorder,
                      ]}
                    >
                      <Text style={styles.summaryLabel}>PREMIO NORMAL</Text>
                      <Text style={styles.summaryValueDark}>
                        ₡{totalPremioNormal.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>PREMIO REVENTADO</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          totalPremioRev > 0 && { color: "#DC2626" },
                        ]}
                      >
                        ₡{totalPremioRev.toLocaleString()}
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
                      <Text style={styles.summaryLabel}>TICKETS PREMIADOS</Text>
                      <Text style={styles.summaryValueDark}>
                        {tiemposFiltrados.length}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>APUESTA AL NÚMERO</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          { color: theme.primary },
                        ]}
                      >
                        ₡{totalApostado.toLocaleString()}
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
                      {tiemposFiltrados.length}{" "}
                      {tiemposFiltrados.length === 1 ? "ticket" : "tickets"}
                    </Text>
                  </View>
                </View>

                {numero.trim().length === 2 && (
                  <View style={styles.metaRightGroup}>
                    <View style={styles.winningNumTag}>
                      <Text style={styles.winningNumTagText}>
                        Nº {numero.trim()}
                      </Text>
                    </View>
                    {currentColor === "red" && (
                      <View style={styles.revActiveTag}>
                        <Text style={styles.revActiveTagText}>REVENTADO</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>

              <View style={styles.tableCard}>
                <View
                  style={[
                    styles.tableHeaderRow,
                    {
                      backgroundColor: theme?.secondary || "#F8FAFC",
                      borderBottomColor: theme?.isDarkSecondary
                        ? "rgba(255, 255, 255, 0.12)"
                        : "#E2E8F0",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { color: headerTextColor, flex: 1 },
                    ]}
                  >
                    DETALLE DEL TICKET Y CLIENTE
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { color: headerTextColor, textAlign: "right" },
                    ]}
                  >
                    MONTO PREMIO
                  </Text>
                </View>

                <FlatList
                  data={tiemposFiltrados}
                  renderItem={renderPrizeItem}
                  keyExtractor={(item, index) =>
                    item.id ? String(item.id) : `prize-${index}`
                  }
                  style={{ flex: 1 }}
                  nestedScrollEnabled={true}
                  showsVerticalScrollIndicator={true}
                  contentContainerStyle={
                    tiemposFiltrados.length === 0
                      ? { flexGrow: 1 }
                      : { padding: 10, gap: 8 }
                  }
                  ListEmptyComponent={
                    <View style={styles.emptyTableContainer}>
                      <MaterialIcons
                        name={
                          numero.trim().length === 2
                            ? "receipt-long"
                            : "emoji-events"
                        }
                        size={40}
                        color="#CBD5E1"
                      />
                      <Text style={styles.emptyTableTitle}>
                        {numero.trim().length === 2
                          ? "Sin tickets premiados"
                          : "Consulta de premios"}
                      </Text>
                      <Text style={styles.emptyTableSubtitle}>
                        {numero.trim().length === 2
                          ? `No se encontraron tickets vendidos con el número ${numero.trim()} para este sorteo`
                          : "Selecciona un sorteo, fecha y digita el número ganador de 2 dígitos"}
                      </Text>
                    </View>
                  }
                />
              </View>
            </View>
          </View>

          {/* Footer / Barra de Total (Estilo Venta 2 / Venta General 2) */}
          <View style={styles.totalBar}>
            <View style={styles.totalBarLeft}>
              {!isWeb && totalPremioRev > 0 && (
                <View style={styles.breakdownPillRow}>
                  <View style={styles.breakdownPill}>
                    <Text style={styles.breakdownPillText}>
                      Normal: ₡{totalPremioNormal.toLocaleString()}
                    </Text>
                  </View>
                  <View style={[styles.breakdownPill, styles.breakdownPillRev]}>
                    <Text style={styles.breakdownPillRevText}>
                      Rev: ₡{totalPremioRev.toLocaleString()}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            <View style={styles.totalTextGroup}>
              <Text style={styles.totalLabel}>TOTAL:</Text>
              <Text style={[styles.totalValue, { color: theme.primary }]}>
                ₡{Number(total || 0).toLocaleString()}
              </Text>
            </View>
          </View>
        </View>

        <SorteoSelectorModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          onSelect={(sorteo) => {
            Object.assign(mSorteo, sorteo);
            setSorteoId(mSorteo.id);
            setSorteoNombre(mSorteo.name);
            fetchTiemposAnteriores(mSorteo.id, formatDate(fecha, "yyyy-MM-dd"));
          }}
          leftPosition
          selectedDate={fecha}
        />
      </View>

      <Portal>
        {/* Diálogo print */}
        <PrintTicketModal
          visible={dialogPrintVisible}
          onClose={() => {
            setDialogPrintVisible(false);
            setWebviewHeight(100);
            setIframeHeight(100);
          }}
          onShare={() => {
            setLoaded(true);
            setGenerateImage(true);
          }}
          onPrint={() => {
            handlePrintBt();
          }}
          title="TICKET DE PREMIOS"
        >
          {dialogPrintVisible && html && (
            <View
              style={{
                maxHeight: height * 0.6,
                width: "100%",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ScrollView
                style={{
                  width: "100%",
                  backgroundColor: "white",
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
                    width: 225,
                    borderWidth: 1,
                    borderColor: "#ccc",
                    overflow: "hidden",
                  }}
                >
                  {Platform.OS === "web" ? (
                    <iframe
                      ref={iframeRef}
                      srcDoc={`
                    <!DOCTYPE html>
                    <html>
                      <head>
                        <meta name="viewport", initial-scale=1.0">
                        <style>
                        html { margin: 0; padding: 0; overflow: hidden; box-sizing: border-box; width: 100%; height: auto; }
                          body { width:59mm; margin-left: 0px; padding: 0px; box-sizing: border-box; }
                        </style>
                        <script>
                          function sendHeight() {
                            const height = document.documentElement.scrollHeight;
                            window.parent.postMessage({ type: "htmlHeight", height }, "*");
                          }
                  
                          window.addEventListener("load", () => {
                            sendHeight();
                            setTimeout(sendHeight, 100);
                            setTimeout(sendHeight, 300);                              
                          });
                  
                          window.addEventListener("DOMContentLoaded", () => {
                            const body = document.body;
                            if (body) {
                              const observer = new ResizeObserver(sendHeight);
                              observer.observe(body);
                            }
                          });
                        </script>
                      </head>
                      <body>
                        <div class="wrapper">
                          ${html}
                        </div>
                       </body>
                    </html>
                  `}
                      style={{
                        width: "100%",
                        height: iframeHeight,
                        border: "none",
                        display: "block",
                      }}
                      sandbox="allow-scripts allow-same-origin allow-modals"
                    />
                  ) : (
                    <>
                      <WebView
                        originWhitelist={["*"]}
                        source={{ html }}
                        scalesPageToFit={false}
                        onMessage={(event) => {
                          const h = parseInt(event.nativeEvent.data, 10);
                          setWebviewHeight(h);
                        }}
                        injectedJavaScript={`
                   const meta = document.createElement('meta');
                   meta.setAttribute('name', 'viewport');
                   meta.setAttribute('content', 'width=245, initial-scale=1, maximum-scale=1, user-scalable=no');
                   document.head.appendChild(meta);
                   document.body.style.margin = '0';
                   document.body.style.overflow = 'auto';
                   document.documentElement.style.overflow = 'auto';

                   setTimeout(() => {
                     const height = document.body.scrollHeight;
                     window.ReactNativeWebView.postMessage(height.toString());
                   }, 200);
                   true;
                 `}
                        style={{
                          width: "100%",
                          height: webviewHeight || 100,
                          backgroundColor: "white",
                        }}
                      />

                      {generateImage && (
                        <WebView
                          originWhitelist={["*"]}
                          renderToHardwareTextureAndroid={true}
                          source={{
                            html: `
                          <!DOCTYPE html>
                          <html>
                            <head>
                              <meta name="viewport" content="width=60mm, initial-scale=1.0">
                              <style>
                                body { margin: 0; padding: 0px; opacity: 0; background: transparent; box-sizing: border-box; }
                              </style>
                              <script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>
                            </head>
                            <body>
                              <div class="wrapper">
                              <div id="ticket">${html}</div>
                               </div>
                              <script>
                                window.onload = () => {
                                  setTimeout(() => {
                                      const el = document.getElementById("ticket");
                                      if (!el) return;
                                    html2canvas(el, {
                                      scale: 2,
                                      backgroundColor: "#ffffff"
                                    }).then(canvas => {
                                      const base64 = canvas.toDataURL("image/png");
                                      window.ReactNativeWebView.postMessage(base64);
                                    });
                                  }, 500);
                                };
                              </script>
                            </body>
                          </html>
                        `,
                          }}
                          javaScriptEnabled
                          onMessage={async (event) => {
                            const base64Image = event.nativeEvent.data;
                            const path =
                              FileSystem.documentDirectory +
                              `ticket_${Date.now()}.png`;

                            await FileSystem.writeAsStringAsync(
                              path,
                              base64Image.replace(
                                "data:image/png;base64,",
                                "",
                              ),
                              { encoding: FileSystem.EncodingType.Base64 },
                            );

                            const canShare = await Sharing.isAvailableAsync();
                            if (canShare) {
                              await Sharing.shareAsync(path, {
                                mimeType: "image/png",
                                dialogTitle: "Compartir ticket",
                              });
                            }

                            setGenerateImage(false);
                            setDialogPrintVisible(false);
                          }}
                          style={{
                            width: "100%",
                            height: "100%",
                            opacity: 1,
                            top: -9999,
                            left: -9999,
                            backgroundColor: "transparent",
                            position: "absolute",
                            pointerEvents: "none",
                          }}
                        />
                      )}
                    </>
                  )}
                </View>
              </ScrollView>
            </View>
          )}
        </PrintTicketModal>
      </Portal>
    </Provider>
  );
}

const styles = StyleSheet.create({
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
  selectorValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  numeroInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  numeroInput: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  bolitaButton: {
    width: 42,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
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
  bolitaCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  bolitaCircleWhite: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#94A3B8",
  },
  bolitaCircleRed: {
    backgroundColor: "#DC2626",
    borderWidth: 1.5,
    borderColor: "#B91C1C",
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
  revActiveTag: {
    height: 20,
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  revActiveTagText: {
    color: "#DC2626",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 13,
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

  // Cards de cada Ticket Premiado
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
    gap: 6,
    marginBottom: 2,
  },
  prizeTicketCode: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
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
  },
  prizeTimeText: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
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
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8,
  },
  prizeBreakdownItem: {
    flex: 1,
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

  // Footer (idéntico a Venta 2 / Venta General 2)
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
    flexShrink: 1,
  },
  breakdownPillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  breakdownPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  breakdownPillText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
  },
  breakdownPillRev: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FCA5A5",
  },
  breakdownPillRevText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#DC2626",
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
