import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  ActivityIndicator,
} from "react-native";
import { Dialog } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useV2Catalog } from "../../context/V2CatalogContext";

const BET_TYPE_DISPLAY = {
  EXACTO: "EXACTO",
  REVERSIBLE: "REVERSIBLE",
  PRIMERO: "PRIMERO (1° DÍGITO)",
  TERMINACION: "TERMINACIÓN (ÚLT.)",
  REVENTADOS: "REVENTADOS",
  REVENTADO: "REVENTADOS",
  MEGA: "MEGA REVENTADOS",
  MEGA_REVENTADOS: "MEGA REVENTADOS",
  MULTIPLIER: "MULTIPLICADOR (MULTI-X)",
  MULTI_X: "MULTIPLICADOR (MULTI-X)",
  MULTIPLICADOR: "MULTIPLICADOR (MULTI-X)",
  ORDEN: "3 MONAZOS • ORDEN",
  DESORDEN: "3 MONAZOS • DESORDEN",
  COMBO_ORDEN_DESORDEN: "COMBO ORDEN+DESORDEN",
  COMBO_ORDEN_ULT2: "COMBO ORDEN+ÚLT 2",
  COMBO_ORDEN_ULTIMOS2: "COMBO ORDEN+ÚLT 2",
  COMBO_ORDEN_ULTIMOS_DOS: "COMBO ORDEN+ÚLT 2",
  LOTTO: "LOTTO 5/41",
  REGULAR: "LOTTO REGULAR",
  REVANCHA: "LOTTO REVANCHA",
};

const ORDERED_BET_TYPES = [
  "EXACTO",
  "REVERSIBLE",
  "PRIMERO",
  "TERMINACION",
  "REVENTADOS",
  "MEGA",
  "MULTIPLIER",
  "ORDEN",
  "DESORDEN",
  "COMBO_ORDEN_DESORDEN",
  "COMBO_ORDEN_ULT2",
  "COMBO_ORDEN_ULTIMOS2",
  "COMBO_ORDEN_ULTIMOS_DOS",
  "LOTTO",
  "REGULAR",
  "REVANCHA",
];

