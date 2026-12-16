import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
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
import { useKeypad, KeypadModalDock } from "../../context/KeypadContext";

export function ScopeBadge({ scope, style }) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const isDark = Boolean(theme?.isDarkMode);

  let iconName = "public";
  let label = "Global";
  let badgeBg = isDark ? "rgba(59, 130, 246, 0.16)" : "#EFF6FF";
  let badgeColor = isDark ? "#60A5FA" : "#2563EB";

  const scopeStr = String(scope || "").toLowerCase();
  switch (scopeStr) {
    case "global":
    case "":
      iconName = "public";
      label = "Global";
      badgeBg = isDark ? "rgba(59, 130, 246, 0.16)" : "#EFF6FF";
      badgeColor = isDark ? "#60A5FA" : "#2563EB";
      break;
    case "group":
    case "grupal":
      iconName = "group";
      label = "Grupal";
      badgeBg = isDark ? "rgba(168, 85, 247, 0.16)" : "#F3E8FF";
      badgeColor = isDark ? "#C084FC" : "#7E22CE";
      break;
    case "user":
    case "usuario":
    case "individual":
    case "individuo":
      iconName = "person";
      label = "Individual";
      badgeBg = isDark ? "rgba(34, 197, 94, 0.16)" : "#ECFDF5";
      badgeColor = isDark ? "#34D399" : "#059669";
      break;
    default:
      iconName = "info-outline";
      label = scope || "General";
      badgeBg = isDark ? theme.colors.surfaceSubtle : "#F1F5F9";
      badgeColor = isDark ? theme.colors.textSecondary : "#475569";
  }

  return (
    <View style={[styles.scopeBadge, { backgroundColor: badgeBg }, style]}>
      <MaterialIcons name={iconName} size={13} color={badgeColor} />
      <Text style={[styles.scopeBadgeText, { color: badgeColor }]}>{label}</Text>
    </View>
  );
}

/**
 * Agrupa las reglas por (número/selección, modalidad) y conserva únicamente
 * la restricción con el menor valor aplicable (menor disponible y, en empate, menor tope).
 * Además, si existe una restricción "ALL" que cubre un número específico con un disponible
 * menor o igual, se omite la regla del número específico (solo se muestran números con
 * disponible estrictamente menor al de "ALL").
 */
export function filterLowestRestrictionRules(rawRules = []) {
  if (!Array.isArray(rawRules) || rawRules.length === 0) return [];

  const getRuleMetrics = (r) => {
    const sold = Number(r?.sold ?? r?.usedAmount ?? r?.used ?? 0);
    const limit = Number(r?.limit ?? r?.maxAmount ?? 0);
    const available =
      r?.available !== undefined && r?.available !== null
        ? Number(r.available)
        : r?.remainingAmount !== undefined && r?.remainingAmount !== null
        ? Number(r.remainingAmount)
        : Math.max(0, limit - sold);
    return { sold, limit, available };
  };

  const isStrictlySmaller = (mCandidate, mCurrent) =>
    mCandidate.available < mCurrent.available ||
    (mCandidate.available === mCurrent.available &&
      mCandidate.limit < mCurrent.limit);

  const groupedMap = new Map();

  rawRules.forEach((rule) => {
    if (!rule) return;
    const rawNum = rule.number ?? rule.selection ?? rule.restricted ?? "ALL";
    const numStr = String(rawNum).trim();
    const numKey = numStr.toUpperCase() === "ALL" ? "ALL" : numStr;
    const betTypeKey = String(rule.betType ?? rule.limitType ?? "ALL")
      .trim()
      .toUpperCase();
    const groupKey = `${numKey}__${betTypeKey}`;

    if (!groupedMap.has(groupKey)) {
      groupedMap.set(groupKey, { rule, numKey, betTypeKey });
      return;
    }

    const existing = groupedMap.get(groupKey);
    const mRule = getRuleMetrics(rule);
    const mExisting = getRuleMetrics(existing.rule);

    if (isStrictlySmaller(mRule, mExisting)) {
      groupedMap.set(groupKey, { rule, numKey, betTypeKey });
    }
  });

  const result = [];
  const allAllEntry = groupedMap.get("ALL__ALL") || null;

  groupedMap.forEach(({ rule, numKey, betTypeKey }) => {
    const mRule = getRuleMetrics(rule);

    const governingEntries = [];
    if (numKey !== "ALL") {
      const sameBetAll = groupedMap.get(`ALL__${betTypeKey}`);
      if (sameBetAll) governingEntries.push(sameBetAll);
      if (allAllEntry) governingEntries.push(allAllEntry);
      if (betTypeKey !== "ALL") {
        const sameNumAllBet = groupedMap.get(`${numKey}__ALL`);
        if (sameNumAllBet) governingEntries.push(sameNumAllBet);
      }
    } else if (betTypeKey !== "ALL" && allAllEntry) {
      governingEntries.push(allAllEntry);
    }

    const isDominatedByBroaderRule = governingEntries.some((gov) => {
      const mGov = getRuleMetrics(gov.rule);
      return mRule.available >= mGov.available;
    });

    if (!isDominatedByBroaderRule) {
      result.push(rule);
    }
  });

  return result;
}

