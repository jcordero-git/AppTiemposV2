import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  useWindowDimensions,
  Alert,
  Platform,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from "react-native";
import { Provider } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import Constants from "expo-constants";

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useSnackbar } from "../context/SnackbarContext";

import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import SorteoSelectorModal from "../components/SorteoSelectorModal";
import mSorteo from "../models/mSorteoSingleton.js";
import { useTiempo } from "../models/mTiempoContext";
import { getInternetDate, formatDate } from "../utils/datetimeUtils";
import {
  isAvailableOn,
  resetSorteoSingleton,
} from "../utils/drawCategoryAvailability";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton.js";

let crashlytics;
if (Platform.OS !== "web") {
  crashlytics = require("@react-native-firebase/crashlytics").default;
}

export default function VentaGeneralScreen({ navigation }) {
  const { showSnackbar } = useSnackbar();
  const [loading, setLoading] = useState(false);

  const { userData, logout } = useAuth();
  const { theme } = useTheme();
  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";

  const [tiemposAnteriores, setTiemposAnteriores] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [sorteoNombre, setSorteoNombre] = useState("");
  const [sorteoId, setSorteoId] = useState(null);
  const [fecha, setFecha] = useState(getInternetDate());
  const [useReventado, setUseReventado] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  const { width } = useWindowDimensions();
  const isWeb = width > 710;

  const { tiempo, setTiempo } = useTiempo();
  const tiempoRef = useRef(tiempo);

  const [itemsGrid, setItemsGrid] = useState([]);
  const [montoTotal, setMontoTotal] = useState(0);
  const [montoNormalTotal, setMontoNormalTotal] = useState(0);
  const [montoRevTotal, setMontoRevTotal] = useState(0);
  const [numerosConVenta, setNumerosConVenta] = useState(0);

  const formattedDate = formatDate(fecha, "EE dd/MM/yyyy");

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (event?.type === "dismissed") return;
    if (selectedDate) {
      setFecha(selectedDate);
      mFechaSeleccionada.setFecha(selectedDate);
      setTiempo((prev) => ({
        ...prev,
        drawDate: selectedDate,
      }));
    }
  };

  useEffect(() => {
    if (Platform.OS !== "web" && crashlytics) {
      crashlytics().setAttributes({
        screen: "venta_general_v2",
      });
      crashlytics().log("📌 Entrando a pantalla venta general v2");
    }
  }, [userData, backend_url]);

  function generateKey() {
    return `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  }

  const fetchTiemposAnteriores = async (drawCategoryId, drawDate) => {
    try {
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
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        logout();
        return {
          tiemposVendidos: [],
          lastTicketNumber: 0,
        };
      }

      if (response.status !== 200) {
        console.warn(`⚠️ Error al obtener tiempos: Status ${response.status}`);
        showSnackbar("⚠️ Error al obtener tiempos vendidos", 3);
        logout();
        return {
          tiemposVendidos: [],
          lastTicketNumber: 0,
        };
      }

      const data = await response.json();
      const ticketsFiltrados = data.filter((item) => item.status === 201);

      setTiemposAnteriores(ticketsFiltrados);

      const ticketNumbers = ticketsFiltrados
        .map((item) => item.id)
        .filter((n) => typeof n === "number" && n > 0);

      const lastTicketNumber =
        ticketNumbers.length > 0 ? Math.max(...ticketNumbers) : 0;

      return {
        tiemposVendidos: ticketsFiltrados,
        lastTicketNumber,
      };
    } catch (error) {
      console.error("Error al cargar tiempos anteriores:", error);
      return {
        tiemposVendidos: [],
        lastTicketNumber: 0,
      };
    }
  };

  const actualizaGrid = async (fechaParam, sorteoParam, user) => {
    try {
      if (!fechaParam || !sorteoParam || !user?.id) return;
      const { tiemposVendidos } = await fetchTiemposAnteriores(
        sorteoParam,
        formatDate(fechaParam, "yyyy-MM-dd"),
      );

      const agrupados = {};

      tiemposVendidos.forEach((ticket) => {
        ticket.numbers.forEach(
          ({ numero, monto, montoReventado, reventado }) => {
            if (!agrupados[numero]) {
              agrupados[numero] = {
                numero,
                monto: 0,
                montoReventado: 0,
                reventado: false,
              };
            }

            agrupados[numero].monto += Number(monto || 0);
            agrupados[numero].montoReventado += Number(montoReventado || 0);

            if (reventado) {
              agrupados[numero].reventado = true;
            }
          },
        );
      });

      const items = Array.from({ length: 100 }, (_, i) => {
        const numero = i.toString().padStart(2, "0");
        return agrupados[numero]
          ? { ...agrupados[numero], key: generateKey() }
          : {
            numero,
            monto: 0,
            montoReventado: 0,
            reventado: false,
            key: generateKey(),
          };
      });

      let sumNormal = 0;
      let sumRev = 0;
      let countActive = 0;

      items.forEach((item) => {
        const m = Number(item.monto || 0);
        const r = Number(item.montoReventado || 0);
        sumNormal += m;
        sumRev += r;
        if (m > 0 || r > 0) countActive++;
      });

      setMontoNormalTotal(sumNormal);
      setMontoRevTotal(sumRev);
      setMontoTotal(sumNormal + sumRev);
      setNumerosConVenta(countActive);

      // Ordenar verticalmente: 4 columnas de 25 números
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

      setItemsGrid(grid);
      return true;
    } catch (error) {
      console.error("Error al actualizar la cuadrícula:", error);
      Alert.alert("Error", "No se pudo actualizar la venta general.");
      return false;
    }
  };

  const loadingRef = useRef(false);

  const actualizaDesdeHeader = useCallback(
    async (fechaParam, sorteoParam, user) => {
      if (!fechaParam || !sorteoParam || !user?.id) return;
      if (loadingRef.current) return;
      try {
        loadingRef.current = true;
        setLoading(true);
        const updated = await actualizaGrid(fechaParam, sorteoParam, user);
        if (!updated) {
          showSnackbar("Error al intentar actualizar la lista.", 3);
        }
      } catch (err) {
        showSnackbar("Error al intentar actualizar la lista.", 3);
      } finally {
        setLoading(false);
        loadingRef.current = false;
      }
    },
    [],
  );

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
        setUseReventado(Boolean(mSorteo.useReventado));

        if (fechaActual && currentDrawId && currentDrawId !== 0) {
          actualizaDesdeHeader(fechaActual, currentDrawId, userData);
        } else {
          setItemsGrid([]);
          setMontoTotal(0);
          setMontoNormalTotal(0);
          setMontoRevTotal(0);
          setNumerosConVenta(0);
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
      setUseReventado(false);
      setItemsGrid([]);
      setMontoTotal(0);
      setMontoNormalTotal(0);
      setMontoRevTotal(0);
      setNumerosConVenta(0);
      setTiemposAnteriores([]);
      return;
    }
    if (mSorteo.id && mSorteo.id !== 0) {
      actualizaDesdeHeader(fecha, mSorteo.id, userData);
    }
  }, [fecha]);

  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: "VENTA GENERAL",
      headerStyle: { backgroundColor: theme.primary },
      headerTintColor: "#fff",
      headerRight: () => (
        <Pressable
          onPress={() => {
            actualizaDesdeHeader(fecha, sorteoId, userData);
          }}
          style={{ marginRight: 20 }}
        >
          <MaterialIcons name="refresh" size={24} color="#fff" />
        </Pressable>
      ),
    });
  }, [navigation, actualizaDesdeHeader, fecha, sorteoId, userData, theme]);

  useEffect(() => {
    tiempoRef.current = tiempo;
  }, [tiempo]);

  const headerTextColor = useMemo(
    () => (theme?.isDarkSecondary ? "#ffffff" : "#334155"),
    [theme?.isDarkSecondary],
  );

  const renderGridRow = ({ item: row, index }) => (
    <View
      style={[
        styles.gridRow,
        index % 2 === 1 && styles.gridRowAlt,
      ]}
    >
      {row.map((cell) => {
        const normalVal = Number(cell.monto || 0);
        const revVal = cell.reventado ? Number(cell.montoReventado || 0) : 0;
        const hasSale = normalVal > 0 || revVal > 0;

        return (
          <View
            key={cell.key}
            style={[
              styles.gridCell,
              isWeb && styles.gridCellDesktop,
              hasSale && styles.gridCellActive,
            ]}
          >
            {/* Fila Principal: Número + Monto Normal */}
            <View style={styles.cellTopRow}>
              <View
                style={[
                  styles.numBadge,
                  hasSale
                    ? { backgroundColor: "#0F172A" }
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

              <Text
                style={[
                  styles.cellAmountText,
                  isWeb && styles.cellAmountTextDesktop,
                  hasSale ? styles.cellAmountActive : styles.cellAmountEmpty,
                ]}
                numberOfLines={1}
              >
                ₡{normalVal.toLocaleString()}
              </Text>
            </View>

            {/* Fila Secundaria: Reventado (si aplica) */}
            {cell.reventado && revVal > 0 && (
              <View style={styles.cellRevRow}>
                <FontAwesome name="bomb" size={11} color="#DC2626" />
                <Text style={styles.cellRevAmountText} numberOfLines={1}>
                  ₡{revVal.toLocaleString()}
                </Text>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );

  return (
    <Provider>
      <View style={{ flex: 1 }}>
        {loading && (
          <TouchableWithoutFeedback onPress={() => { }}>
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          </TouchableWithoutFeedback>
        )}

        <View style={styles.container}>
          {/* Contenedor Principal (Columna en móvil, 2 paneles en Web Grande como Venta 2) */}
          <View
            style={[
              styles.formAndListContainer,
              isWeb && styles.webLayout,
            ]}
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
              {/* Card de Selección de Sorteo y Fecha (idéntico a Venta 2) */}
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

                  <SorteoSelectorModal
                    visible={modalVisible}
                    onClose={() => setModalVisible(false)}
                    onSelect={(sorteo) => {
                      Object.assign(mSorteo, sorteo);

                      setSorteoId(mSorteo.id);
                      setSorteoNombre(mSorteo.name);
                      setUseReventado(Boolean(mSorteo.useReventado));
                      setTiempo((prev) => ({
                        ...prev,
                        sorteoId: sorteo.id,
                      }));
                      actualizaDesdeHeader(fecha, mSorteo.id, userData);
                    }}
                    leftPosition={true}
                    selectedDate={fecha}
                  />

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
              </View>

              {/* Card de Resumen del Sorteo (Visible en Web Grande en el panel izquierdo) */}
              {isWeb && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryGridRow}>
                    <View
                      style={[styles.summaryCell, styles.summaryCellRightBorder]}
                    >
                      <Text style={styles.summaryLabel}>VENTA NORMAL</Text>
                      <Text style={styles.summaryValueDark}>
                        ₡{montoNormalTotal.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>VENTA REVENTADO</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          montoRevTotal > 0 && { color: "#1B8755" },
                        ]}
                      >
                        ₡{montoRevTotal.toLocaleString()}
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
                        {tiemposAnteriores.length}
                      </Text>
                    </View>
                    <View style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>NÚMEROS JUGADOS</Text>
                      <Text
                        style={[
                          styles.summaryValueDark,
                          { color: theme.primary },
                        ]}
                      >
                        {numerosConVenta} / 100
                      </Text>
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* PANEL DERECHO / INFERIOR: Tabla Cuadrícula de Números 00-99 */}
            <View style={styles.listContainer}>
              {/* Meta Barra */}
              <View style={styles.tableMetaBar}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Text style={styles.tableMetaTitle}>
                    TABLA GENERAL DE NÚMEROS
                  </Text>
                  <View style={styles.tableCountBadge}>
                    <Text style={styles.tableCountText}>
                      {numerosConVenta} con venta
                    </Text>
                  </View>
                </View>
                {!isWeb && tiemposAnteriores.length > 0 && (
                  <Text style={styles.ticketsMetaText}>
                    {tiemposAnteriores.length}{" "}
                    {tiemposAnteriores.length === 1 ? "ticket" : "tickets"}
                  </Text>
                )}
              </View>

              {/* Contenedor de Tabla con Header Fijo (Estilo Venta 2) */}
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
                        color="#CBD5E1"
                      />
                      <Text style={styles.emptyTableTitle}>
                        Sin datos para mostrar
                      </Text>
                      <Text style={styles.emptyTableSubtitle}>
                        Selecciona un sorteo y una fecha para consultar la venta
                        general por número
                      </Text>
                    </View>
                  }
                />
              </View>
            </View>
          </View>

          {/* Footer / Barra de Total (Estilo Venta 2) */}
          <View style={styles.totalBar}>
            <View style={styles.totalBarLeft}>
              {!isWeb && montoRevTotal > 0 && (
                <View style={styles.breakdownPillRow}>
                  <View style={styles.breakdownPill}>
                    <Text style={styles.breakdownPillText}>
                      Normal: ₡{montoNormalTotal.toLocaleString()}
                    </Text>
                  </View>
                  <View style={[styles.breakdownPill, styles.breakdownPillRev]}>
                    <Text style={styles.breakdownPillRevText}>
                      Rev: ₡{montoRevTotal.toLocaleString()}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            <View style={styles.totalTextGroup}>
              <Text style={styles.totalLabel}>TOTAL:</Text>
              <Text style={[styles.totalValue, { color: theme.primary }]}>
                ₡{Number(montoTotal || 0).toLocaleString()}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Provider>
  );
}

const styles = StyleSheet.create({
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
  cellTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 3,
    minWidth: 0,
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

  // Footer (idéntico a Venta 2)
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
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
  },
  breakdownPillRev: {
    backgroundColor: "#E6F4EA",
    borderColor: "#A7F3D0",
  },
  breakdownPillRevText: {
    fontSize: 15,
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
