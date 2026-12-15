import React, {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from "react";
import { useRoute } from "@react-navigation/native";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  Alert,
  ActivityIndicator,
  Platform,
  TouchableWithoutFeedback,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { formatHourStr } from "../utils/datetimeUtils";
import SorteoDetalleScreen from "./SorteoDetalleScreen";

let crashlytics;
if (Platform.OS !== "web") {
  crashlytics = require("@react-native-firebase/crashlytics").default;
}

const SorteosScreen = forwardRef(function SorteosScreen(
  { navigation },
  ref,
) {
  const route = useRoute();
  const { userData } = useAuth();
  const { theme } = useTheme();
  const settingBackendURL = userData?.settings?.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [sorteoSeleccionado, setSorteoSeleccionado] = useState(null);

  const { width } = useWindowDimensions();
  const isWeb = width > 710;

  useEffect(() => {
    if (Platform.OS !== "web" && crashlytics) {
      crashlytics().setAttributes({
        screen: "sorteos_v2",
      });
      crashlytics().log("📌 Entrando a pantalla sorteos v2");
    }
  }, [userData, backend_url]);

  const fetchSorteos = useCallback(async () => {
    if (!userData?.id) return;
    setLoading(true);
    try {
      const response = await fetch(
        `${backend_url}/api/drawCategory/user/${userData.id}`,
      );
      const data = await response.json();

      const sorteosOrdenados = (Array.isArray(data) ? data : []).sort(
        (a, b) => {
          const horaA = new Date(`1970-01-01T${a.limitTime}Z`);
          const horaB = new Date(`1970-01-01T${b.limitTime}Z`);
          return horaA - horaB;
        },
      );

      const sorteosFormateados = sorteosOrdenados.map((item) => ({
        key: item.id.toString(),
        id: item.id,
        name: item.name || "Sin nombre",
        prizeTimes: item.userValues?.prizeTimes || 0,
        revPrizeTimes: item.userValues?.revPrizeTimes || 0,
        limitTime: item.limitTime || "",
        useReventado: item.useReventado,
        sellerPercent: item.userValues?.sellerPercent || 0,
        revSellerPercent: item.userValues?.revSellerPercent || 0,
        diasDisponibles: item.diasDisponibles ?? null,
        disponibleDesde: item.disponibleDesde ?? null,
        disponibleHasta: item.disponibleHasta ?? null,
        disponibleHoy: item.disponibleHoy,
      }));
      setItems(sorteosFormateados);

      setSorteoSeleccionado((prev) => {
        if (!prev) return null;
        return (
          sorteosFormateados.find((s) => s.id === prev.id) ||
          sorteosFormateados[0] ||
          null
        );
      });
    } catch (error) {
      console.error("Error al obtener sorteos", error);
      Alert.alert("Error", "No se pudieron cargar los sorteos.");
    } finally {
      setLoading(false);
    }
  }, [backend_url, userData?.id]);

  React.useLayoutEffect(() => {
    if (!navigation?.setOptions) return;

    navigation.setOptions({
      title: "SORTEOS",
      headerStyle: { backgroundColor: theme.primary },
      headerTintColor: "#fff",
      headerRight: () => (
        <TouchableOpacity
          onPress={fetchSorteos}
          style={{ marginRight: 15 }}
          activeOpacity={0.7}
        >
          <MaterialIcons name="sync" size={24} color="#fff" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, route.params, theme, fetchSorteos]);

  useImperativeHandle(ref, () => ({
    reloadSorteos: fetchSorteos,
  }));

  useEffect(() => {
    if (userData?.id) {
      fetchSorteos();
    }
  }, [userData?.id, fetchSorteos]);

  const handleSelectSorteo = (item) => {
    if (isWeb) {
      setSorteoSeleccionado(item);
    } else {
      navigation.navigate("SorteoDetalle", { sorteo: item, userData });
    }
  };

  const renderItem = ({ item }) => {
    const isSelected = isWeb && sorteoSeleccionado?.id === item.id;

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => handleSelectSorteo(item)}
        style={[
          styles.sorteoCard,
          isSelected && {
            borderColor: theme.primary,
            backgroundColor: `${theme.primary}0D`,
          },
        ]}
      >
        <View style={styles.sorteoCardTop}>
          <View style={styles.sorteoTitleWrap}>
            <Text
              style={[
                styles.itemTitle,
                isSelected && { color: theme.primary },
              ]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.useReventado && <View style={styles.revDotIndicator} />}
          </View>

          <MaterialIcons
            name="chevron-right"
            size={20}
            color={isSelected ? theme.primary : "#94A3B8"}
          />
        </View>

        <View style={styles.itemDetailsRow}>
          <View style={styles.timeBadge}>
            <MaterialIcons name="schedule" size={13} color="#64748B" />
            <Text style={styles.timeText}>
              {formatHourStr(item.limitTime)}
            </Text>
          </View>

          <View style={styles.pagaBadge}>
            <Text style={styles.pagaText}>PAGA</Text>
            <Text style={[styles.vecesText, { color: theme.primary }]}>
              {item.prizeTimes} veces
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.mainContainer}>
      {loading && (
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
                <Text style={styles.countBadgeText}>{items.length}</Text>
              </View>
            </View>
          </View>

          <View style={styles.listCard}>
            <FlatList
              data={items}
              renderItem={renderItem}
              keyExtractor={(item) => item.key}
              contentContainerStyle={
                items.length === 0
                  ? { flexGrow: 1 }
                  : { padding: 10, gap: 8 }
              }
              showsVerticalScrollIndicator={true}
              ListEmptyComponent={
                !loading ? (
                  <View style={styles.emptyContainer}>
                    <MaterialIcons
                      name="event-busy"
                      size={36}
                      color="#CBD5E1"
                    />
                    <Text style={styles.emptyTitle}>Sin sorteos</Text>
                    <Text style={styles.emptySubtitle}>
                      No se encontraron sorteos disponibles.
                    </Text>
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
              <SorteoDetalleScreen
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
                    { backgroundColor: `${theme.primary}12` },
                  ]}
                >
                  <MaterialIcons
                    name="touch-app"
                    size={36}
                    color={theme.primary}
                  />
                </View>
                <Text style={styles.placeholderTitle}>
                  Selecciona un sorteo
                </Text>
                <Text style={styles.placeholderSub}>
                  Elige un sorteo de la lista izquierda para consultar su
                  horario, pagos, comisiones y reglas de números restringidos.
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
});

export default SorteosScreen;

const styles = StyleSheet.create({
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
  },
  revDotIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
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
