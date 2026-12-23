import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { parseScreenTextToTiemposV2 } from "../../utils/v2/screenBetParserV2";

const BET_TYPE_CYCLE = ["EXACTO", "REVERSIBLE", "PRIMERO", "TERMINACION"];
const BET_TYPE_LABELS = {
  EXACTO: "Exacto",
  REVERSIBLE: "Revers.",
  PRIMERO: "1° Prim",
  TERMINACION: "Últ Term",
};

function sanitizeDigits(value, maxLen = 6) {
  return String(value || "")
    .replace(/[^0-9]/g, "")
    .slice(0, maxLen);
}

function formatColones(amount) {
  const num = Number(amount || 0);
  return `₡${num.toLocaleString("en-US")}`;
}

export default function ScreenCaptureImportV2Modal({
  visible,
  capturePayload,
  selectedSorteo,
  isDrawClosed = false,
  onClose,
  onConfirmPlays,
  onRequestOcrScan,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const primaryColor = theme?.primary || "#1B8755";
  const accentColor = theme.isDarkMode ? theme.accentText || "#34D399" : primaryColor;

  const [rawText, setRawText] = useState("");
  const [plays, setPlays] = useState([]);
  const [unparsedLines, setUnparsedLines] = useState([]);
  const [detectedTotalHint, setDetectedTotalHint] = useState(null);
  const [applyContactAsClient, setApplyContactAsClient] = useState(true);
  const [showRawSection, setShowRawSection] = useState(false);

  const limits = useMemo(
    () => ({
      minBet: Number(selectedSorteo?.limits?.minBet ?? 100),
      maxBet: Number(selectedSorteo?.limits?.maxBet ?? 50000),
      step: Number(selectedSorteo?.limits?.step ?? 50),
    }),
    [selectedSorteo],
  );

  const supportedBetTypes = useMemo(() => {
    const list = Array.isArray(selectedSorteo?.betTypes)
      ? selectedSorteo.betTypes.map((b) => b.code)
      : [];
    return list.length > 0 ? list : BET_TYPE_CYCLE;
  }, [selectedSorteo]);

  const supportsReventados = useMemo(() => {
    if (!selectedSorteo) return true;
    const extras = selectedSorteo.extras || [];
    if (extras.some((e) => e.code === "REVENTADOS")) return true;
    return (selectedSorteo.betTypes || []).some((bt) =>
      (bt.extras || []).some((e) => e.code === "REVENTADOS"),
    );
  }, [selectedSorteo]);

  const supportsMega = useMemo(() => {
    if (!selectedSorteo) return false;
    const extras = selectedSorteo.extras || [];
    if (extras.some((e) => e.code === "MEGA")) return true;
    return (selectedSorteo.betTypes || []).some((bt) =>
      (bt.extras || []).some((e) => e.code === "MEGA"),
    );
  }, [selectedSorteo]);

  const isTiemposGame =
    !selectedSorteo ||
    !selectedSorteo.gameType ||
    selectedSorteo.gameType === "TIEMPOS_V2";

  const runParse = useCallback(
    (inputPayload) => {
      const parsed = parseScreenTextToTiemposV2(inputPayload, limits);
      setPlays(parsed.plays);
      setUnparsedLines(parsed.unparsedLines);
      setDetectedTotalHint(parsed.detectedTotalHint);
      setShowRawSection(parsed.plays.length === 0);
    },
    [limits],
  );

  useEffect(() => {
    if (visible && capturePayload) {
      const text = capturePayload.rawText || "";
      setRawText(text);
      setApplyContactAsClient(Boolean(capturePayload.contactHint));
      runParse(capturePayload);
    }
  }, [visible, capturePayload, runParse]);

  const handleReparse = useCallback(() => {
    runParse({
      rawText,
      source: capturePayload?.source || "accessibility",
      contactHint: capturePayload?.contactHint || null,
    });
  }, [rawText, capturePayload, runParse]);

  const updatePlayRow = useCallback((id, patch) => {
    setPlays((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const updated = { ...row, ...patch };
        // Si el usuario editó manualmente, limpiamos advertencias previas de ambigüedad
        if (
          patch.betType !== undefined ||
          patch.amount !== undefined ||
          patch.reventadosAmount !== undefined
        ) {
          updated.warnings = [];
          updated.confidence = "high";
        }
        return updated;
      }),
    );
  }, []);

  const removePlayRow = useCallback((id) => {
    setPlays((prev) => prev.filter((row) => row.id !== id));
  }, []);

  const addManualRow = useCallback(() => {
    setPlays((prev) => [
      ...prev,
      {
        id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        betType: supportedBetTypes[0] || "EXACTO",
        selection: "",
        amount: limits.minBet || 100,
        reventadosAmount: 0,
        megaAmount: 0,
        megaSelection: null,
        multiplier: false,
        multiplierAmount: 0,
        confidence: "high",
        warnings: [],
        sourceLine: "",
      },
    ]);
  }, [limits.minBet, supportedBetTypes]);

  const cycleBetType = useCallback(
    (row) => {
      const available = BET_TYPE_CYCLE.filter((c) =>
        supportedBetTypes.includes(c),
      );
      const list = available.length > 0 ? available : BET_TYPE_CYCLE;
      const idx = list.indexOf(row.betType);
      const next = list[(idx + 1) % list.length];
      let nextSelection = row.selection;
      if (
        (next === "PRIMERO" || next === "TERMINACION") &&
        String(nextSelection).length > 1
      ) {
        nextSelection = String(nextSelection).slice(-1);
      }
      updatePlayRow(row.id, {
        betType: next,
        selection: nextSelection,
        reventadosAmount: next === "EXACTO" ? row.reventadosAmount : 0,
        megaAmount: next === "EXACTO" ? row.megaAmount : 0,
      });
    },
    [supportedBetTypes, updatePlayRow],
  );

  const selectedPlays = useMemo(
    () =>
      plays.filter((p) => {
        if (!p.selected) return false;
        const amt = Number(p.amount || 0);
        const sel = String(p.selection || "").trim();
        return sel.length > 0 && amt > 0;
      }),
    [plays],
  );

  const selectedTotal = useMemo(
    () =>
      selectedPlays.reduce(
        (sum, p) =>
          sum +
          Number(p.amount || 0) +
          Number(p.reventadosAmount || 0) +
          Number(p.megaAmount || 0) +
          (p.multiplier ? Number(p.multiplierAmount || 0) : 0),
        0,
      ),
    [selectedPlays],
  );

  const hasTotalMismatch =
    detectedTotalHint !== null &&
    selectedPlays.length > 0 &&
    detectedTotalHint !== selectedTotal;

  const canConfirm =
    selectedPlays.length > 0 && !isDrawClosed && isTiemposGame && Boolean(selectedSorteo);

  const handleConfirm = useCallback(() => {
    if (!canConfirm) return;
    const formatted = selectedPlays.map((p) => {
      const isSingleDigit =
        p.betType === "PRIMERO" || p.betType === "TERMINACION";
      const rawDigits = sanitizeDigits(p.selection, isSingleDigit ? 1 : 2);
      const selection = isSingleDigit
        ? rawDigits
        : rawDigits.padStart(2, "0");

      const revAmount =
        p.betType === "EXACTO" && supportsReventados
          ? Number(p.reventadosAmount || 0)
          : 0;
      const megaAmount =
        p.betType === "EXACTO" && supportsMega ? Number(p.megaAmount || 0) : 0;

      return {
        betType: p.betType || "EXACTO",
        selection,
        amount: Number(p.amount || 0),
        reventadosAmount: revAmount,
        megaAmount,
        megaSelection: megaAmount > 0 ? p.megaSelection || null : null,
        multiplier: Boolean(p.multiplier),
        multiplierAmount: Number(p.multiplierAmount || 0),
      };
    });

    const clientHint =
      applyContactAsClient && capturePayload?.contactHint
        ? capturePayload.contactHint
        : null;

    onConfirmPlays?.(formatted, clientHint);
    onClose?.();
  }, [
    canConfirm,
    selectedPlays,
    supportsReventados,
    supportsMega,
    applyContactAsClient,
    capturePayload,
    onConfirmPlays,
    onClose,
  ]);

  const renderPlayItem = ({ item }) => {
    const isSingleDigit =
      item.betType === "PRIMERO" || item.betType === "TERMINACION";
    const hasWarn =
      item.confidence !== "high" ||
      (Array.isArray(item.warnings) && item.warnings.length > 0);

    return (
      <View
        style={[
          styles.playCard,
          !item.selected && styles.playCardDimmed,
          hasWarn && styles.playCardWarn,
        ]}
      >
        <View style={styles.playTopRow}>
          <TouchableOpacity
            onPress={() => updatePlayRow(item.id, { selected: !item.selected })}
            style={styles.checkboxBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons
              name={item.selected ? "check-box" : "check-box-outline-blank"}
              size={22}
              color={item.selected ? accentColor : theme.colors.icon}
            />
          </TouchableOpacity>

          {/* Número */}
          <View style={styles.numBox}>
            <Text style={styles.fieldMiniLabel}>#</Text>
            <TextInput
              style={styles.numInput}
              value={String(item.selection ?? "")}
              onChangeText={(txt) =>
                updatePlayRow(item.id, {
                  selection: sanitizeDigits(txt, isSingleDigit ? 1 : 2),
                })
              }
              keyboardType="number-pad"
              maxLength={isSingleDigit ? 1 : 2}
              placeholder={isSingleDigit ? "0" : "00"}
              placeholderTextColor={theme.colors.placeholder}
            />
          </View>

          {/* Modalidad */}
          <TouchableOpacity
            onPress={() => cycleBetType(item)}
            style={[styles.modalityPill, { borderColor: accentColor }]}
          >
            <Text style={[styles.modalityText, { color: accentColor }]}>
              {BET_TYPE_LABELS[item.betType] || item.betType}
            </Text>
          </TouchableOpacity>

          {/* Monto Base */}
          <View style={styles.amountBox}>
            <Text style={styles.fieldMiniLabel}>Monto</Text>
            <TextInput
              style={styles.amountInput}
              value={item.amount ? String(item.amount) : ""}
              onChangeText={(txt) =>
                updatePlayRow(item.id, {
                  amount: Number(sanitizeDigits(txt, 6) || 0),
                })
              }
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={theme.colors.placeholder}
            />
          </View>

          {/* Reventados (si aplica) */}
          {item.betType === "EXACTO" && (supportsReventados || item.reventadosAmount > 0) ? (
            <View style={styles.amountBox}>
              <Text style={styles.fieldMiniLabel}>Rev.</Text>
              <TextInput
                style={styles.amountInput}
                value={item.reventadosAmount ? String(item.reventadosAmount) : ""}
                onChangeText={(txt) =>
                  updatePlayRow(item.id, {
                    reventadosAmount: Number(sanitizeDigits(txt, 6) || 0),
                  })
                }
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={theme.colors.placeholder}
              />
            </View>
          ) : null}

          <TouchableOpacity
            onPress={() => removePlayRow(item.id)}
            style={styles.deleteBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons name="close" size={18} color="#EF4444" />
          </TouchableOpacity>
        </View>

        {/* Extras Mega / Multi-X si vienen detectados */}
        {(item.megaAmount > 0 || item.multiplier) ? (
          <View style={styles.extrasTagRow}>
            {item.megaAmount > 0 ? (
              <View style={styles.extraBadge}>
                <Text style={styles.extraBadgeText}>
                  Mega {formatColones(item.megaAmount)}
                  {item.megaSelection ? ` (#${item.megaSelection})` : ""}
                </Text>
              </View>
            ) : null}
            {item.multiplier ? (
              <View style={styles.extraBadge}>
                <Text style={styles.extraBadgeText}>Multi-X</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Advertencias y línea original */}
        {hasWarn ? (
          <View style={styles.warnRow}>
            <MaterialIcons name="warning-amber" size={14} color="#D97706" />
            <Text style={styles.warnText} numberOfLines={2}>
              {item.warnings.join(" · ") || "Revisar jugada detectada"}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  if (!visible) return null;

  const isOcrSource = capturePayload?.source === "ocr";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.sheet}>
          {/* Header */}
          <View style={[styles.header, { backgroundColor: primaryColor }]}>
            <View style={styles.headerLeft}>
              <MaterialIcons
                name={isOcrSource ? "document-scanner" : "auto-awesome"}
                size={22}
                color="#FFFFFF"
              />
              <View>
                <Text style={styles.headerTitle}>JUGADAS DETECTADAS</Text>
                <Text style={styles.headerSubtitle}>
                  {isOcrSource ? "Origen: OCR Imagen" : "Origen: Texto en pantalla"}
                  {selectedSorteo?.name ? ` · ${selectedSorteo.name}` : ""}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeHeaderBtn}>
              <MaterialIcons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Banners de estado / contacto / descuadre */}
          <View style={styles.metaArea}>
            {!isTiemposGame ? (
              <View
                style={[
                  styles.errorBanner,
                  theme.isDarkMode && styles.errorBannerDark,
                ]}
              >
                <MaterialIcons name="error-outline" size={16} color="#DC2626" />
                <Text
                  style={[
                    styles.errorBannerText,
                    theme.isDarkMode && styles.errorBannerTextDark,
                  ]}
                >
                  El sorteo activo no es Tiempos V2. Cambia a un sorteo de Tiempos para cargar estas jugadas.
                </Text>
              </View>
            ) : null}

            {isDrawClosed ? (
              <View
                style={[
                  styles.errorBanner,
                  theme.isDarkMode && styles.errorBannerDark,
                ]}
              >
                <MaterialIcons name="lock-clock" size={16} color="#DC2626" />
                <Text
                  style={[
                    styles.errorBannerText,
                    theme.isDarkMode && styles.errorBannerTextDark,
                  ]}
                >
                  La edición seleccionada está cerrada. Selecciona una edición abierta antes de agregar.
                </Text>
              </View>
            ) : null}

            {capturePayload?.contactHint ? (
              <TouchableOpacity
                style={styles.contactChip}
                onPress={() => setApplyContactAsClient((v) => !v)}
              >
                <MaterialIcons
                  name={applyContactAsClient ? "check-circle" : "radio-button-unchecked"}
                  size={16}
                  color={accentColor}
                />
                <Text style={styles.contactChipText} numberOfLines={1}>
                  Asignar cliente: {capturePayload.contactHint}
                </Text>
              </TouchableOpacity>
            ) : null}

            {hasTotalMismatch ? (
              <View
                style={[
                  styles.warnBanner,
                  theme.isDarkMode && styles.warnBannerDark,
                ]}
              >
                <MaterialIcons name="info-outline" size={16} color="#B45309" />
                <Text
                  style={[
                    styles.warnBannerText,
                    theme.isDarkMode && styles.warnBannerTextDark,
                  ]}
                >
                  Total en mensaje: {formatColones(detectedTotalHint)} vs Detectado:{" "}
                  {formatColones(selectedTotal)}. Revisa las líneas antes de confirmar.
                </Text>
              </View>
            ) : null}
          </View>

          {/* Lista de jugadas */}
          <FlatList
            data={plays}
            keyExtractor={(item) => item.id}
            renderItem={renderPlayItem}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <MaterialIcons
                  name="search-off"
                  size={34}
                  color={theme.colors.icon}
                />
                <Text style={styles.emptyTitle}>
                  No se detectaron jugadas válidas
                </Text>
                <Text style={styles.emptySubtitle}>
                  Puedes editar el texto detectado abajo y re-analizar, o escanear con OCR si era una imagen.
                </Text>
              </View>
            }
            ListFooterComponent={
              <View style={styles.listFooterActions}>
                <TouchableOpacity
                  onPress={addManualRow}
                  style={styles.secondaryChipBtn}
                >
                  <MaterialIcons name="add" size={16} color={accentColor} />
                  <Text style={[styles.secondaryChipText, { color: accentColor }]}>
                    Agregar fila
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowRawSection((v) => !v)}
                  style={styles.secondaryChipBtn}
                >
                  <MaterialIcons
                    name={showRawSection ? "expand-less" : "text-snippet"}
                    size={16}
                    color={theme.colors.textSecondary}
                  />
                  <Text style={styles.secondaryChipText}>
                    {showRawSection ? "Ocultar texto" : "Ver texto crudo"}
                    {unparsedLines.length > 0 ? ` (${unparsedLines.length} sin leer)` : ""}
                  </Text>
                </TouchableOpacity>

                {onRequestOcrScan ? (
                  <TouchableOpacity
                    onPress={onRequestOcrScan}
                    style={styles.secondaryChipBtn}
                  >
                    <MaterialIcons
                      name="document-scanner"
                      size={16}
                      color={accentColor}
                    />
                    <Text style={[styles.secondaryChipText, { color: accentColor }]}>
                      OCR Imagen
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            }
          />

          {/* Sección colapsable de texto crudo editable */}
          {showRawSection ? (
            <View style={styles.rawSection}>
              <Text style={styles.rawLabel}>
                Texto capturado (editable para re-analizar):
              </Text>
              <TextInput
                style={styles.rawInput}
                multiline
                value={rawText}
                onChangeText={setRawText}
                placeholder="Ej: 45 - 1000 rev 500"
                placeholderTextColor={theme.colors.placeholder}
              />
              <TouchableOpacity
                onPress={handleReparse}
                style={[styles.reparseBtn, { backgroundColor: primaryColor }]}
              >
                <MaterialIcons name="refresh" size={16} color="#FFFFFF" />
                <Text style={styles.reparseBtnText}>Re-analizar texto</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Footer de confirmación */}
          <View style={styles.footer}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>
                Seleccionadas: {selectedPlays.length}
              </Text>
              <Text style={[styles.totalValue, { color: accentColor }]}>
                {formatColones(selectedTotal)}
              </Text>
            </View>
            <View style={styles.footerBtnRow}>
              <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Descartar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirm}
                disabled={!canConfirm}
                style={[
                  styles.confirmBtn,
                  { backgroundColor: canConfirm ? primaryColor : "#94A3B8" },
                ]}
              >
                <MaterialIcons name="add-shopping-cart" size={18} color="#FFFFFF" />
                <Text style={styles.confirmBtnText}>
                  Agregar ({selectedPlays.length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: "90%",
    overflow: "hidden",
    elevation: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  headerSubtitle: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 12,
    marginTop: 1,
  },
  closeHeaderBtn: {
    padding: 4,
  },
  metaArea: {
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 8,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorBannerDark: {
    backgroundColor: "#3B1219",
    borderColor: "#7F1D1D",
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#991B1B",
    fontWeight: "600",
  },
  errorBannerTextDark: {
    color: "#FCA5A5",
  },
  warnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFBEB",
    borderColor: "#FCD34D",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  warnBannerDark: {
    backgroundColor: "#33260F",
    borderColor: "#92400E",
  },
  warnBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#92400E",
    fontWeight: "600",
  },
  warnBannerTextDark: {
    color: "#FDE68A",
  },
  contactChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  contactChipText: {
    fontSize: 12,
    color: "#0F172A",
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  playCard: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },
  playCardDimmed: {
    opacity: 0.5,
  },
  playCardWarn: {
    borderColor: "#F59E0B",
  },
  playTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  checkboxBtn: {
    padding: 2,
  },
  numBox: {
    width: 48,
    alignItems: "center",
  },
  amountBox: {
    flex: 1,
    minWidth: 62,
  },
  fieldMiniLabel: {
    fontSize: 10,
    color: "#64748B",
    fontWeight: "600",
    marginBottom: 2,
  },
  numInput: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
    borderWidth: 1,
    borderRadius: 8,
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
    paddingVertical: 5,
    paddingHorizontal: 4,
    width: "100%",
  },
  amountInput: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
    borderWidth: 1,
    borderRadius: 8,
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right",
    paddingVertical: 5,
    paddingHorizontal: 7,
  },
  modalityPill: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 7,
    marginTop: 12,
  },
  modalityText: {
    fontSize: 11,
    fontWeight: "800",
  },
  deleteBtn: {
    padding: 4,
    marginTop: 12,
  },
  extrasTagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
    paddingLeft: 30,
  },
  extraBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  extraBadgeText: {
    fontSize: 11,
    color: "#334155",
    fontWeight: "700",
  },
  warnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 5,
    paddingLeft: 30,
  },
  warnText: {
    flex: 1,
    fontSize: 11,
    color: "#D97706",
    fontWeight: "600",
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 22,
    paddingHorizontal: 16,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#475569",
    textAlign: "center",
  },
  listFooterActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  secondaryChipBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F1F5F9",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  secondaryChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  rawSection: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: "#F8FAFC",
  },
  rawLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  rawInput: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
    borderWidth: 1,
    borderRadius: 10,
    color: "#0F172A",
    fontSize: 13,
    minHeight: 74,
    maxHeight: 130,
    padding: 8,
    textAlignVertical: "top",
  },
  reparseBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 9,
  },
  reparseBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    gap: 10,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  totalValue: {
    fontSize: 18,
    fontWeight: "800",
  },
  footerBtnRow: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569",
  },
  confirmBtn: {
    flex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 12,
  },
  confirmBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
});
