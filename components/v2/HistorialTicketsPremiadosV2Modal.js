import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Dialog } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useKeypad, KeypadModalDock } from "../../context/KeypadContext";
import { getKeypadHeight } from "./NumericKeypadV2";

export default function HistorialTicketsPremiadosV2Modal({
  visible,
  onClose,
  currentDrawTitle = "",
  prizes = [],
  tiemposPremiados = [],
  formatCurrency = (v) => `₡${Number(v || 0).toLocaleString("es-CR")}`,
  onPayPrize,
  markTicketAsPaid,
  showConfirm,
  payingPrizeId = null,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [ticketFilterTab, setTicketFilterTab] = useState("todos");
  const [searchTicketId, setSearchTicketId] = useState("");
  const searchTicketIdRef = useRef("");
  const searchInputRef = useRef(null);

  const {
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    dockRect,
  } = useKeypad();

  const isNative = Platform.OS !== "web";
  const dialogTop = isNative ? 42 : 74;
  const keypadTotalH = getKeypadHeight(height, isWeb, true);
  const webBottomLimit =
    !isNative && dockRect
      ? dockRect.top - 10
      : height - keypadTotalH - (isNative ? 28 : 90);
  const webDialogMaxHeight = isKeypadVisible
    ? Math.max(240, webBottomLimit - dialogTop)
    : isNative
      ? height - 56
      : height * 0.85;
  const listScrollMaxHeight = isWeb
    ? isKeypadVisible
      ? Math.max(100, webDialogMaxHeight - 220)
      : Math.max(160, Math.min(height * 0.52, webDialogMaxHeight - 210))
    : isKeypadVisible
      ? Math.max(120, height - keypadTotalH - 280)
      : height * 0.55;

  useEffect(() => {
    if (!visible && isKeypadVisible && activeFieldId === "historial_ticket_search") {
      closeKeypad();
    }
  }, [visible, isKeypadVisible, activeFieldId, closeKeypad]);

  useEffect(() => {
    if (
      visible &&
      isKeypadVisible &&
      activeFieldId !== "historial_ticket_search"
    ) {
      openKeypad({
        fieldId: "historial_ticket_search",
        value: searchTicketId,
        onChangeText: (v) => {
          setSearchTicketId(v);
          updateValue("historial_ticket_search", v);
        },
        mode: "alphanumeric",
      });
    }
  }, [visible, isKeypadVisible]);

  const listData = useMemo(() => {
    const raw = Array.isArray(prizes) && prizes.length > 0 ? prizes : tiemposPremiados;
    return Array.isArray(raw) ? raw : [];
  }, [prizes, tiemposPremiados]);

  const payCallback = onPayPrize || markTicketAsPaid;

  // Animaciones para Bottom Sheet móvil
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(340)).current;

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

        slideAnim.setValue(340);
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
          toValue: 360,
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
          toValue: 360,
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
        onClose();
      });
    } else {
      onClose();
    }
  };

  const countPendientes = useMemo(
    () => listData.filter((t) => !t.isPaid && !t.superseded).length,
    [listData],
  );
  const countPagados = useMemo(
    () => listData.filter((t) => t.isPaid).length,
    [listData],
  );

  const filteredTickets = useMemo(() => {
    return listData.filter((prize) => {
      if (ticketFilterTab === "pendientes" && (prize.isPaid || prize.superseded))
        return false;
      if (ticketFilterTab === "pagados" && !prize.isPaid) return false;

      if (searchTicketId.trim().length > 0) {
        const query = searchTicketId.toLowerCase().trim();
        const matchesId = String(prize.ticketId || prize.id || "")
          .toLowerCase()
          .includes(query);
        const matchesCode = String(prize.ticketCode || "")
          .toLowerCase()
          .includes(query);
        const matchesClient = String(
          prize.clientName || prize.ticket?.clientName || "",
        )
          .toLowerCase()
          .includes(query);
        const matchesSel = String(
          prize.selection || prize.winningNumber || "",
        )
          .toLowerCase()
          .includes(query);
        return matchesId || matchesCode || matchesClient || matchesSel;
      }
      return true;
    });
  }, [listData, ticketFilterTab, searchTicketId]);

  const renderContent = () => (
    <>
      {/* Pestañas de Filtro */}
      <View style={styles.ticketTabsContainer}>
        <TouchableOpacity
          style={[
            styles.ticketTab,
            ticketFilterTab === "todos" && {
              backgroundColor: theme.isDarkMode ? "#383844" : primaryColor,
            },
          ]}
          onPress={() => setTicketFilterTab("todos")}
        >
          <Text
            style={[
              styles.ticketTabText,
              ticketFilterTab === "todos" && styles.ticketTabTextActive,
            ]}
          >
            Todos ({listData.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.ticketTab,
            ticketFilterTab === "pendientes" && { backgroundColor: "#DC2626" },
          ]}
          onPress={() => setTicketFilterTab("pendientes")}
        >
          <Text
            style={[
              styles.ticketTabText,
              ticketFilterTab === "pendientes" && styles.ticketTabTextActive,
            ]}
          >
            Pendientes ({countPendientes})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.ticketTab,
            ticketFilterTab === "pagados" && { backgroundColor: "#16A34A" },
          ]}
          onPress={() => setTicketFilterTab("pagados")}
        >
          <Text
            style={[
              styles.ticketTabText,
              ticketFilterTab === "pagados" && styles.ticketTabTextActive,
            ]}
          >
            Pagados ({countPagados})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Barra de Búsqueda */}
      <View style={styles.ticketSearchBox}>
        <MaterialIcons
          name="search"
          size={20}
          color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
        />
        <TextInput
          ref={searchInputRef}
          placeholder="Buscar por ticket #, código, jugada o cliente..."
          showSoftInputOnFocus={false}
          inputMode="none"
          value={searchTicketId}
          onChangeText={(t) => {
            searchTicketIdRef.current = t;
            setSearchTicketId(t);
            updateValue("historial_ticket_search", t);
          }}
          onFocus={() => {
            if (isNative || !isWeb || isKeypadVisible) {
              openKeypad({
                fieldId: "historial_ticket_search",
                value: searchTicketIdRef.current,
                onChangeText: (v) => {
                  searchTicketIdRef.current = v;
                  setSearchTicketId(v);
                  updateValue("historial_ticket_search", v);
                },
                mode: "alphanumeric",
              });
            }
          }}
          style={styles.ticketSearchInput}
          placeholderTextColor={
            theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
          }
        />
        {searchTicketId.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              searchTicketIdRef.current = "";
              setSearchTicketId("");
              updateValue("historial_ticket_search", "");
              searchInputRef.current?.focus();
            }}
          >
            <MaterialIcons
              name="close"
              size={18}
              color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
            />
          </TouchableOpacity>
        )}
        {isWeb && (
          <TouchableOpacity
            style={[
              { padding: 4, marginLeft: 4, borderRadius: 6 },
              isKeypadVisible &&
                activeFieldId === "historial_ticket_search" && {
                  backgroundColor: theme.isDarkMode
                    ? theme.colors.surfaceMuted
                    : "#E2E8F0",
                },
            ]}
            onPress={() =>
              toggleKeypad({
                fieldId: "historial_ticket_search",
                value: searchTicketIdRef.current,
                onChangeText: (v) => {
                  searchTicketIdRef.current = v;
                  setSearchTicketId(v);
                  updateValue("historial_ticket_search", v);
                },
                mode: "alphanumeric",
              })
            }
          >
            <MaterialIcons
              name="keyboard"
              size={18}
              color={
                isKeypadVisible && activeFieldId === "historial_ticket_search"
                  ? accentColor
                  : theme.isDarkMode
                    ? theme.colors.textMuted
                    : "#94A3B8"
              }
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Lista de Tickets */}
      <ScrollView
        style={{ maxHeight: listScrollMaxHeight }}
        showsVerticalScrollIndicator={isWeb}
        nestedScrollEnabled={true}
        keyboardShouldPersistTaps="handled"
      >
        {filteredTickets.length === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: "center" }}>
            <MaterialIcons
              name="check-circle"
              size={40}
              color={theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"}
            />
            <Text
              style={{
                marginTop: 8,
                color: theme.isDarkMode
                  ? theme.colors.textSecondary
                  : "#64748B",
              }}
            >
              No hay premios con este criterio
            </Text>
          </View>
        ) : (
          filteredTickets.map((prize, index) => {
            const isPaid = prize.isPaid === true;
            const isSuperseded = prize.superseded === true;
            const isPaying = payingPrizeId && payingPrizeId === prize.id;
            const displaySelection =
              prize.selection ||
              (prize.winningNumber !== undefined
                ? String(prize.winningNumber).padStart(2, "0")
                : "--");
            const components = Array.isArray(prize.components)
              ? prize.components
              : [];

            return (
              <View
                key={prize.id || `${prize.ticketId}_${index}`}
                style={[
                  styles.ticketCard,
                  (isPaid || isSuperseded) && styles.ticketCardPaid,
                ]}
              >
                <View style={styles.ticketCardHeader}>
                  <View style={{ flex: 1, paddingRight: 8, minWidth: 0 }}>
                    <Text style={styles.ticketCardId}>
                      Ticket #{prize.ticketId || prize.id}
                    </Text>
                    {prize.ticketCode ? (
                      <Text style={styles.ticketCardCode} numberOfLines={1}>
                        {prize.ticketCode}
                      </Text>
                    ) : null}
                    <Text style={styles.ticketCardClient} numberOfLines={1}>
                      {prize.clientName ||
                        prize.client_name ||
                        prize.customerName ||
                        prize.ticket?.clientName ||
                        prize.ticket?.client_name ||
                        "Sin nombre"}
                    </Text>
                  </View>

                  <View style={styles.ticketBadgeRow}>
                    {prize.betType ? (
                      <View style={styles.betTypeBadge}>
                        <Text style={styles.betTypeBadgeText}>
                          {prize.betType}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.ticketNumBadge}>
                      <Text style={styles.ticketNumBadgeText}>
                        #{displaySelection}
                      </Text>
                    </View>

                    {isSuperseded ? (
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
                        <Text style={styles.ticketPendingTagText}>
                          PENDIENTE
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.ticketCardBody}>
                  {components.length > 0 ? (
                    components.map((comp, cIdx) => (
                      <View key={cIdx} style={styles.ticketLine}>
                        <Text style={styles.ticketLineLabel}>
                          {comp.kind || comp.betType || "Componente"}
                          {comp.betAmount
                            ? ` (${formatCurrency(comp.betAmount)} × ${comp.multiplier || 1})`
                            : ""}
                          :
                        </Text>
                        <Text style={styles.ticketLineVal}>
                          {formatCurrency(comp.prizeAmount || 0)}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <>
                      <View style={styles.ticketLine}>
                        <Text style={styles.ticketLineLabel}>Premio Base:</Text>
                        <Text style={styles.ticketLineVal}>
                          {formatCurrency(
                            prize.normalPrize ?? prize.totalPrize ?? 0,
                          )}
                        </Text>
                      </View>
                      {prize.isReventado && (
                        <View style={styles.ticketLine}>
                          <Text style={styles.ticketLineLabel}>
                            Premio Reventado:
                          </Text>
                          <Text style={styles.ticketLineVal}>
                            {formatCurrency(prize.reventadoPrize || 0)}
                          </Text>
                        </View>
                      )}
                    </>
                  )}

                  <View
                    style={[
                      styles.ticketLine,
                      {
                        marginTop: 4,
                        paddingTop: 4,
                        borderTopWidth: 1,
                        borderColor: theme.isDarkMode
                          ? theme.colors.border
                          : "#E2E8F0",
                      },
                    ]}
                  >
                    <Text style={styles.ticketTotalLabel}>Total a pagar:</Text>
                    <Text style={styles.ticketTotalVal}>
                      {formatCurrency(prize.totalPrize || 0)}
                    </Text>
                  </View>
                </View>

                {!isPaid && !isSuperseded && payCallback && (
                  <TouchableOpacity
                    disabled={Boolean(isPaying)}
                    style={[
                      styles.btnPagarTicket,
                      {
                        backgroundColor: theme.isDarkMode
                          ? "#2B2B34"
                          : primaryColor,
                      },
                      theme.isDarkMode && {
                        borderWidth: 1,
                        borderColor: theme.colors.borderStrong,
                      },
                      isPaying && { opacity: 0.6 },
                    ]}
                    onPress={() => {
                      if (showConfirm) {
                        showConfirm({
                          title: "CONFIRMACIÓN DE PAGO",
                          message: `¿Confirmar pago del premio #${prize.ticketId || prize.id} por ${formatCurrency(prize.totalPrize)}?`,
                          confirmText: "PAGAR",
                          cancelText: "CERRAR",
                          confirmColor: "#16A34A",
                          icon: "payment",
                          onConfirm: () => payCallback(prize),
                        });
                      } else {
                        payCallback(prize);
                      }
                    }}
                  >
                    <MaterialIcons name="payment" size={16} color="#fff" />
                    <Text style={styles.btnPagarTicketText}>
                      {isPaying ? "PROCESANDO..." : "✓ PAGAR PREMIO"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </>
  );

  // --- RENDER WEB ---
  if (isWeb) {
    if (!visible) return null;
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
              right: 0,
              top: dialogTop,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              width: 420,
              maxHeight: webDialogMaxHeight,
              elevation: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content
            style={{
              paddingHorizontal: 12,
              paddingBottom: 12,
            }}
          >
            <View style={styles.webHeaderRow}>
              <View style={[styles.headerLeft, { flex: 1, marginRight: 8 }]}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: iconBgColor },
                  ]}
                >
                  <MaterialIcons
                    name="confirmation-number"
                    size={20}
                    color={accentColor}
                  />
                </View>
                <Text style={styles.webTitle}>TICKETS PREMIADOS</Text>
                {currentDrawTitle ? (
                  <Text style={styles.modalDrawTitleInline} numberOfLines={1}>
                    - {currentDrawTitle}
                  </Text>
                ) : null}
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

            {renderContent()}

            <View style={styles.footerRow}>
              <Text style={styles.footerCountText}>
                Total: {listData.length} premios
              </Text>
            </View>
          </Dialog.Content>
        </Dialog>
        <KeypadModalDock fieldPrefix="historial_" />
      </Modal>
    );
  }

  // --- RENDER MÓVIL (Bottom Sheet Animado) ---
  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayMobileContainer}>
        {/* Backdrop animado */}
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        {/* Tarjeta Bottom Sheet */}
        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
            isKeypadVisible &&
              activeFieldId === "historial_ticket_search" && {
                paddingBottom: keypadTotalH + 20,
              },
          ]}
        >
          {/* Barra de arrastre superior */}
          <View style={styles.handleBar} />

          {/* Encabezado */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons
                  name="confirmation-number"
                  size={19}
                  color={accentColor}
                />
              </View>
              <Text style={styles.mobileTitle}>TICKETS PREMIADOS</Text>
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

          {currentDrawTitle ? (
            <Text style={styles.modalDrawSubtitle} numberOfLines={1}>
              {currentDrawTitle}
            </Text>
          ) : null}

          {/* Separador */}
          <View style={styles.divider} />

          {/* Contenido */}
          {renderContent()}

          {/* Footer */}
          <View style={styles.footerRow}>
            <Text style={styles.footerCountText}>
              Total: {listData.length} premios
            </Text>
          </View>
        </Animated.View>

        <KeypadModalDock fieldPrefix="historial_" />
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  // --- Estilos Web ---
  dialogWebBase: {
    backgroundColor: "white",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  webTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  modalDrawTitleInline: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
    flexShrink: 1,
  },
  actionButton: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: 8,
  },

  // --- Estilos Móvil / Bottom Sheet ---
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-end",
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
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginBottom: 12,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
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
    fontSize: 16,
    fontWeight: "bold",
    color: "#0f172a",
    letterSpacing: 0.3,
  },
  modalDrawSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 2,
    marginLeft: 40,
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
    backgroundColor: "#f1f5f9",
    marginVertical: 10,
  },

  ticketTabsContainer: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 10,
  },
  ticketTab: {
    flex: 1,
    height: 40,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  ticketTabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  ticketTabTextActive: {
    color: "#FFFFFF",
  },

  ticketSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 10,
    gap: 6,
  },
  ticketSearchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    padding: 0,
  },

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
  },
  btnPagarTicketText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  footerCountText: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "600",
  },
  closeBtnFooter: {
    height: 40,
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
