/* global document */
import React, { useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  StatusBar,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { parseViolationDetails } from "../../utils/v2/restrictionViolationUtils";

let ReactDOM = null;
if (Platform.OS === "web") {
  try {
    ReactDOM = require("react-dom");
  } catch (_e) {
    ReactDOM = null;
  }
}

export default function RestringidoAvisoV2Modal({
  visible,
  onClose,
  onAcceptRemove,
  onAcceptAvailable,
  violations = [],
  canAcceptAvailable = false,
  availableActionLabel = "ACEPTAR DISPONIBLE",
  hasZeroAvailableInMixed = false,
  title = "Límite de venta superado",
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-340)).current;
  const isActionPendingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      isActionPendingRef.current = false;
      setShowModal(true);
      if (!isWeb) {
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        slideAnim.setValue(-340);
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
          toValue: -360,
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
        isActionPendingRef.current = false;
      });
    } else {
      setShowModal(false);
      isActionPendingRef.current = false;
    }
  }, [visible, isWeb]);

  const triggerAction = (callback) => {
    if (isActionPendingRef.current) return;
    isActionPendingRef.current = true;

    const finish = () => {
      if (callback) {
        callback();
      } else if (onClose) {
        onClose();
      }
    };

    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -360,
          duration: 180,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 160,
          delay: 30,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowModal(false);
        isActionPendingRef.current = false;
        finish();
      });
    } else {
      isActionPendingRef.current = false;
      finish();
    }
  };

  const list = Array.isArray(violations) ? violations : [];

  const getConsentInstruction = () => {
    if (canAcceptAvailable) {
      if (list.length <= 1) {
        return "Puede conservar la jugada con el monto disponible o eliminarla de la lista.";
      }
      if (hasZeroAvailableInMixed) {
        return "Puede ajustar las jugadas con saldo disponible (las de ₡0 se eliminarán) o eliminar todas las afectadas.";
      }
      return "Puede conservar las jugadas con su monto disponible o eliminarlas de la lista.";
    }
    if (list.length <= 1) {
      return "La jugada que supera el límite será eliminada de la lista al aceptar.";
    }
    return "Las jugadas que superan el límite serán eliminadas de la lista al aceptar.";
  };

  const renderViolationsList = () => (
    <ScrollView
      style={{ maxHeight: isWeb ? height * 0.5 : height * 0.48 }}
      showsVerticalScrollIndicator={false}
    >
      {list.length === 0 ? (
        <View style={styles.contentBox}>
          <View style={styles.metricRowNeutral}>
            <Text style={styles.metricLabelNeutral}>
              Una o más jugadas superan el límite disponible en este sorteo.
            </Text>
          </View>
        </View>
      ) : (
        list.map((v, idx) => {
          const d = parseViolationDetails(v);
          const hasStructuredMetrics =
            d.limitNum !== null ||
            d.currentNum !== null ||
            d.wouldBeNum !== null;
          const hasAvailable = d.availableNum > 0;

          return (
            <View key={idx} style={styles.violationCard}>
              <View style={styles.violationTopRow}>
                <View style={styles.topBadgesLeft}>
                  {d.selectionDisplay ? (
                    <View style={styles.selectionBadge}>
                      <Text style={styles.selectionBadgeText}>
                        {d.selectionDisplay}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.betTypeBadge}>
                    <Text style={styles.betTypeBadgeText}>{d.betType}</Text>
                  </View>
                </View>
                {d.scopeLabel ? (
                  <View style={styles.scopeChip}>
                    <Text style={styles.scopeChipText}>{d.scopeLabel}</Text>
                  </View>
                ) : null}
              </View>

              {hasStructuredMetrics ? (
                <View style={styles.metricsGroup}>
                  {d.limitNum !== null ? (
                    <View style={styles.metricRowNeutral}>
                      <Text style={styles.metricLabelNeutral}>
                        Tope permitido:
                      </Text>
                      <Text style={styles.metricValueNeutral} numberOfLines={1}>
                        ₡{d.limitNum.toLocaleString()}
                      </Text>
                    </View>
                  ) : null}

                  {d.currentNum !== null ? (
                    <View style={styles.metricRowNeutral}>
                      <Text style={styles.metricLabelNeutral}>Ya vendido:</Text>
                      <Text style={styles.metricValueNeutral} numberOfLines={1}>
                        ₡{d.currentNum.toLocaleString()}
                      </Text>
                    </View>
                  ) : null}

                  {d.wouldBeNum !== null ? (
                    <View
                      style={[
                        styles.metricRowExceeded,
                        theme.isDarkMode && {
                          backgroundColor: "rgba(234, 88, 12, 0.16)",
                          borderColor: "rgba(251, 146, 60, 0.35)",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.metricLabelExceeded,
                          theme.isDarkMode && { color: "#FDBA74" },
                        ]}
                      >
                        Esta venta llegaría a:
                      </Text>
                      <Text
                        style={[
                          styles.metricValueExceeded,
                          theme.isDarkMode && { color: "#FB923C" },
                        ]}
                        numberOfLines={1}
                      >
                        ₡{d.wouldBeNum.toLocaleString()}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={styles.metricRowNeutral}>
                  <Text style={styles.bodyTextFallback}>
                    {d.message ||
                      `La jugada (${d.selectionDisplay || d.betType}) supera el límite permitido.`}
                  </Text>
                </View>
              )}

              <View
                style={[
                  styles.availableBox,
                  hasAvailable
                    ? styles.availableBoxPositive
                    : styles.availableBoxZero,
                ]}
              >
                <Text
                  style={[
                    styles.availableLabel,
                    hasAvailable
                      ? styles.availableLabelPositive
                      : [
                          styles.availableLabelZero,
                          theme.isDarkMode && { color: "#FCA5A5" },
                        ],
                  ]}
                >
                  Disponible:
                </Text>
                <Text
                  style={[
                    styles.availableValue,
                    hasAvailable
                      ? styles.availableValuePositive
                      : styles.availableValueZero,
                  ]}
                  numberOfLines={1}
                >
                  ₡{d.availableNum.toLocaleString()}
                </Text>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );

  const renderFooterActions = (isWebLayout) => (
    <View style={styles.footerContainer}>
      <Text style={styles.consentHintText}>{getConsentInstruction()}</Text>

      {canAcceptAvailable ? (
        <View style={[styles.actionsRow, isWebLayout && styles.actionsRowWeb]}>
          <TouchableOpacity
            style={styles.removeBtn}
            onPress={() => triggerAction(onAcceptRemove || onClose)}
            activeOpacity={0.75}
          >
            <MaterialIcons
              name="delete-outline"
              size={16}
              color={theme.isDarkMode ? "#F87171" : "#DC2626"}
            />
            <Text style={styles.removeBtnText}>ELIMINAR</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.acceptAvailableBtn}
            onPress={() => triggerAction(onAcceptAvailable)}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="check-circle-outline"
              size={16}
              color="#FFFFFF"
            />
            <Text style={styles.acceptAvailableBtnText} numberOfLines={1}>
              {availableActionLabel || "ACEPTAR DISPONIBLE"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.actionsRow, isWebLayout && styles.actionsRowWeb]}>
          <TouchableOpacity
            style={[
              styles.acceptOnlyBtn,
              isWebLayout && styles.acceptOnlyBtnWeb,
            ]}
            onPress={() => triggerAction(onAcceptRemove || onClose)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="check" size={17} color="#FFFFFF" />
            <Text style={styles.acceptOnlyBtnText}>ACEPTAR</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  if (isWeb) {
    if (!visible) return null;

    const webContent = (
      <View style={styles.webOverlay}>
        <View style={styles.webBackdrop} />
        <View style={[styles.webCard, { maxHeight: height * 0.85 }]}>
          <View style={[styles.webHeaderRow, { justifyContent: "space-between" }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: theme.isDarkMode
                      ? "rgba(239, 68, 68, 0.16)"
                      : "#FEF2F2",
                  },
                ]}
              >
                <MaterialIcons
                  name="warning"
                  size={20}
                  color={theme.isDarkMode ? "#F87171" : "#DC2626"}
                />
              </View>
              <Text style={styles.webTitle}>{title.toUpperCase()}</Text>
            </View>
            <TouchableOpacity
              onPress={() => triggerAction(onClose || onAcceptRemove)}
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

          {renderViolationsList()}

          {renderFooterActions(true)}
        </View>
      </View>
    );

    if (ReactDOM && typeof document !== "undefined" && document.body) {
      return ReactDOM.createPortal(webContent, document.body);
    }

    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        {webContent}
      </Modal>
    );
  }

  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      statusBarTranslucent={true}
      animationType="none"
      onRequestClose={() => {}}
    >
      <View style={styles.overlayMobileContainer}>
        <Animated.View
          pointerEvents="auto"
          style={[styles.backdrop, { opacity: backdropAnim }]}
        />

        <Animated.View
          style={[
            styles.modalCardMobile,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: theme.isDarkMode
                      ? "rgba(239, 68, 68, 0.16)"
                      : "#FEF2F2",
                  },
                ]}
              >
                <MaterialIcons
                  name="warning"
                  size={19}
                  color={theme.isDarkMode ? "#F87171" : "#DC2626"}
                />
              </View>
              <Text style={styles.mobileTitle} numberOfLines={1}>
                {title.toUpperCase()}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => triggerAction(onClose || onAcceptRemove)}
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

          {renderViolationsList()}

          {renderFooterActions(false)}

          <View style={styles.handleBar} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  webOverlay: {
    ...StyleSheet.absoluteFillObject,
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
    }),
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    zIndex: 99999999,
  },
  webBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  webCard: {
    marginTop: 74,
    marginRight: 20,
    width: 420,
    maxWidth: "92%",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 24,
    zIndex: 1,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  webTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: 0.3,
    flex: 1,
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
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    paddingHorizontal: 18,
    paddingTop:
      Platform.OS === "ios"
        ? 52
        : Platform.OS === "android"
          ? (StatusBar.currentHeight || 24) + 12
          : 20,
    paddingBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 12,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 2,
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
    flex: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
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
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: 0.3,
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },
  contentBox: {
    paddingVertical: 6,
  },
  violationCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  violationTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 10,
  },
  topBadgesLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    flex: 1,
  },
  selectionBadge: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  selectionBadgeText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
  betTypeBadge: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  betTypeBadgeText: {
    color: "#DC2626",
    fontSize: 11,
    fontWeight: "800",
  },
  scopeChip: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  scopeChipText: {
    fontSize: 11,
    color: "#475569",
    fontWeight: "700",
  },
  metricsGroup: {
    gap: 6,
  },
  metricRowNeutral: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  metricLabelNeutral: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  metricValueNeutral: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  metricRowExceeded: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  metricLabelExceeded: {
    fontSize: 13,
    fontWeight: "700",
    color: "#9A3412",
  },
  metricValueExceeded: {
    fontSize: 14,
    fontWeight: "900",
    color: "#C2410C",
  },
  bodyTextFallback: {
    fontSize: 13,
    color: "#334155",
    lineHeight: 19,
    flex: 1,
  },
  availableBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 8,
  },
  availableBoxPositive: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  availableBoxZero: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  availableLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  availableLabelPositive: {
    color: "#065F46",
  },
  availableLabelZero: {
    color: "#991B1B",
  },
  availableValue: {
    fontSize: 15,
    fontWeight: "900",
  },
  availableValuePositive: {
    color: "#059669",
  },
  availableValueZero: {
    color: "#DC2626",
  },
  footerContainer: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  consentHintText: {
    fontSize: 12,
    color: "#475569",
    lineHeight: 17,
    marginBottom: 12,
    fontWeight: "500",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  actionsRowWeb: {
    justifyContent: "flex-end",
  },
  removeBtn: {
    flex: 1,
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 8,
    paddingHorizontal: 12,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  removeBtnText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "800",
  },
  acceptAvailableBtn: {
    flex: 1.35,
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#16A34A",
    borderRadius: 8,
    paddingHorizontal: 14,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  acceptAvailableBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  acceptOnlyBtn: {
    flex: 1,
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#DC2626",
    borderRadius: 8,
    paddingHorizontal: 20,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  acceptOnlyBtnWeb: {
    flex: 0,
    minWidth: 140,
  },
  acceptOnlyBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
});