export default function RestringidosV2Modal({
  visible,
  onClose,
  selectedSorteo = null,
  drawId = null,
  draw = null,
  onSelectNumero = null,
  forceBottomSheet = false,
}) {
  const { theme, desktopDrawerOffset = 0 } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { apiCall } = useV2Catalog();
  const {
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
  } = useKeypad();

  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = !forceBottomSheet && width > 710;

  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(height || 600)).current;

  // Estado de datos
  const [loading, setLoading] = useState(false);
  const [rules, setRules] = useState([]);
  const [rulesDate, setRulesDate] = useState("");
  const [errorMsg, setErrorMsg] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef(null);
  const [showGeneralLimits, setShowGeneralLimits] = useState(false);

  const resolvedDrawId = useMemo(() => {
    return (
      drawId ||
      draw?.id ||
      selectedSorteo?.upcomingDraws?.[0]?.id ||
      null
    );
  }, [drawId, draw, selectedSorteo]);

  const fetchLimits = useCallback(async () => {
    if (!resolvedDrawId) {
      setRules([]);
      setRulesDate("");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiCall({
        path: "/limits/status",
        query: { drawId: resolvedDrawId },
        silent: true,
      });

      const data = res?.data;
      if (data && Array.isArray(data.rules)) {
        setRules(filterLowestRestrictionRules(data.rules));
        setRulesDate(data.date || draw?.drawDay || "");
      } else {
        setRules([]);
        setRulesDate(draw?.drawDay || "");
      }
    } catch (err) {
      console.warn("Error al consultar límites V2:", err);
      if (err?.code === "NOT_FOUND" || err?.status === 404) {
        setRules([]);
        setRulesDate(draw?.drawDay || "");
        setErrorMsg(null);
      } else {
        setErrorMsg(err?.message || "No se pudo obtener el estado de límites.");
        setRules([]);
      }
    } finally {
      setLoading(false);
    }
  }, [resolvedDrawId, apiCall]);

  useEffect(() => {
    if (visible) {
      setSearchText("");
      fetchLimits();
    }
  }, [visible, fetchLimits]);

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      if (!isWeb) {
        backdropAnim.setValue(0);
        slideAnim.setValue(height || 600);
        Animated.parallel([
          Animated.timing(backdropAnim, {
            toValue: 1,
            duration: 180,
            easing: Easing.out(Easing.ease),
            useNativeDriver: Platform.OS !== "web",
          }),
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 260,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== "web",
          }),
        ]).start();
      }
    } else if (showModal && !isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: height || 600,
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
  }, [visible, isWeb, height]);

  useEffect(() => {
    if (!visible && activeFieldId === "restringidos_search") {
      closeKeypad();
    }
  }, [visible, activeFieldId, closeKeypad]);

  useEffect(() => {
    if (visible && isKeypadVisible && activeFieldId !== "restringidos_search") {
      openKeypad({
        fieldId: "restringidos_search",
        value: searchText,
        onChangeText: (v) => {
          setSearchText(v);
          updateValue("restringidos_search", v);
        },
        mode: "alphanumeric",
      });
    }
  }, [visible, isKeypadVisible]);

  const handleClose = () => {
    if (activeFieldId === "restringidos_search") {
      closeKeypad();
    }
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: height || 600,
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

  const handleSelectRow = (item) => {
    if (item?.number && item.number !== "ALL" && onSelectNumero) {
      onSelectNumero(item.number);
      handleClose();
    }
  };

  // Filtrado de reglas
  const filteredRules = useMemo(() => {
    if (!searchText.trim()) return rules;
    const q = searchText.trim().toLowerCase();
    return rules.filter((r) => {
      const numMatch = String(r.number || "").toLowerCase().includes(q);
      const betMatch = String(r.betType || "").toLowerCase().includes(q);
      const nameMatch = String(r.ruleName || "").toLowerCase().includes(q);
      const scopeMatch = String(r.scope || "").toLowerCase().includes(q);
      return numMatch || betMatch || nameMatch || scopeMatch;
    });
  }, [rules, searchText]);

  const generalLimits = selectedSorteo?.limits || {};
  const drawLabel =
    draw?.label ||
    draw?.name ||
    (draw?.closesAt
      ? new Date(draw.closesAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null);

  const renderContent = () => {
    return (
      <View style={styles.modalContent}>
        {/* Barra superior de información del sorteo / edición */}
        <View style={styles.sorteoInfoRow}>
          <View style={styles.sorteoInfoLeft}>
            <Text style={styles.sorteoNameText} numberOfLines={1}>
              {selectedSorteo?.name || "SORTEO"}
            </Text>
            {drawLabel ? (
              <View style={styles.editionBadge}>
                <MaterialIcons
                  name="schedule"
                  size={12}
                  color={theme.isDarkMode ? theme.colors.icon : "#475569"}
                />
                <Text style={styles.editionBadgeText}>{drawLabel}</Text>
              </View>
            ) : null}
            {rulesDate ? (
              <View style={styles.dateBadge}>
                <MaterialIcons
                  name="event"
                  size={12}
                  color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                />
                <Text style={styles.dateBadgeText}>{rulesDate}</Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity
            onPress={() => setShowGeneralLimits((prev) => !prev)}
            style={styles.toggleLimitsBtn}
            activeOpacity={0.7}
          >
            <Text style={styles.toggleLimitsBtnText}>
              {showGeneralLimits ? "Ocultar" : "Topes"}
            </Text>
            <MaterialIcons
              name={showGeneralLimits ? "expand-less" : "expand-more"}
              size={15}
              color={accentColor}
            />
          </TouchableOpacity>
        </View>

        {/* Acordeón de Límites Generales del Sorteo */}
        {showGeneralLimits && (
          <View style={styles.limitsGrid}>
            <View style={styles.limitItem}>
              <Text style={styles.limitItemLabel}>APUESTA MÍN.</Text>
              <Text style={styles.limitItemValue}>
                ₡{Number(generalLimits.minBet || 100).toLocaleString()}
              </Text>
            </View>
            <View style={styles.limitItem}>
              <Text style={styles.limitItemLabel}>APUESTA MÁX.</Text>
              <Text style={styles.limitItemValue}>
                ₡{Number(generalLimits.maxBet || 50000).toLocaleString()}
              </Text>
            </View>
            <View style={styles.limitItem}>
              <Text style={styles.limitItemLabel}>PASO</Text>
              <Text style={styles.limitItemValue}>
                ₡{Number(generalLimits.step || 100).toLocaleString()}
              </Text>
            </View>
          </View>
        )}

        {/* Buscador estandarizado V2 */}
        <View
          style={[
            styles.searchContainer,
            isSearchFocused && { borderColor: accentColor },
          ]}
        >
          <MaterialIcons
            name="search"
            size={18}
            color={
              isSearchFocused
                ? accentColor
                : theme.isDarkMode
                  ? theme.colors.textMuted
                  : "#94A3B8"
            }
            style={styles.searchIcon}
          />
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            placeholder="Buscar número o modalidad..."
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            showSoftInputOnFocus={false}
            inputMode="none"
            value={searchText}
            onChangeText={(t) => {
              setSearchText(t);
              updateValue("restringidos_search", t);
            }}
            onFocus={() => {
              setIsSearchFocused(true);
              if (Platform.OS !== "web" || !isWeb || isKeypadVisible) {
                openKeypad({
                  fieldId: "restringidos_search",
                  value: searchText,
                  onChangeText: (v) => {
                    setSearchText(v);
                    updateValue("restringidos_search", v);
                  },
                  mode: "alphanumeric",
                });
              }
            }}
            onBlur={() => setIsSearchFocused(false)}
            autoCapitalize="characters"
          />
          {searchText.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchText("");
                updateValue("restringidos_search", "");
                searchInputRef.current?.focus();
              }}
              style={styles.searchClearBtn}
              activeOpacity={0.7}
            >
              <MaterialIcons
                name="cancel"
                size={18}
                color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
              />
            </TouchableOpacity>
          )}
          {isWeb && (
            <TouchableOpacity
              style={[
                styles.keypadToggleBtn,
                isKeypadVisible &&
                  activeFieldId === "restringidos_search" &&
                  styles.keypadToggleBtnActive,
              ]}
              onPress={() =>
                toggleKeypad({
                  fieldId: "restringidos_search",
                  value: searchText,
                  onChangeText: (v) => {
                    setSearchText(v);
                    updateValue("restringidos_search", v);
                  },
                  mode: "alphanumeric",
                })
              }
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityLabel="Mostrar teclado alfanumérico"
            >
              <MaterialIcons
                name="keyboard"
                size={18}
                color={
                  isKeypadVisible && activeFieldId === "restringidos_search"
                    ? accentColor
                    : theme.isDarkMode
                      ? theme.colors.icon
                      : "#64748B"
                }
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Encabezado de la tabla con estética V1/V2 */}
        <View style={[styles.tableHeaderRow, { backgroundColor: primaryColor }]}>
          <Text style={[styles.headerColText, { width: 50 }]}>Nº</Text>
          <Text style={[styles.headerColText, { width: 84, textAlign: "center" }]}>
            MODALIDAD
          </Text>
          <Text style={[styles.headerColText, { flex: 1, textAlign: "right" }]}>
            DISPONIBLE
          </Text>
          <Text style={[styles.headerColText, { width: 88, textAlign: "center" }]}>
            ALCANCE
          </Text>
        </View>

        {/* Cuerpo de la tabla con scroll */}
        <View
          style={[
            styles.tableBodyWrapper,
            isWeb
              ? {
                  height:
                    Platform.OS === "web"
                      ? Math.max(
                          140,
                          Math.max(320, height - 74 - 55) -
                            (showGeneralLimits ? 304 : 252),
                        )
                      : Math.max(
                          120,
                          Math.max(280, height - 120) -
                            (showGeneralLimits ? 314 : 262),
                        ),
                  minHeight: 120,
                  maxHeight:
                    Platform.OS === "web"
                      ? Math.max(
                          140,
                          Math.max(320, height - 74 - 55) -
                            (showGeneralLimits ? 304 : 252),
                        )
                      : Math.max(
                          120,
                          Math.max(280, height - 120) -
                            (showGeneralLimits ? 314 : 262),
                        ),
                }
              : {
                  minHeight: isKeypadVisible
                    ? Math.max(180, height - 282 - 220)
                    : Math.max(360, height * 0.6),
                  maxHeight: isKeypadVisible
                    ? Math.max(200, height - 282 - 200)
                    : Math.max(440, height * 0.7),
                },
          ]}
        >
          {loading ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="small" color={accentColor} />
              <Text style={styles.emptyText}>
                Consultando disponibilidad de límites...
              </Text>
            </View>
          ) : errorMsg ? (
            <View style={styles.emptyContainer}>
              <MaterialIcons
                name="error-outline"
                size={32}
                color={theme.isDarkMode ? "#F87171" : "#EF4444"}
              />
              <Text
                style={[
                  styles.emptyTitle,
                  { color: theme.isDarkMode ? "#F87171" : "#EF4444" },
                ]}
              >
                Error al consultar
              </Text>
              <Text style={styles.emptySubtitle}>{errorMsg}</Text>
              <TouchableOpacity
                onPress={fetchLimits}
                style={[styles.retryBtn, { backgroundColor: primaryColor }]}
              >
                <Text style={styles.retryBtnText}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          ) : filteredRules.length === 0 ? (
            <View style={styles.emptyContainer}>
              <MaterialIcons
                name="check-circle-outline"
                size={36}
                color={theme.isDarkMode ? theme.colors.borderStrong : "#CBD5E1"}
              />
              <Text style={styles.emptyTitle}>
                {searchText ? "Sin coincidencias" : "Sin restricciones"}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchText
                  ? `No hay reglas que coincidan con "${searchText}".`
                  : "Todos los números tienen el cupo general disponible para este sorteo."}
              </Text>
            </View>
          ) : (
            <ScrollView
              style={styles.tableScroll}
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
              {filteredRules.map((rule, idx) => {
                const isAlt = idx % 2 === 1;
                const isAll = rule.number === "ALL";
                const sold = Number(rule.sold || 0);
                const limit = Number(rule.limit || 0);
                const available =
                  rule.available !== undefined
                    ? Number(rule.available)
                    : Math.max(0, limit - sold);
                const isExhausted = limit > 0 && available <= 0;

                return (
                  <Pressable
                    key={rule.ruleId ? `${rule.ruleId}-${rule.number}-${idx}` : `${idx}`}
                    onPress={() => handleSelectRow(rule)}
                    style={[
                      styles.tableRow,
                      isAlt && styles.tableRowAlt,
                      !isAll && onSelectNumero && styles.tableRowPressable,
                    ]}
                  >
                    {/* Número */}
                    <View style={{ width: 50, justifyContent: "center" }}>
                      <View
                        style={[
                          styles.numBadge,
                          isAll && styles.numBadgeAll,
                        ]}
                      >
                        <Text
                          style={[
                            styles.numBadgeText,
                            isAll && styles.numBadgeAllText,
                          ]}
                        >
                          {rule.number}
                        </Text>
                      </View>
                    </View>

                    {/* Modalidad */}
                    <View
                      style={{
                        width: 84,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <View style={styles.betTypeChip}>
                        <Text style={styles.betTypeChipText} numberOfLines={1}>
                          {rule.betType || "ALL"}
                        </Text>
                      </View>
                    </View>

                    {/* Disponible (con Límite / Vendido) */}
                    <View
                      style={{
                        flex: 1,
                        alignItems: "flex-end",
                        justifyContent: "center",
                        paddingRight: 6,
                      }}
                    >
                      <Text
                        style={[
                          styles.availableText,
                          isExhausted
                            ? styles.availableTextExhausted
                            : styles.availableTextOk,
                        ]}
                        numberOfLines={1}
                      >
                        {limit > 0 ? `₡${available.toLocaleString()}` : "--"}
                      </Text>
                      {limit > 0 && (
                        <Text style={styles.limitSubText} numberOfLines={1}>
                          {sold > 0
                            ? `Vend: ₡${sold.toLocaleString()}`
                            : `Tope: ₡${limit.toLocaleString()}`}
                        </Text>
                      )}
                    </View>

                    {/* Alcance */}
                    <View
                      style={{
                        width: 88,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <ScopeBadge scope={rule.scope} />
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Resumen al pie de la tabla */}
        <View style={styles.tableFooterBar}>
          <Text style={styles.tableFooterText}>
            {filteredRules.length === rules.length
              ? `${rules.length} ${rules.length === 1 ? "regla activa" : "reglas activas"}`
              : `Mostrando ${filteredRules.length} de ${rules.length}`}
          </Text>
          {onSelectNumero && (
            <Text style={styles.tableFooterHint}>
              Toque un número para seleccionarlo
            </Text>
          )}
        </View>
      </View>
    );
  };

  // --- RENDER ESCRITORIO / PANTALLAS GRANDES (Abajo a la izquierda, igual que SorteoSelector / Venta 1) ---
  if (isWeb) {
    if (!visible) return null;
    const dialogTop = Platform.OS === "web" ? 74 : 42;
    const dialogMaxH =
      Platform.OS === "web"
        ? Math.max(320, height - 74 - 55)
        : Math.max(280, height - 96);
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
              top: dialogTop,
              left: desktopDrawerOffset,
              width: Math.min(420, Math.max(300, width - desktopDrawerOffset - 40)),
              maxHeight: dialogMaxH,
              marginTop: 0,
              marginBottom: 0,
              marginVertical: 0,
              elevation: 8,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 6,
              zIndex: 99999,
            },
          ]}
        >
          <Dialog.Content
            style={{
              marginTop: 0,
              paddingHorizontal: 18,
              paddingTop: 14,
              paddingBottom: 14,
            }}
          >
            {/* Header escritorio */}
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
                >
                  <MaterialIcons name="warning" size={20} color={accentColor} />
                </View>
                <Text style={styles.webTitle}>
                  RESTRINGIDOS DISPONIBLES
                </Text>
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

            {renderContent()}
          </Dialog.Content>
        </Dialog>
        <KeypadModalDock fieldPrefix="restringidos_" />
      </Modal>
    );
  }

  if (!showModal) return null;

  // --- RENDER MÓVIL (Bottom Sheet animado) ---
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
          <View style={styles.handleBar} />

          <View style={styles.mobileHeaderRow}>
            <View style={styles.headerLeft}>
              <View
                style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
              >
                <MaterialIcons name="warning" size={19} color={accentColor} />
              </View>
              <Text style={styles.mobileTitle} numberOfLines={1}>
                {selectedSorteo?.name
                  ? `${selectedSorteo.name} • RESTRINGIDOS`
                  : "RESTRINGIDOS DISPONIBLES"}
              </Text>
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

          {renderContent()}
        </Animated.View>
        <KeypadModalDock fieldPrefix="restringidos_" />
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
    marginBottom: 10,
    gap: 8,
  },
  webTitle: {
    fontWeight: "bold",
    color: "#000000",
    fontSize: 17,
    letterSpacing: 0.3,
  },
  webCloseBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
  },
  overlayMobileContainer: {
    flex: 1,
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
      zIndex: 99999,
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
    maxHeight: "94%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom:
      Platform.OS === "ios" ? 34 : Platform.OS === "android" ? 20 : 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
    ...(Platform.OS === "web" && {
      position: "fixed",
      bottom: 0,
      left: 0,
      right: 0,
      maxWidth: 480,
      marginHorizontal: "auto",
    }),
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 4,
    marginBottom: 10,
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
  mobileTitle: {
    flex: 1,
    fontSize: 15,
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
    backgroundColor: "#E2E8F0",
    marginVertical: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    flexShrink: 1,
  },
  sorteoInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sorteoInfoLeft: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
    flex: 1,
  },
  sorteoNameText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
  },
  editionBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  editionBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#475569",
  },
  dateBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  dateBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#64748B",
  },
  toggleLimitsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    paddingVertical: 1,
    paddingHorizontal: 4,
  },
  toggleLimitsBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2563EB",
  },
  limitsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  limitItem: {
    flex: 1,
    alignItems: "center",
  },
  limitItemLabel: {
    fontSize: 8.5,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 1,
  },
  limitItemValue: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#0F172A",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 8,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    paddingVertical: 0,
    ...(Platform.OS === "web" ? { outlineStyle: "none" } : {}),
  },
  searchClearBtn: {
    padding: 4,
  },
  keypadToggleBtn: {
    padding: 4,
    marginLeft: 4,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  keypadToggleBtnActive: {
    backgroundColor: "#E2E8F0",
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0F172A",
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  headerColText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  tableBodyWrapper: {
    maxHeight: 420,
    minHeight: 160,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: "#E2E8F0",
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  tableScroll: {
    flex: 1,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6.5,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
  },
  tableRowAlt: {
    backgroundColor: "#FAFAFA",
  },
  tableRowPressable: {
    cursor: "pointer",
  },
  numBadge: {
    backgroundColor: "#0F172A",
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    alignSelf: "flex-start",
  },
  numBadgeAll: {
    backgroundColor: "#475569",
  },
  numBadgeText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  numBadgeAllText: {
    fontSize: 10.5,
  },
  betTypeChip: {
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    maxWidth: 98,
  },
  betTypeChipText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#334155",
  },
  scopeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
  },
  scopeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  availableText: {
    fontSize: 13,
    fontWeight: "800",
  },
  availableTextOk: {
    color: "#000000",
  },
  availableTextExhausted: {
    color: "#EF4444",
  },
  limitSubText: {
    fontSize: 9.5,
    color: "#94A3B8",
    fontWeight: "500",
  },
  emptyContainer: {
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 8,
    textAlign: "center",
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 6,
    marginBottom: 2,
  },
  emptySubtitle: {
    fontSize: 11,
    color: "#64748B",
    textAlign: "center",
    maxWidth: 280,
  },
  retryBtn: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  tableFooterBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
    paddingHorizontal: 2,
  },
  tableFooterText: {
    fontSize: 10.5,
    color: "#64748B",
    fontWeight: "500",
  },
  tableFooterHint: {
    fontSize: 10,
    color: "#2563EB",
    fontWeight: "600",
  },
});
