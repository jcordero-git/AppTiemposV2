import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  ScrollView,
  Pressable,
  TouchableOpacity,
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
import { formatDateLocal } from "../../utils/datetimeUtils";

function resolveTicketBadge(ticket, isDarkMode = false) {
  const qs = ticket?.queueStatus;
  const st = Number(ticket?.status);

  const red = isDarkMode
    ? { bg: "rgba(239, 68, 68, 0.16)", text: "#F87171", border: "rgba(239, 68, 68, 0.35)" }
    : { bg: "#FEF2F2", text: "#DC2626", border: "#FECACA" };
  const green = isDarkMode
    ? { bg: "rgba(34, 197, 94, 0.16)", text: "#4ADE80", border: "rgba(34, 197, 94, 0.35)" }
    : { bg: "#DCFCE7", text: "#15803D", border: "#BBF7D0" };
  const amber = isDarkMode
    ? { bg: "rgba(245, 158, 11, 0.16)", text: "#FBBF24", border: "rgba(245, 158, 11, 0.35)" }
    : { bg: "#FEF3C7", text: "#B45309", border: "#FDE68A" };

  if (qs === "FNS" && st === 202) {
    return { label: "ANULADO", ...red, isAnulado: true };
  }
  if (qs === "FNS" && st === 201) {
    return { label: "VENDIDO", ...green, isSold: true };
  }
  if (qs === "RJT" || st === 403 || st === 422) {
    return { label: "RECHAZADO", ...red, isRejected: true };
  }
  if (qs === "CRT" || qs === "PRS") {
    return { label: "PENDIENTE", ...amber, isPending: true };
  }
  if (st === 202) {
    return { label: "ANULADO", ...red, isAnulado: true };
  }
  return { label: "VENDIDO", ...green, isSold: true };
}

