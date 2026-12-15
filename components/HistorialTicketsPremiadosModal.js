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
  StatusBar,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";
import { convertNumero } from "../utils/numeroUtils";

export default function HistorialTicketsPremiadosModal({
  visible,
  onClose,
  currentDrawTitle = "",
  tiemposPremiados = [],
  formatCurrency = (v) => `₡${v}`,
  markTicketAsPaid,
  showConfirm,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [ticketFilterTab, setTicketFilterTab] = useState("todos");
  const [searchTicketId, setSearchTicketId] = useState("");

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
    () => tiemposPremiados.filter((t) => !t.isPaid).length,
    [tiemposPremiados]
  );
  const countPagados = useMemo(
    () => tiemposPremiados.filter((t) => t.isPaid).length,
    [tiemposPremiados]
  );

  const filteredTickets = useMemo(() => {
    return tiemposPremiados.filter((ticket) => {
      if (ticketFilterTab === "pendientes" && ticket.isPaid) return false;
      if (ticketFilterTab === "pagados" && !ticket.isPaid) return false;

      if (searchTicketId.trim().length > 0) {
        const query = searchTicketId.toLowerCase().trim();
        const matchesId = String(ticket.ticketId || "").includes(query);
        const matchesClient = (ticket.ticket?.clientName || "")
          .toLowerCase()
          .includes(query);
        return matchesId || matchesClient;
      }
      return true;
    });
  }, [tiemposPremiados, ticketFilterTab, searchTicketId]);

  const renderContent = () => (
    <>
      {/* Pestañas de Filtro */}
      <View style={styles.ticketTabsContainer}>
        <TouchableOpacity
          style={[
            styles.ticketTab,
            ticketFilterTab === "todos" && { backgroundColor: primaryColor },
          ]}
          onPress={() => setTicketFilterTab("todos")}
        >
          <Text
            style={[
              styles.ticketTabText,
              ticketFilterTab === "todos" && styles.ticketTabTextActive,
            ]}
          >
            Todos ({tiemposPremiados.length})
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
        <MaterialIcons name="search" size={20} color="#94A3B8" />
        <TextInput
          placeholder="Buscar por ticket # o cliente..."
          value={searchTicketId}
          onChangeText={setSearchTicketId}
          style={styles.ticketSearchInput}
          placeholderTextColor="#94A3B8"
        />
        {searchTicketId.length > 0 && (
          <TouchableOpacity onPress={() => setSearchTicketId("")}>
            <MaterialIcons name="close" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Lista de Tickets */}
      <ScrollView
        style={{ maxHeight: height * 0.55 }}
        showsVerticalScrollIndicator={false}
      >
        {filteredTickets.length === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: "center" }}>
            <MaterialIcons name="check-circle" size={40} color="#CBD5E1" />
            <Text style={{ marginTop: 8, color: "#64748B" }}>
              No hay tickets con este criterio
            </Text>
          </View>
        ) : (
          filteredTickets.map((ticket, index) => {
            const isPaid = ticket.isPaid === true;

            return (
              <View
                key={ticket.ticketId || index}
                style={[styles.ticketCard, isPaid && styles.ticketCardPaid]}
              >
                <View style={styles.ticketCardHeader}>
                  <View>
                    <Text style={styles.ticketCardId}>
                      Ticket #{ticket.ticketId}
                    </Text>
                    <Text style={styles.ticketCardClient}>
                      {ticket.ticket?.clientName || "Sin nombre"}
                    </Text>
                  </View>

                  <View style={styles.ticketBadgeRow}>
                    <View style={styles.ticketNumBadge}>
                      <Text style={styles.ticketNumBadgeText}>
                        #{convertNumero(parseInt(`${ticket.winningNumber}`))}
                      </Text>
                    </View>

                    {isPaid ? (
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

                <View style={styles.ticketCardBody}>
                  <View style={styles.ticketLine}>
                    <Text style={styles.ticketLineLabel}>Premio Base:</Text>
                    <Text style={styles.ticketLineVal}>
                      {formatCurrency(ticket.normalPrize)}
                    </Text>
                  </View>

                  {ticket.isReventado && (
                    <View style={styles.ticketLine}>
                      <Text style={styles.ticketLineLabel}>Premio Reventado:</Text>
                      <Text style={styles.ticketLineVal}>
                        {formatCurrency(ticket.reventadoPrize)}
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
                        borderColor: "#E2E8F0",
                      },
                    ]}
                  >
                    <Text style={styles.ticketTotalLabel}>Total a pagar:</Text>
                    <Text style={styles.ticketTotalVal}>
                      {formatCurrency(ticket.totalPrize)}
                    </Text>
                  </View>
                </View>

                {!isPaid && markTicketAsPaid && (
                  <TouchableOpacity
                    style={[
                      styles.btnPagarTicket,
                      { backgroundColor: primaryColor },
                    ]}
                    onPress={() => {
                      if (showConfirm) {
                        showConfirm({
                          message: `¿Confirmar pago del ticket #${ticket.ticketId} por ${formatCurrency(ticket.totalPrize)}?`,
                          onConfirm: () => markTicketAsPaid(ticket),
                        });
                      } else {
                        markTicketAsPaid(ticket);
                      }
                    }}
                  >
                    <MaterialIcons name="payment" size={16} color="#fff" />
                    <Text style={styles.btnPagarTicketText}>PAGAR TICKET</Text>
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
            {
              position: "absolute",
              right: 0,
              top: 74,
              width: 420,
              maxHeight: height * 0.85,
              elevation: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content style={{ maxHeight: height * 0.72, paddingHorizontal: 12 }}>
            <View style={styles.webHeaderRow}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: iconBgColor, width: 34, height: 34, borderRadius: 17 },
                ]}
              >
                <MaterialIcons name="confirmation-number" size={20} color={primaryColor} />
              </View>
              <Text style={styles.webTitle}>TICKETS PREMIADOS</Text>
              {currentDrawTitle ? (
                <Text style={styles.modalDrawTitleInline} numberOfLines={1}>
                  - {currentDrawTitle}
                </Text>
              ) : null}
            </View>

            {renderContent()}
          </Dialog.Content>

          <Dialog.Actions
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingHorizontal: 16,
            }}
          >
            <Text style={{ fontSize: 13, color: "#64748B", fontWeight: "600" }}>
              Total: {tiemposPremiados.length} tickets
            </Text>
            <Button
              textColor="red"
              style={styles.actionButton}
              onPress={onClose}
            >
              CERRAR
            </Button>
          </Dialog.Actions>
        </Dialog>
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
          ]}
        >
          {/* Barra de arrastre superior */}
          <View style={styles.handleBar} />

          {/* Encabezado */}
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                <MaterialIcons name="confirmation-number" size={19} color={primaryColor} />
              </View>
              <Text style={styles.mobileTitle}>TICKETS PREMIADOS</Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <MaterialIcons name="close" size={18} color="#64748B" />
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
              Total: {tiemposPremiados.length} tickets
            </Text>
            <TouchableOpacity
              style={styles.closeBtnFooter}
              onPress={handleClose}
            >
              <Text style={styles.closeBtnFooterText}>CERRAR</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // --- Estilos Web ---
  dialogWebBase: {
    backgroundColor: "white",
    borderRadius: 8,
    marginHorizontal: 20,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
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
    backgroundColor: "#f1f5f9",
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
  ticketCardClient: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  ticketBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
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