export default function DesgloseVentaV2Modal({
  visible,
  onClose,
  tickets = [],
  selectedSorteo = null,
  selectedDraw = null,
  apiCall: propApiCall = null,
  onHydrateTickets = null,
}) {
  const { theme, desktopDrawerOffset = 0 } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { apiCall: contextApiCall } = useV2Catalog() || {};
  const apiCall = propApiCall || contextApiCall;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [hydratedMap, setHydratedMap] = useState({});
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-360)).current;

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      if (!isWeb) {
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        slideAnim.setValue(-360);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showModal && !isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -380,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
      });
    } else {
      setShowModal(false);
    }
  }, [visible, isWeb]);

  const handleClose = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -380,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
        if (onClose) onClose();
      });
    } else if (onClose) {
      onClose();
    }
  };

  // Filtrar tiquetes válidos (excluir anulados 202 y rechazados RJT)
  const validTickets = useMemo(() => {
    return (Array.isArray(tickets) ? tickets : []).filter((t) => {
      if (Number(t.status) === 202) return false;
      if (t.queueStatus && t.queueStatus !== "FNS") return false;
      return Number(t.status) === 201 || !t.status;
    });
  }, [tickets]);

  // Identificar qué tiquetes no traen lines[] ni plays[] para hidratarlos desde GET /tickets/:id
  const unhydratedTicketIds = useMemo(() => {
    return validTickets
      .filter(
        (t) =>
          t &&
          t.id &&
          !Array.isArray(t.lines) &&
          !Array.isArray(t.plays) &&
          !hydratedMap[t.id],
      )
      .map((t) => t.id);
  }, [validTickets, hydratedMap]);

  useEffect(() => {
    let active = true;
    if (!visible || !apiCall || unhydratedTicketIds.length === 0) {
      setLoadingDetails(false);
      return;
    }

    setLoadingDetails(true);
    Promise.all(
      unhydratedTicketIds.map((id) =>
        apiCall({ path: `/tickets/${id}`, silent: true })
          .then((res) => {
            const fetched = res?.data?.ticket || res?.data;
            if (
              fetched &&
              (Array.isArray(fetched.lines) || Array.isArray(fetched.plays))
            ) {
              return { id, data: fetched };
            }
            return null;
          })
          .catch(() => null),
      ),
    )
      .then((results) => {
        if (!active) return;
        const newEntries = {};
        results.forEach((r) => {
          if (r && r.id && r.data) {
            newEntries[r.id] = r.data;
          }
        });
        setLoadingDetails(false);
        if (Object.keys(newEntries).length > 0) {
          setHydratedMap((prev) => ({ ...prev, ...newEntries }));
          if (onHydrateTickets) {
            onHydrateTickets(newEntries);
          }
        }
      })
      .catch(() => {
        if (active) setLoadingDetails(false);
      });

    return () => {
      active = false;
    };
  }, [visible, unhydratedTicketIds, apiCall, onHydrateTickets]);

  const summary = useMemo(() => {
    const byBetType = {};
    const bySelection = {};
    let totalGross = 0;
    let totalFreePlay = 0;
    let totalCash = 0;

    validTickets.forEach((rawT) => {
      const t = hydratedMap[rawT.id] ? { ...rawT, ...hydratedMap[rawT.id] } : rawT;
      const rawLines = Array.isArray(t.lines)
        ? t.lines
        : Array.isArray(t.plays)
        ? t.plays
        : [];

      // Si tenemos selectedDraw y el ticket es multi-draw con drawId en las líneas, filtrar por el sorteo actual
      const lines =
        selectedDraw?.id && rawLines.some((l) => l.drawId)
          ? rawLines.filter((l) => !l.drawId || l.drawId === selectedDraw.id)
          : rawLines;

      let ticketLinesGross = 0;

      if (lines.length > 0) {
        lines.forEach((line) => {
          const rawBt = line.betType || line.playType || "EXACTO";
          const bt = String(rawBt).trim().toUpperCase();
          const amt = Number(line.amount || 0);

          byBetType[bt] = (byBetType[bt] || 0) + amt;
          ticketLinesGross += amt;

          const sel = String(
            Array.isArray(line.selection)
              ? line.selection.join("-")
              : line.selection || "",
          );
          if (sel) {
            const key = `${bt}:${sel}`;
            if (!bySelection[key]) {
              bySelection[key] = { betType: bt, selection: sel, amount: 0 };
            }
            bySelection[key].amount += amt;
          }

          // Extras en línea: Reventados
          const revAmt = Number(
            line.reventadosAmount || line.extras?.reventadosAmount || 0,
          );
          if (
            revAmt > 0 &&
            !lines.some(
              (l) => String(l.betType).toUpperCase() === "REVENTADOS",
            )
          ) {
            byBetType["REVENTADOS"] = (byBetType["REVENTADOS"] || 0) + revAmt;
            ticketLinesGross += revAmt;
            if (sel) {
              const revKey = `REVENTADOS:${sel}`;
              if (!bySelection[revKey]) {
                bySelection[revKey] = {
                  betType: "REVENTADOS",
                  selection: sel,
                  amount: 0,
                };
              }
              bySelection[revKey].amount += revAmt;
            }
          }

          // Extras en línea: Mega Reventados
          const megaAmt = Number(
            line.megaAmount || line.extras?.megaAmount || 0,
          );
          if (
            megaAmt > 0 &&
            !lines.some((l) => String(l.betType).toUpperCase() === "MEGA")
          ) {
            byBetType["MEGA"] = (byBetType["MEGA"] || 0) + megaAmt;
            ticketLinesGross += megaAmt;
            const megaSel = String(line.megaNumber || line.megaSelection || sel);
            if (megaSel) {
              const megaKey = `MEGA:${megaSel}`;
              if (!bySelection[megaKey]) {
                bySelection[megaKey] = {
                  betType: "MEGA",
                  selection: megaSel,
                  amount: 0,
                };
              }
              bySelection[megaKey].amount += megaAmt;
            }
          }

          // Extras en línea: Multiplicador (Multi-X)
          const multiAmt =
            Number(
              line.multiplierAmount || line.extras?.multiplierAmount || 0,
            ) || (line.multiplier ? Number(line.amount || 0) : 0);
          if (
            Boolean(line.multiplier || line.extras?.multiplier) &&
            multiAmt > 0 &&
            !lines.some(
              (l) => String(l.betType).toUpperCase() === "MULTIPLIER",
            )
          ) {
            byBetType["MULTIPLIER"] =
              (byBetType["MULTIPLIER"] || 0) + multiAmt;
            ticketLinesGross += multiAmt;
          }

          // Extras en línea: Revancha (Lotto)
          const revanchaAmt = Number(
            line.revanchaAmount || line.extras?.revanchaAmount || 0,
          );
          if (
            revanchaAmt > 0 &&
            !lines.some(
              (l) => String(l.betType).toUpperCase() === "REVANCHA",
            )
          ) {
            byBetType["REVANCHA"] =
              (byBetType["REVANCHA"] || 0) + revanchaAmt;
            ticketLinesGross += revanchaAmt;
          }
        });
      } else {
        const fallbackAmt = Number(t?.totals?.amount ?? t?.totalAmount ?? 0);
        const defaultBt =
          (t?.gameType || selectedSorteo?.gameType) === "MONAZOS"
            ? "ORDEN"
            : (t?.gameType || selectedSorteo?.gameType) === "LOTTO"
            ? "LOTTO"
            : "EXACTO";
        if (fallbackAmt > 0) {
          byBetType[defaultBt] = (byBetType[defaultBt] || 0) + fallbackAmt;
          ticketLinesGross += fallbackAmt;
        }
      }

      const tAmt = Number(
        t?.totals?.amount ?? t?.totalAmount ?? ticketLinesGross,
      );
      const tFree = Number(t?.totals?.freePlayApplied || 0);
      const tCash = Number(t?.totals?.cashAmount ?? Math.max(0, tAmt - tFree));

      totalGross += ticketLinesGross > 0 ? ticketLinesGross : tAmt;
      totalFreePlay += tFree;
      totalCash += tCash;
    });

    const betTypeRows = ORDERED_BET_TYPES.filter(
      (bt) => (byBetType[bt] || 0) > 0,
    ).map((bt) => ({
      code: bt,
      label: BET_TYPE_DISPLAY[bt] || bt,
      amount: byBetType[bt],
    }));

    // Agregar cualquier otro betType no listado
    Object.keys(byBetType).forEach((bt) => {
      if (!ORDERED_BET_TYPES.includes(bt) && (byBetType[bt] || 0) > 0) {
        betTypeRows.push({
          code: bt,
          label: BET_TYPE_DISPLAY[bt] || bt,
          amount: byBetType[bt],
        });
      }
    });

    const topSelections = Object.values(bySelection)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);

    return {
      ticketsCount: validTickets.length,
      betTypeRows,
      topSelections,
      totalGross,
      totalFreePlay,
      totalCash,
    };
  }, [validTickets, hydratedMap, selectedSorteo, selectedDraw]);

  const renderBreakdownContent = () => (
    <ScrollView
      style={{ maxHeight: height * 0.6 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.metaPillRow}>
        <Text style={styles.metaPillText}>
          {selectedSorteo?.name || "Sorteo Actual"} • {summary.ticketsCount}{" "}
          {summary.ticketsCount === 1 ? "tiquete vendido" : "tiquetes vendidos"}
        </Text>
        {loadingDetails && unhydratedTicketIds.length > 0 && (
          <ActivityIndicator
            size="small"
            color={accentColor}
            style={{ marginLeft: 8 }}
          />
        )}
      </View>

      <View style={styles.breakdownList}>
        {loadingDetails && summary.betTypeRows.length === 0 ? (
          <View
            style={[
              styles.breakdownRow,
              { justifyContent: "center", paddingVertical: 14 },
            ]}
          >
            <ActivityIndicator size="small" color={accentColor} />
            <Text style={[styles.breakdownLabel, { marginLeft: 8 }]}>
              Cargando desglose de jugadas...
            </Text>
          </View>
        ) : summary.betTypeRows.length > 0 ? (
          summary.betTypeRows.map((row) => (
            <View key={row.code} style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>{row.label}:</Text>
              <Text style={styles.breakdownValue}>
                ₡{row.amount.toLocaleString()}
              </Text>
            </View>
          ))
        ) : (
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>VENTA ACUMULADA:</Text>
            <Text style={styles.breakdownValue}>₡0</Text>
          </View>
        )}

        {summary.totalFreePlay > 0 && (
          <View style={styles.breakdownRow}>
            <Text
              style={[
                styles.breakdownLabel,
                { color: theme.isDarkMode ? "#4ADE80" : "#15803D" },
              ]}
            >
              JUGADAS GRATIS APLICADAS:
            </Text>
            <Text
              style={[
                styles.breakdownValue,
                { color: theme.isDarkMode ? "#4ADE80" : "#15803D" },
              ]}
            >
              -₡{summary.totalFreePlay.toLocaleString()}
            </Text>
          </View>
        )}

        <View style={[styles.breakdownRow, styles.breakdownRowTotal]}>
          <Text style={styles.breakdownTotalLabel}>TOTAL BRUTO:</Text>
          <Text style={[styles.breakdownTotalValue, { color: accentColor }]}>
            ₡{summary.totalGross.toLocaleString()}
          </Text>
        </View>

        {summary.totalFreePlay > 0 && (
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownTotalLabel}>EFECTIVO NETO:</Text>
            <Text style={styles.breakdownValue}>
              ₡{summary.totalCash.toLocaleString()}
            </Text>
          </View>
        )}
      </View>

      {summary.topSelections.length > 0 && (
        <View style={styles.topSection}>
          <Text style={styles.topSectionTitle}>JUGADAS MÁS VENDIDAS HOY</Text>
          <View style={styles.topChipsGrid}>
            {summary.topSelections.map((item, idx) => (
              <View key={`${item.betType}-${item.selection}-${idx}`} style={styles.topChip}>
                <View style={styles.topChipBadge}>
                  <Text style={styles.topChipBadgeText}>{item.selection}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topChipMode} numberOfLines={1}>
                    {BET_TYPE_DISPLAY[item.betType] || item.betType}
                  </Text>
                  <Text style={styles.topChipAmount}>
                    ₡{item.amount.toLocaleString()}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );

  if (isWeb) {
    if (!visible) return null;
    const dialogMaxH = Platform.OS === "web" ? height * 0.85 : height - 68;
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <Dialog
          visible={visible}
          onDismiss={onClose}
          style={[
            styles.dialogWebBase,
            theme.isDarkMode && {
              borderWidth: 1,
              borderColor: theme.colors.border,
            },
            {
              position: "absolute",
              bottom: Platform.OS === "web" ? 55 : 14,
              left: desktopDrawerOffset,
              width: Math.min(420, Math.max(300, width - desktopDrawerOffset - 40)),
              maxHeight: dialogMaxH,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              elevation: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: iconBgColor },
                  ]}
                >
                  <MaterialIcons
                    name="assessment"
                    size={20}
                    color={accentColor}
                  />
                </View>
                <Text style={styles.webTitle}>DESGLOSE DE VENTA</Text>
              </View>

              <TouchableOpacity
                onPress={onClose}
                style={styles.closeButton}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name="close"
                  size={18}
                  color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                />
              </TouchableOpacity>
            </View>

            {renderBreakdownContent()}
          </Dialog.Content>
        </Dialog>
      </Modal>
    );
  }

  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayMobileContainer}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons
                  name="assessment"
                  size={19}
                  color={accentColor}
                />
              </View>
              <Text style={styles.mobileTitle}>DESGLOSE DE VENTA</Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons
                name="close"
                size={18}
                color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {renderBreakdownContent()}

          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    borderRadius: 8,
  },
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-start",
    alignItems: "center",
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
      overflow: "hidden",
    }),
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
    }),
  },
  modalCardMobile: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 48 : 22,
    paddingBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  mobileTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },
  metaPillRow: {
    marginBottom: 8,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  breakdownList: {
    gap: 8,
    paddingVertical: 4,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
  },
  breakdownRowTotal: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginTop: 4,
  },
  breakdownLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  breakdownValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  breakdownTotalLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  breakdownTotalValue: {
    fontSize: 18,
    fontWeight: "900",
  },
  topSection: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  topSectionTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  topChipsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  topChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    minWidth: "46%",
    flex: 1,
  },
  topChipBadge: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "#0F172A",
  },
  topChipBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },
  topChipMode: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  topChipAmount: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 12,
  },
  closeBtnFooter: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeBtnFooterText: {
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "800",
  },
});