export default function TiemposVendidosV2Modal({
  visible,
  onClose,
  tickets = [],
  loading = false,
  selectedTicket = null,
  selectedSorteo = null,
  selectedDraw = null,
  onSelectTicket,
  onCopyTicketPlays,
  onVoidTicket,
  onReprintTicket,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [showModal, setShowModal] = useState(visible);
  const [loadingTicketId, setLoadingTicketId] = useState(null);
  const [loadingAction, setLoadingAction] = useState(null); // "select" | "reprint" | "copy"
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-360)).current;

  useEffect(() => {
    if (visible) {
      setLoadingTicketId(null);
      setLoadingAction(null);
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

  const executeClose = () => {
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

  const handleClose = () => {
    if (loadingTicketId) return;
    executeClose();
  };

  const handleSelect = async (item) => {
    if (loadingTicketId) return;
    setLoadingTicketId(item.id);
    setLoadingAction("select");
    try {
      if (onSelectTicket) {
        const res = await onSelectTicket(item);
        if (res !== false) {
          executeClose();
        }
      } else {
        executeClose();
      }
    } catch (err) {
      console.error("Error al seleccionar tiquete:", err);
    } finally {
      setLoadingTicketId(null);
      setLoadingAction(null);
    }
  };

  const handleReprint = async (item) => {
    if (loadingTicketId) return;
    setLoadingTicketId(item.id);
    setLoadingAction("reprint");
    try {
      if (onReprintTicket) {
        const res = await onReprintTicket(item);
        if (res !== false) {
          executeClose();
        }
      } else {
        executeClose();
      }
    } catch (err) {
      console.error("Error al reimprimir tiquete:", err);
    } finally {
      setLoadingTicketId(null);
      setLoadingAction(null);
    }
  };

  const handleCopy = async (item) => {
    if (loadingTicketId) return;
    setLoadingTicketId(item.id);
    setLoadingAction("copy");
    try {
      if (onCopyTicketPlays) {
        const res = await onCopyTicketPlays(item);
        if (res !== false) {
          executeClose();
        }
      } else {
        executeClose();
      }
    } catch (err) {
      console.error("Error al copiar jugadas del tiquete:", err);
    } finally {
      setLoadingTicketId(null);
      setLoadingAction(null);
    }
  };

  const renderTicketCard = (item, index) => {
    const esSeleccionado = selectedTicket?.id === item.id;
    const isLoadingThis = loadingTicketId === item.id;
    const badge = resolveTicketBadge(item, theme.isDarkMode);
    const totalAmt = Number(item?.totals?.amount ?? item?.totalAmount ?? 0);
    const dateVal = item.updatedAt || item.createdAt;
    const canVoid =
      (item.queueStatus === "FNS" && Number(item.status) === 201) ||
      (!item.queueStatus && Number(item.status) === 201);

    return (
      <Pressable
        key={item.id || index}
        disabled={Boolean(loadingTicketId)}
        onPress={() => handleSelect(item)}
        style={[
          styles.mobileItemCard,
          esSeleccionado && {
            borderColor: theme.isDarkMode
              ? theme.colors.borderStrong
              : primaryColor,
            backgroundColor: theme.isDarkMode
              ? theme.accentTint
              : `${primaryColor}08`,
          },
          loadingTicketId && !isLoadingThis && {
            opacity: 0.5,
          },
          isLoadingThis && {
            borderColor: theme.isDarkMode
              ? theme.colors.borderStrong
              : primaryColor,
            backgroundColor: theme.isDarkMode
              ? theme.accentTint
              : `${primaryColor}06`,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <View style={styles.itemTopRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={styles.mobileItemCodeText}>
                Código: #{item.id || ""}
              </Text>
              {item.code ? (
                <Text style={styles.refCodeText}>({item.code})</Text>
              ) : null}
            </View>

            <View
              style={[
                styles.statusPill,
                { backgroundColor: badge.bg, borderColor: badge.border },
              ]}
            >
              <Text style={[styles.statusPillText, { color: badge.text }]}>
                {badge.label}
              </Text>
            </View>
          </View>

          <View style={styles.clientAmountRow}>
            <Text style={styles.mobileItemClientText} numberOfLines={1}>
              Cliente: {item.clientName || "Sin nombre"}
            </Text>
            <Text style={[styles.amountText, { color: accentColor }]}>
              ₡{totalAmt.toLocaleString()}
            </Text>
          </View>

          {dateVal && (
            <View style={styles.itemDateRow}>
              <MaterialIcons
                name="schedule"
                size={13}
                color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
              />
              <Text style={styles.mobileItemDateText}>
                {formatDateLocal(dateVal, "dd/MM/yyyy hh:mm:ss a")}
              </Text>
            </View>
          )}

          {/* Botones de Acción Rápida */}
          <View style={styles.quickActionsBar}>
            {onReprintTicket && badge.isSold && (
              <TouchableOpacity
                style={[
                  styles.quickActionBtn,
                  isLoadingThis &&
                    loadingAction === "reprint" && {
                      borderColor: theme.isDarkMode
                        ? theme.colors.borderStrong
                        : primaryColor,
                      backgroundColor: theme.isDarkMode
                        ? theme.accentTint
                        : `${primaryColor}12`,
                    },
                ]}
                disabled={Boolean(loadingTicketId)}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  handleReprint(item);
                }}
              >
                {isLoadingThis && loadingAction === "reprint" ? (
                  <ActivityIndicator size={13} color={accentColor} />
                ) : (
                  <MaterialIcons name="print" size={15} color={accentColor} />
                )}
                <Text style={[styles.quickActionText, { color: accentColor }]}>
                  {isLoadingThis && loadingAction === "reprint"
                    ? "Cargando..."
                    : "Reimprimir"}
                </Text>
              </TouchableOpacity>
            )}

            {onCopyTicketPlays && (
              <TouchableOpacity
                style={[
                  styles.quickActionBtn,
                  isLoadingThis &&
                    loadingAction === "copy" && {
                      borderColor: theme.isDarkMode
                        ? theme.colors.borderStrong
                        : primaryColor,
                      backgroundColor: theme.isDarkMode
                        ? theme.accentTint
                        : `${primaryColor}12`,
                    },
                ]}
                disabled={Boolean(loadingTicketId)}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  handleCopy(item);
                }}
              >
                {isLoadingThis && loadingAction === "copy" ? (
                  <ActivityIndicator
                    size={13}
                    color={theme.isDarkMode ? theme.colors.text : "#334155"}
                  />
                ) : (
                  <MaterialIcons
                    name="content-copy"
                    size={14}
                    color={theme.isDarkMode ? theme.colors.text : "#334155"}
                  />
                )}
                <Text style={styles.quickActionText}>
                  {isLoadingThis && loadingAction === "copy"
                    ? "Copiando..."
                    : "Copiar"}
                </Text>
              </TouchableOpacity>
            )}

            {onVoidTicket && canVoid && (
              <TouchableOpacity
                style={[styles.quickActionBtn, styles.voidActionBtn]}
                disabled={Boolean(loadingTicketId)}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  onVoidTicket(item);
                  handleClose();
                }}
              >
                <MaterialIcons
                  name="delete-outline"
                  size={15}
                  color={theme.isDarkMode ? "#F87171" : "#DC2626"}
                />
                <Text
                  style={[
                    styles.quickActionText,
                    { color: theme.isDarkMode ? "#F87171" : "#DC2626" },
                  ]}
                >
                  Anular
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {badge.isAnulado && (
          <View style={styles.anuladoBadge} pointerEvents="none">
            <Text style={styles.anuladoText}>ANULADO</Text>
          </View>
        )}

        {/* Loading Overlay en la tarjeta seleccionada */}
        {isLoadingThis && (
          <View
            style={[
              styles.cardLoadingOverlay,
              theme.isDarkMode && { backgroundColor: "rgba(20, 20, 24, 0.90)" },
            ]}
            pointerEvents="none"
          >
            <View
              style={[
                styles.loadingBadgeBox,
                {
                  borderColor: theme.isDarkMode
                    ? theme.colors.borderStrong
                    : `${primaryColor}40`,
                },
              ]}
            >
              <ActivityIndicator size="small" color={accentColor} />
              <Text style={[styles.cardLoadingText, { color: accentColor }]}>
                {loadingAction === "reprint"
                  ? "Cargando para reimpresión..."
                  : loadingAction === "copy"
                    ? "Copiando jugadas..."
                    : "Cargando tiquete..."}
              </Text>
            </View>
          </View>
        )}
      </Pressable>
    );
  };

  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH = Platform.OS === "web" ? height * 0.85 : height - 56;
    const listMaxH = Math.max(200, Math.min(height * 0.65, dialogMaxH - 145));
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
              width: 420,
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
                    name="format-list-numbered"
                    size={22}
                    color={accentColor}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View
                    style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                  >
                    <Text style={styles.webTitle} numberOfLines={1}>
                      TIQUETES VENDIDOS
                    </Text>
                    {(loading || loadingTicketId) && (
                      <ActivityIndicator size="small" color={accentColor} />
                    )}
                  </View>
                  {(selectedDraw?.label || selectedSorteo?.name) && (
                    <Text style={styles.webSubtitle} numberOfLines={1}>
                      {selectedSorteo?.name ? `${selectedSorteo.name} • ` : ""}
                      {selectedDraw?.label || selectedDraw?.drawDay || ""}
                    </Text>
                  )}
                </View>
              </View>

              <TouchableOpacity
                onPress={handleClose}
                style={[
                  styles.closeButton,
                  loadingTicketId && { opacity: 0.5 },
                ]}
                disabled={Boolean(loadingTicketId)}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name="close"
                  size={18}
                  color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                />
              </TouchableOpacity>
            </View>

            <View style={{ maxHeight: listMaxH }}>
              <ScrollView
                contentContainerStyle={{ paddingHorizontal: 4 }}
                showsVerticalScrollIndicator={false}
              >
                {tickets.map((item, idx) => renderTicketCard(item, idx))}
                {tickets.length === 0 && (
                  <View style={styles.emptyContainer}>
                    {loading ? (
                      <>
                        <ActivityIndicator size="small" color={accentColor} />
                        <Text style={styles.emptyText}>
                          Cargando tiquetes vendidos...
                        </Text>
                      </>
                    ) : (
                      <>
                        <MaterialIcons
                          name="receipt-long"
                          size={38}
                          color={
                            theme.isDarkMode
                              ? theme.colors.borderStrong
                              : "#CBD5E1"
                          }
                        />
                        <Text style={styles.emptyText}>
                          No hay tiquetes vendidos
                        </Text>
                      </>
                    )}
                  </View>
                )}
              </ScrollView>
            </View>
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
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            disabled={Boolean(loadingTicketId)}
          />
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
                  name="format-list-numbered"
                  size={19}
                  color={accentColor}
                />
              </View>
              <View style={{ flex: 1 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Text style={styles.mobileTitle} numberOfLines={1}>
                    TIQUETES VENDIDOS
                  </Text>
                  {(loading || loadingTicketId) && (
                    <ActivityIndicator size="small" color={accentColor} />
                  )}
                </View>
                {(selectedDraw?.label || selectedSorteo?.name) && (
                  <Text style={styles.mobileSubtitle} numberOfLines={1}>
                    {selectedSorteo?.name ? `${selectedSorteo.name} • ` : ""}
                    {selectedDraw?.label || selectedDraw?.drawDay || ""}
                  </Text>
                )}
              </View>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={[
                styles.closeButton,
                loadingTicketId && { opacity: 0.5 },
              ]}
              disabled={Boolean(loadingTicketId)}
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

          <ScrollView
            style={{ maxHeight: height * 0.65 }}
            contentContainerStyle={{ paddingBottom: 16 }}
            showsVerticalScrollIndicator={false}
          >
            {tickets.map((item, idx) => renderTicketCard(item, idx))}
            {tickets.length === 0 && (
              <View style={styles.emptyContainer}>
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color={accentColor} />
                    <Text style={styles.emptyText}>
                      Cargando tiquetes vendidos...
                    </Text>
                  </>
                ) : (
                  <>
                    <MaterialIcons
                      name="receipt-long"
                      size={42}
                      color={
                        theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"
                      }
                    />
                    <Text style={styles.emptyText}>
                      No hay tiquetes vendidos
                    </Text>
                  </>
                )}
              </View>
            )}
          </ScrollView>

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
  webSubtitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 1,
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
    marginTop: 14,
    marginBottom: 4,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginRight: 8,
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
  mobileSubtitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 1,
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
  mobileItemCard: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    marginBottom: 8,
    position: "relative",
    overflow: "hidden",
  },
  itemTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  mobileItemCodeText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  refCodeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  clientAmountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  mobileItemClientText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    flex: 1,
    paddingRight: 8,
  },
  amountText: {
    fontSize: 15,
    fontWeight: "800",
  },
  itemDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  mobileItemDateText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  quickActionsBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    flexWrap: "wrap",
  },
  quickActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  voidActionBtn: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  quickActionText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  anuladoBadge: {
    position: "absolute",
    bottom: "20%",
    right: "-15%",
    transform: [{ rotate: "-30deg" }],
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    paddingHorizontal: 70,
    paddingVertical: 4,
    zIndex: 10,
  },
  anuladoText: {
    color: "#DC2626",
    fontWeight: "bold",
    fontSize: 14,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 36,
    gap: 8,
  },
  emptyText: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 14,
  },
  cardLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 255, 255, 0.90)",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
    padding: 8,
  },
  loadingBadgeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 3,
  },
  cardLoadingText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
