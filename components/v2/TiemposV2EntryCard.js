import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useSnackbar } from "../../context/SnackbarContext";
import { hasAllDistinctDigits } from "../../utils/v2/v2Combinatorics";
import { resolveDrumBallAppearance } from "../../utils/v2/reventadosDrumUtils";
import NumericKeypadV2 from "./NumericKeypadV2";

const SHORT_LABELS = {
  EXACTO: "Exacto",
  REVERSIBLE: "Reversible",
  PRIMERO: "1° Prim",
  TERMINACION: "Últ Term",
};

/**
 * Tarjeta de captura para TIEMPOS_V2 (Opción A Ultra-Compacta).
 * Reutiliza la estética exacta de entryCard de VentaScreen.js y soporta:
 * - Píldoras de modalidad (Exacto, ↔ Rev, 1° Prim, Últ Term)
 * - Teclado directo 0–9 cuando selection.kind === "DIGIT_0_9"
 * - Extras: 🔥 Reventados (con puntos de color de drum[]), ⚡ Mega (auto-enciende Rev y soporta =Exacto / Otro #) y ✖️ Multi-X
 * - 🐓 Gallo Tapado
 */
const TiemposV2EntryCard = forwardRef(function TiemposV2EntryCard(
  {
    selectedSorteo,
    onAddPlay,
    primaryColor = "#1B8755",
    disabled = false,
    isDrawClosed = false,
    onFocusChange,
    isWeb: isWebProp,
    keypadVisible = false,
    onToggleKeypad,
  },
  ref,
) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { showSnackbar } = useSnackbar();
  const { width } = useWindowDimensions();
  const isWeb = isWebProp !== undefined ? isWebProp : width > 710;
  const isInputDisabled = Boolean(disabled || isDrawClosed);

  const betTypes = useMemo(
    () =>
      Array.isArray(selectedSorteo?.betTypes) ? selectedSorteo.betTypes : [],
    [selectedSorteo],
  );
  const sellerRates = selectedSorteo?.sellerRates || {};
  const limits = selectedSorteo?.limits || {
    minBet: 100,
    maxBet: 50000,
    step: 100,
  };

  const [activeBetCode, setActiveBetCode] = useState(
    betTypes[0]?.code || "EXACTO",
  );
  const [monto, setMonto] = useState("");
  const [isMontoLocked, setIsMontoLocked] = useState(false);
  const [numero, setNumero] = useState("");
  const [distinctError, setDistinctError] = useState(false);

  // Extras state
  const [revEnabled, setRevEnabled] = useState(false);
  const [montoRev, setMontoRev] = useState("");
  const [isMontoRevLocked, setIsMontoRevLocked] = useState(false);

  const [megaEnabled, setMegaEnabled] = useState(false);
  const [montoMega, setMontoMega] = useState("");
  const [isMontoMegaLocked, setIsMontoMegaLocked] = useState(false);
  const [megaDifferentNumberMode, setMegaDifferentNumberMode] = useState(false);
  const [megaNumber, setMegaNumber] = useState("");

  const [multiXEnabled, setMultiXEnabled] = useState(false);
  const [activeField, setActiveField] = useState(null);

  const montoRef = useRef(null);
  const montoRevRef = useRef(null);
  const montoMegaRef = useRef(null);
  const numeroRef = useRef(null);
  const megaNumRef = useRef(null);

  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;

  useEffect(() => {
    onFocusChangeRef.current?.(Boolean(activeField), activeField);
  }, [activeField]);

  useEffect(() => {
    if (isDrawClosed) {
      setNumero("");
      setMegaNumber("");
      setDistinctError(false);
      if (!isMontoLocked) setMonto("");
      if (!isMontoRevLocked) setMontoRev("");
      if (!isMontoMegaLocked) setMontoMega("");
      setActiveField(null);
      montoRef.current?.blur?.();
      numeroRef.current?.blur?.();
      montoRevRef.current?.blur?.();
      montoMegaRef.current?.blur?.();
      megaNumRef.current?.blur?.();
    }
  }, [isDrawClosed, isMontoLocked, isMontoRevLocked, isMontoMegaLocked]);

  useEffect(() => {
    if (betTypes.length > 0 && !betTypes.some((b) => b.code === activeBetCode)) {
      setActiveBetCode(betTypes[0].code);
    }
  }, [betTypes, activeBetCode]);

  const activeBetObj = useMemo(
    () => betTypes.find((b) => b.code === activeBetCode) || betTypes[0] || null,
    [betTypes, activeBetCode],
  );

  // Extras disponibles para el sorteo (para mostrarlos en la fila de formas de jugar)
  const extrasList = useMemo(() => {
    if (Array.isArray(selectedSorteo?.extras) && selectedSorteo.extras.length > 0) {
      return selectedSorteo.extras;
    }
    const list = [];
    (selectedSorteo?.betTypes || []).forEach((bt) => {
      (bt.extras || []).forEach((ex) => {
        if (!list.some((e) => e.code === ex.code)) {
          list.push(ex);
        }
      });
    });
    return list;
  }, [selectedSorteo]);

  const revExtra = useMemo(
    () => extrasList.find((e) => e.code === "REVENTADOS") || null,
    [extrasList],
  );
  const megaExtra = useMemo(
    () => extrasList.find((e) => e.code === "MEGA") || null,
    [extrasList],
  );
  const multiExtra = useMemo(
    () => extrasList.find((e) => e.code === "MULTIPLIER") || null,
    [extrasList],
  );

  // Apagar extras si cambia a una modalidad sin extras (ej. REVERSIBLE, PRIMERO, TERMINACION)
  useEffect(() => {
    if (!revExtra) setRevEnabled(false);
    if (!megaExtra) setMegaEnabled(false);
    if (!multiExtra) setMultiXEnabled(false);
    setNumero("");
    setMegaNumber("");
    setDistinctError(false);
  }, [activeBetCode, revExtra, megaExtra, multiExtra]);

  const handleToggleRev = () => {
    if (isInputDisabled || !revExtra) return;
    if (activeBetCode === "REVERSIBLE") {
      setActiveBetCode("EXACTO");
    }
    const next = !revEnabled;
    setRevEnabled(next);
    if (next) {
      if (!montoRev && monto) {
        setMontoRev(monto);
      }
      if (isMontoRevLocked) {
        setIsMontoRevLocked(false);
      }
      setActiveField("montoRev");
      setTimeout(() => {
        montoRevRef.current?.focus();
      }, 80);
    } else {
      // Si se apaga Reventados y Mega requiere Reventados, apagar Mega también
      if (megaExtra?.requiresReventados !== false) {
        setMegaEnabled(false);
      }
      if (activeField === "montoRev") {
        setActiveField("numero");
      }
    }
  };

  const handleToggleMega = () => {
    if (isInputDisabled || !megaExtra) return;
    if (activeBetCode === "REVERSIBLE") {
      setActiveBetCode("EXACTO");
    }
    const next = !megaEnabled;
    setMegaEnabled(next);
    if (next) {
      // Regla UX acordada: activar ⚡ Mega enciende automáticamente 🔥 Rev
      if (megaExtra.requiresReventados !== false && !revEnabled && revExtra) {
        setRevEnabled(true);
        if (!montoRev && monto) setMontoRev(monto);
      }
      if (!montoMega) {
        setMontoMega(montoRev || monto || "");
      }
    }
  };

  const handleToggleMultiX = () => {
    if (isInputDisabled || !multiExtra) return;
    if (activeBetCode === "REVERSIBLE") {
      setActiveBetCode("EXACTO");
    }
    setMultiXEnabled((prev) => !prev);
  };

  const handleToggleMontoLock = () => {
    if (isInputDisabled) return;
    if (isMontoLocked) {
      setIsMontoLocked(false);
      setMonto("");
      setActiveField("monto");
      setTimeout(() => montoRef.current?.focus(), 60);
    } else {
      const val = Number(monto);
      const min = Number(limits.minBet || 100);
      if (val >= min) {
        setIsMontoLocked(true);
        setActiveField("numero");
        setTimeout(() => numeroRef.current?.focus(), 60);
      } else {
        showSnackbar(`Ingrese un monto válido (mínimo ₡${min.toLocaleString()})`, 2);
        setActiveField("monto");
        montoRef.current?.focus();
      }
    }
  };

  const handleToggleMontoRevLock = () => {
    if (isInputDisabled) return;
    if (isMontoRevLocked) {
      setIsMontoRevLocked(false);
      setMontoRev("");
      setActiveField("montoRev");
      setTimeout(() => montoRevRef.current?.focus(), 60);
    } else {
      const val = Number(montoRev);
      const min = Number(limits.minBet || 100);
      if (val >= min) {
        setIsMontoRevLocked(true);
        setActiveField("numero");
        setTimeout(() => numeroRef.current?.focus(), 60);
      } else {
        showSnackbar(`Ingrese un monto válido para Reventados`, 2);
      }
    }
  };

  const handleToggleMontoMegaLock = () => {
    if (isInputDisabled) return;
    if (isMontoMegaLocked) {
      setIsMontoMegaLocked(false);
      setMontoMega("");
      setActiveField("montoMega");
      setTimeout(() => montoMegaRef.current?.focus(), 60);
    } else {
      const val = Number(montoMega);
      const min = Number(limits.minBet || 100);
      if (val >= min) {
        setIsMontoMegaLocked(true);
        setActiveField(megaDifferentNumberMode ? "megaNumber" : "numero");
        setTimeout(() => {
          if (megaDifferentNumberMode) {
            megaNumRef.current?.focus();
          } else {
            numeroRef.current?.focus();
          }
        }, 60);
      } else {
        showSnackbar(`Ingrese un monto válido para Mega`, 2);
      }
    }
  };

  const handleToggleKeypadMonto = () => {
    if (isInputDisabled) return;
    setActiveField("monto");
    montoRef.current?.focus();
    onToggleKeypad?.("monto");
  };

  const handleToggleKeypadNumero = () => {
    if (isInputDisabled) return;
    setActiveField("numero");
    numeroRef.current?.focus();
    onToggleKeypad?.("numero");
  };

  const handleToggleKeypadMontoRev = () => {
    if (isInputDisabled) return;
    setActiveField("montoRev");
    montoRevRef.current?.focus();
    onToggleKeypad?.("montoRev");
  };

  const handleToggleKeypadMontoMega = () => {
    if (isInputDisabled) return;
    setActiveField("montoMega");
    montoMegaRef.current?.focus();
    onToggleKeypad?.("montoMega");
  };

  const handleToggleKeypadMegaNumero = () => {
    if (isInputDisabled) return;
    setActiveField("megaNumber");
    megaNumRef.current?.focus();
    onToggleKeypad?.("megaNumber");
  };

  // Validaciones de proporción en vivo
  const numMonto = Number(monto) || 0;
  const numMontoRev = Number(montoRev) || 0;
  const numMontoMega = Number(montoMega) || 0;

  const revRatio = Number(
    revExtra?.amountRule?.ratio ?? revExtra?.maxRatioToExacto ?? 1,
  );
  const megaRatio = Number(
    megaExtra?.amountRule?.ratio ?? megaExtra?.maxRatioToReventados ?? 1,
  );

  const isRevOverRatio =
    revEnabled && numMonto > 0 && numMontoRev > numMonto * revRatio;
  const isMegaOverRatio =
    megaEnabled && numMontoRev > 0 && numMontoMega > numMontoRev * megaRatio;

  const validateAndBuildBaseAmounts = () => {
    const step = Number(limits.step) || 100;
    const minBet = Number(limits.minBet) || 100;
    const maxBet = Number(limits.maxBet) || 50000;

    if (!numMonto || numMonto < minBet) {
      showSnackbar(`El monto mínimo es ₡${minBet.toLocaleString()}`, 3);
      montoRef.current?.focus();
      return null;
    }
    if (numMonto > maxBet) {
      showSnackbar(`El monto máximo por jugada es ₡${maxBet.toLocaleString()}`, 3);
      montoRef.current?.focus();
      return null;
    }
    if (Number.isInteger(numMonto) && numMonto % step !== 0) {
      showSnackbar(`El monto debe ser múltiplo de ₡${step}`, 3);
      montoRef.current?.focus();
      return null;
    }

    if (revEnabled) {
      if (!numMontoRev || numMontoRev < minBet || (Number.isInteger(numMontoRev) && numMontoRev % step !== 0)) {
        showSnackbar(`Ingrese un monto válido para Reventados`, 3);
        return null;
      }
      if (numMontoRev > numMonto * revRatio) {
        showSnackbar(
          `El monto de Reventados no puede superar ${revRatio}x el monto Exacto`,
          3,
        );
        return null;
      }
    }

    if (megaEnabled) {
      if (!numMontoMega || numMontoMega < minBet || (Number.isInteger(numMontoMega) && numMontoMega % step !== 0)) {
        showSnackbar(`Ingrese un monto válido para Mega`, 3);
        return null;
      }
      if (numMontoMega > numMontoRev * megaRatio) {
        showSnackbar(
          `El monto de Mega no puede superar ${megaRatio}x el monto de Reventados`,
          3,
        );
        return null;
      }
    }

    return {
      amount: numMonto,
      reventadosAmount: revEnabled ? numMontoRev : 0,
      megaAmount: megaEnabled ? numMontoMega : 0,
    };
  };

  const commitPlay = (selValue, megaSelValue = null, isGallo = false) => {
    if (isInputDisabled) return;
    const amounts = validateAndBuildBaseAmounts();
    if (!amounts) return;

    const playPayload = {
      betType: activeBetCode,
      amount: amounts.amount,
      galloTapado: isGallo,
    };

    if (!isGallo) {
      playPayload.selection = selValue;
    }

    if (revEnabled && amounts.reventadosAmount > 0) {
      playPayload.reventadosAmount = amounts.reventadosAmount;
    }

    if (megaEnabled && amounts.megaAmount > 0) {
      playPayload.megaAmount = amounts.megaAmount;
      if (!isGallo) {
        playPayload.megaSelection =
          megaDifferentNumberMode && megaSelValue && megaSelValue.length === 2
            ? megaSelValue
            : selValue;
      }
    }

    if (multiXEnabled && multiExtra) {
      playPayload.multiplier = true;
      playPayload.multiplierAmount = Math.round(
        amounts.amount * (Number(multiExtra.priceRatio) || 1),
      );
    }

    // Limpiar campos según candados
    setNumero("");
    setMegaNumber("");
    setDistinctError(false);

    if (!isMontoLocked) {
      setMonto("");
      setActiveField("monto");
      montoRef.current?.focus();
    } else {
      setActiveField("numero");
      numeroRef.current?.focus();
    }
    if (!isMontoRevLocked) setMontoRev("");
    if (!isMontoMegaLocked) setMontoMega("");

    if (onAddPlay) {
      onAddPlay(playPayload);
    }
  };

  const handleNumeroChange = (text) => {
    if (isInputDisabled) return;
    const clean = text.replace(/[^0-9]/g, "");
    const isSingleDigit = activeBetObj?.selection?.kind === "DIGIT_0_9";
    const maxLen = isSingleDigit ? 1 : 2;
    const sliced = clean.slice(0, maxLen);

    setDistinctError(false);
    setNumero(sliced);

    if (sliced.length === maxLen) {
      if (
        !isSingleDigit &&
        activeBetObj?.selection?.distinctDigits &&
        !hasAllDistinctDigits(sliced)
      ) {
        setDistinctError(true);
        showSnackbar("REVERSIBLE exige dos dígitos distintos (ej. 12, 47)", 3);
        setTimeout(() => setNumero(""), 320);
        return;
      }

      // Si Mega está activo en modo "Otro #", saltar el foco a la caja # Mega
      if (megaEnabled && megaDifferentNumberMode && megaNumber.length < 2) {
        setActiveField("megaNumber");
        megaNumRef.current?.focus();
        return;
      }

      commitPlay(sliced, megaNumber, false);
    }
  };

  const handleMegaNumberChange = (text) => {
    if (isInputDisabled) return;
    const clean = text.replace(/[^0-9]/g, "").slice(0, 2);
    setMegaNumber(clean);
    if (clean.length === 2 && numero.length === 2) {
      commitPlay(numero, clean, false);
    }
  };

  // Handlers para la Grilla Numérica V2 en pantalla
  const handleKeypadDigit = (d) => {
    if (isInputDisabled) return;
    const dStr = String(d);
    let targetField = activeField;
    if (isMontoLocked && targetField === "monto") {
      targetField = "numero";
      setActiveField("numero");
    }
    if (isMontoRevLocked && targetField === "montoRev") {
      targetField = "numero";
      setActiveField("numero");
    }
    if (isMontoMegaLocked && targetField === "montoMega") {
      targetField = megaDifferentNumberMode ? "megaNumber" : "numero";
      setActiveField(targetField);
    }

    if (targetField === "monto") {
      const next = (monto + dStr).slice(0, 9);
      setMonto(next);
      return;
    }

    if (targetField === "montoRev") {
      const next = (montoRev + dStr).slice(0, 9);
      setMontoRev(next);
      return;
    }

    if (targetField === "montoMega") {
      const next = (montoMega + dStr).slice(0, 9);
      setMontoMega(next);
      return;
    }

    if (targetField === "megaNumber") {
      const next = megaNumber.length >= 2 ? dStr : megaNumber + dStr;
      handleMegaNumberChange(next);
      return;
    }

    // Default: numero
    const isSingleDigit = activeBetObj?.selection?.kind === "DIGIT_0_9";
    const maxLen = isSingleDigit ? 1 : 2;
    const next = numero.length >= maxLen ? dStr : numero + dStr;
    handleNumeroChange(next);
  };

  const handleKeypadDot = () => {
    if (isInputDisabled) return;
    let targetField = activeField;
    if (isMontoLocked && targetField === "monto") targetField = "numero";
    if (isMontoRevLocked && targetField === "montoRev") targetField = "numero";
    if (isMontoMegaLocked && targetField === "montoMega") {
      targetField = megaDifferentNumberMode ? "megaNumber" : "numero";
    }

    if (targetField === "monto") {
      if (!monto.includes(".")) {
        setMonto((prev) => (prev ? prev + "." : "0."));
      }
      return;
    }
    if (targetField === "montoRev") {
      if (!montoRev.includes(".")) {
        setMontoRev((prev) => (prev ? prev + "." : "0."));
      }
      return;
    }
    if (targetField === "montoMega") {
      if (!montoMega.includes(".")) {
        setMontoMega((prev) => (prev ? prev + "." : "0."));
      }
      return;
    }
  };

  const handleKeypadBackspace = () => {
    if (isInputDisabled) return;
    let targetField = activeField;
    if (isMontoLocked && targetField === "monto") targetField = "numero";
    if (isMontoRevLocked && targetField === "montoRev") targetField = "numero";
    if (isMontoMegaLocked && targetField === "montoMega") {
      targetField = megaDifferentNumberMode ? "megaNumber" : "numero";
    }

    if (targetField === "monto") {
      setMonto((prev) => prev.slice(0, -1));
      return;
    }
    if (targetField === "montoRev") {
      setMontoRev((prev) => prev.slice(0, -1));
      return;
    }
    if (targetField === "montoMega") {
      setMontoMega((prev) => prev.slice(0, -1));
      return;
    }
    if (targetField === "megaNumber") {
      setMegaNumber((prev) => prev.slice(0, -1));
      return;
    }
    setNumero((prev) => prev.slice(0, -1));
  };

  const handleKeypadEnter = () => {
    if (isInputDisabled) return;
    let targetField = activeField;
    if (isMontoLocked && targetField === "monto") targetField = "numero";
    if (isMontoRevLocked && targetField === "montoRev") targetField = "numero";
    if (isMontoMegaLocked && targetField === "montoMega") {
      targetField = megaDifferentNumberMode ? "megaNumber" : "numero";
    }

    if (targetField === "monto") {
      if (revEnabled && revExtra) {
        setActiveField("montoRev");
        montoRevRef.current?.focus();
      } else {
        setActiveField("numero");
        numeroRef.current?.focus();
      }
      return;
    }

    if (targetField === "montoRev") {
      if (megaEnabled && megaExtra) {
        setActiveField("montoMega");
        montoMegaRef.current?.focus();
      } else {
        setActiveField("numero");
        numeroRef.current?.focus();
      }
      return;
    }

    if (targetField === "montoMega") {
      if (megaDifferentNumberMode) {
        setActiveField("megaNumber");
        megaNumRef.current?.focus();
      } else {
        setActiveField("numero");
        numeroRef.current?.focus();
      }
      return;
    }

    if (targetField === "megaNumber") {
      if (numero.length > 0 && megaNumber.length > 0) {
        commitPlay(numero, megaNumber, false);
      }
      return;
    }

    // targetField === "numero"
    if (numero.length > 0) {
      commitPlay(numero, megaNumber, false);
    }
  };

  const handleKeypadAmount = (amount) => {
    if (isInputDisabled) return;
    const addAmt = Number(amount) || 0;
    if (addAmt <= 0) return;

    if (activeField === "monto" && !isMontoLocked) {
      const next = String((Number(monto) || 0) + addAmt).slice(0, 9);
      setMonto(next);
      setActiveField("numero");
      numeroRef.current?.focus();
      return;
    }
    if (activeField === "montoRev" && !isMontoRevLocked) {
      const next = String((Number(montoRev) || 0) + addAmt).slice(0, 9);
      setMontoRev(next);
      setActiveField("numero");
      numeroRef.current?.focus();
      return;
    }
    if (activeField === "montoMega" && !isMontoMegaLocked) {
      const next = String((Number(montoMega) || 0) + addAmt).slice(0, 9);
      setMontoMega(next);
      const nextTarget = megaDifferentNumberMode ? "megaNumber" : "numero";
      setActiveField(nextTarget);
      if (megaDifferentNumberMode) {
        megaNumRef.current?.focus();
      } else {
        numeroRef.current?.focus();
      }
    }
  };

  useImperativeHandle(ref, () => ({
    onPressDigit: (d) => handleKeypadDigit(d),
    onPressDot: () => handleKeypadDot(),
    onPressBackspace: () => handleKeypadBackspace(),
    onPressEnter: () => handleKeypadEnter(),
    onPressAmount: (amt) => handleKeypadAmount(amt),
    blur: () => {
      setActiveField(null);
      montoRef.current?.blur?.();
      numeroRef.current?.blur?.();
      montoRevRef.current?.blur?.();
      montoMegaRef.current?.blur?.();
      megaNumRef.current?.blur?.();
    },
    focusMonto: () => {
      if (isInputDisabled) return;
      setActiveField("monto");
      montoRef.current?.focus();
    },
    focusNumero: () => {
      if (isInputDisabled) return;
      setActiveField("numero");
      numeroRef.current?.focus();
    },
    setNumero: (n) => {
      if (isInputDisabled) return;
      const clean = String(n || "").replace(/\D/g, "").slice(0, 2);
      setNumero(clean);
      if (clean.length > 0) {
        setActiveField("monto");
        montoRef.current?.focus();
      }
    },
    reset: () => {
      setNumero("");
      if (!isMontoLocked) setMonto("");
      if (!isMontoRevLocked) setMontoRev("");
      if (!isMontoMegaLocked) setMontoMega("");
      setMegaNumber("");
      setActiveField(null);
      montoRef.current?.blur?.();
      numeroRef.current?.blur?.();
      montoRevRef.current?.blur?.();
      montoMegaRef.current?.blur?.();
      megaNumRef.current?.blur?.();
    },
  }));

  const handleGalloTapadoPress = () => {
    if (isInputDisabled) return;
    if (activeBetObj?.galloTapado === false) {
      showSnackbar("Gallo Tapado no está habilitado para esta modalidad.", 2);
      return;
    }
    commitPlay(null, null, true);
  };

  const isSingleDigitMode = activeBetObj?.selection?.kind === "DIGIT_0_9";

  const renderFieldRightAccessory = (
    fieldValue,
    isFieldLocked,
    fieldKey,
    onClear,
    onToggleField,
    clearLabel,
  ) => {
    const canClear = Boolean(fieldValue) && !isFieldLocked && !isInputDisabled;
    if (isWeb) {
      return (
        <>
          {canClear && (
            <TouchableOpacity
              onPress={onClear}
              style={styles.embeddedClearBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityLabel={clearLabel}
            >
              <MaterialIcons
                name="cancel"
                size={17}
                color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
              />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onToggleField}
            disabled={isInputDisabled}
            style={[
              styles.embeddedLockBtn,
              keypadVisible && activeField === fieldKey && styles.embeddedLockBtnLocked,
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Mostrar teclado numérico"
          >
            <MaterialIcons
              name="keyboard"
              size={18}
              color={
                keypadVisible && activeField === fieldKey
                  ? theme.isDarkMode
                    ? theme.accentText
                    : primaryColor
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#64748B"
              }
            />
          </TouchableOpacity>
        </>
      );
    }
    if (canClear) {
      return (
        <TouchableOpacity
          onPress={onClear}
          style={styles.embeddedClearBtnMobile}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel={clearLabel}
        >
          <MaterialIcons
            name="cancel"
            size={18}
            color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
          />
        </TouchableOpacity>
      );
    }
    return <View style={styles.embeddedLockSpacer} pointerEvents="none" />;
  };

  const handleClosedCardPress = () => {
    if (isDrawClosed) {
      showSnackbar(
        "El sorteo o edición seleccionado se encuentra cerrado. Seleccione una edición abierta para vender.",
        3,
        3000,
      );
    }
  };

  return (
    <View style={styles.entryCard}>
      {isDrawClosed && (
        <Pressable
          onPress={handleClosedCardPress}
          style={styles.closedDrawBanner}
        >
          <MaterialIcons
            name="lock"
            size={14}
            color={theme.isDarkMode ? "#F87171" : "#DC2626"}
          />
          <Text style={styles.closedDrawBannerText}>
            Sorteo / edición cerrado. Seleccione una edición abierta para vender.
          </Text>
        </Pressable>
      )}
      <Pressable
        disabled={!isDrawClosed}
        onPress={handleClosedCardPress}
      >
        <View
          pointerEvents={isDrawClosed ? "none" : "auto"}
          style={isDrawClosed ? styles.disabledContent : null}
        >
      {/* 1. Formas de Jugar (Modalidades + Reventado, Mega, Multi-X) */}
      <View style={styles.modalityRow}>
        {betTypes.map((bt) => {
          const isSelected = bt.code === activeBetCode;
          const ratePayout = sellerRates[bt.code]?.payout;
          const shortTitle = SHORT_LABELS[bt.code] || bt.label || bt.code;

          return (
            <TouchableOpacity
              key={bt.code}
              activeOpacity={0.75}
              disabled={isInputDisabled}
              onPress={() => {
                setActiveBetCode(bt.code);
                if (bt.code === "REVERSIBLE") {
                  setRevEnabled(false);
                  setMegaEnabled(false);
                  setMultiXEnabled(false);
                }
              }}
              style={[
                styles.modalityPill,
                isSelected && {
                  backgroundColor: theme.isDarkMode ? "#2E2E38" : primaryColor,
                  borderColor: theme.isDarkMode ? "#525262" : primaryColor,
                },
              ]}
            >
              <Text
                style={[
                  styles.modalityPillTitle,
                  isSelected && styles.modalityPillTextActive,
                ]}
                numberOfLines={1}
              >
                {shortTitle}
              </Text>
              {ratePayout ? (
                <Text
                  style={[
                    styles.modalityPillSub,
                    isSelected && styles.modalityPillTextActive,
                  ]}
                >
                  {ratePayout}x
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })}

        {/* Extras como formas de jugar: Reventado */}
        {revExtra && (
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isInputDisabled}
            onPress={handleToggleRev}
            style={[
              styles.extraToggleChip,
              revEnabled && styles.extraToggleChipRevActive,
            ]}
          >
            <Text style={styles.revBombIcon}>💣</Text>
            <Text
              style={[
                styles.extraToggleText,
                revEnabled && styles.extraToggleTextRevActive,
              ]}
            >
              Rev
            </Text>
            {/* Mini-puntos con los colores de la tómbola drum[] */}
            {Array.isArray(revExtra.drum) && revExtra.drum.length > 0 && (
              <View style={styles.drumDotsRow}>
                {revExtra.drum.slice(0, 6).map((b, idx) => {
                  const appearance = resolveDrumBallAppearance(b);
                  return (
                    <View
                      key={b.code || b.ball || b.label || idx}
                      style={[
                        styles.drumDot,
                        {
                          backgroundColor: appearance.dotColor,
                          borderColor: appearance.dotBorder,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            )}
          </TouchableOpacity>
        )}

        {/* Extras como formas de jugar: Mega */}
        {megaExtra && (
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isInputDisabled}
            onPress={handleToggleMega}
            style={[
              styles.extraToggleChip,
              megaEnabled && styles.extraToggleChipMegaActive,
            ]}
          >
            <Text
              style={[
                styles.extraToggleText,
                megaEnabled && styles.extraToggleTextMegaActive,
              ]}
            >
              ⚡ Mega
            </Text>
          </TouchableOpacity>
        )}

        {/* Extras como formas de jugar: Multi-X */}
        {multiExtra && (
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isInputDisabled}
            onPress={handleToggleMultiX}
            style={[
              styles.extraToggleChip,
              multiXEnabled && styles.extraToggleChipMultiActive,
            ]}
          >
            <Text
              style={[
                styles.extraToggleText,
                multiXEnabled && styles.extraToggleTextMultiActive,
              ]}
            >
              ✖️ Multi-X
              {multiXEnabled && numMonto > 0
                ? ` (+₡${Math.round(numMonto * (Number(multiExtra.priceRatio) || 1)).toLocaleString()})`
                : ""}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 2. Fila Principal: Monto (con candado embebido) + Número */}
      <View style={styles.row}>
        <View
          style={[
            styles.montoEmbeddedBox,
            theme.isDarkMode && !isMontoLocked && { backgroundColor: theme.colors.inputBg },
            isMontoLocked && styles.montoEmbeddedBoxLocked,
            activeField === "monto" &&
              !isMontoLocked && {
                borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
                borderWidth: 2,
              },
          ]}
        >
          <TouchableOpacity
            onPress={handleToggleMontoLock}
            disabled={isInputDisabled}
            style={[
              styles.embeddedLockBtn,
              isMontoLocked && styles.embeddedLockBtnLocked,
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons
              name={isMontoLocked ? "lock" : "lock-open"}
              size={18}
              color={
                isMontoLocked
                  ? theme.isDarkMode
                    ? theme.accentText
                    : primaryColor
                  : theme.isDarkMode
                    ? theme.colors.icon
                    : "#64748B"
              }
            />
          </TouchableOpacity>
          <TextInput
            key="monto"
            ref={montoRef}
            value={monto}
            showSoftInputOnFocus={false}
            inputMode="none"
            onFocus={() => {
              if (!isInputDisabled) setActiveField("monto");
            }}
            onPressIn={() => {
              if (!isInputDisabled) setActiveField("monto");
            }}
            onChangeText={(t) => {
              if (isInputDisabled) return;
              const clean = t.replace(/[^0-9.]/g, "").replace(/(\..*?)\..*/g, "$1");
              setMonto(clean);
            }}
            placeholder="Monto"
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            keyboardType="number-pad"
            returnKeyType={revEnabled && revExtra ? "next" : "done"}
            style={[
              styles.embeddedMontoInput,
              isMontoLocked && styles.embeddedMontoInputLocked,
            ]}
            editable={!isMontoLocked && !isInputDisabled}
            onSubmitEditing={() => {
              if (isInputDisabled) return;
              if (revEnabled && revExtra) {
                setActiveField("montoRev");
                montoRevRef.current?.focus();
              } else {
                setActiveField("numero");
                numeroRef.current?.focus();
              }
            }}
          />
          {renderFieldRightAccessory(
            monto,
            isMontoLocked,
            "monto",
            () => {
              setMonto("");
              setActiveField("monto");
              montoRef.current?.focus();
            },
            handleToggleKeypadMonto,
            "Limpiar monto",
          )}
        </View>

        <View
          style={[
            styles.montoEmbeddedBox,
            { marginLeft: 8 },
            theme.isDarkMode && !distinctError && { backgroundColor: theme.colors.inputBg },
            distinctError && styles.inputSmallError,
            activeField === "numero" && {
              borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
              borderWidth: 2,
            },
          ]}
        >
          {activeBetObj?.galloTapado !== false ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleGalloTapadoPress}
              disabled={isInputDisabled}
              style={styles.embeddedLockBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Gallo Tapado"
            >
              <MaterialIcons
                name="casino"
                size={18}
                color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
              />
            </TouchableOpacity>
          ) : (
            <View style={styles.embeddedLockSpacer} pointerEvents="none" />
          )}
          <TextInput
            ref={numeroRef}
            value={numero}
            showSoftInputOnFocus={false}
            inputMode="none"
            onFocus={() => {
              if (!isInputDisabled) setActiveField("numero");
            }}
            onPressIn={() => {
              if (!isInputDisabled) setActiveField("numero");
            }}
            onChangeText={handleNumeroChange}
            placeholder={isSingleDigitMode ? "Dígito" : "Número"}
            placeholderTextColor={
              theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
            }
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={isSingleDigitMode ? 1 : 2}
            editable={!isInputDisabled}
            style={[
              styles.embeddedMontoInput,
              { textAlign: "center", fontWeight: "900", letterSpacing: 2 },
            ]}
            onSubmitEditing={() => {
              if (isInputDisabled) return;
              if (numero.length > 0) {
                commitPlay(numero, megaNumber, false);
              }
            }}
          />
          {renderFieldRightAccessory(
            numero,
            false,
            "numero",
            () => {
              setNumero("");
              setDistinctError(false);
              setActiveField("numero");
              numeroRef.current?.focus();
            },
            handleToggleKeypadNumero,
            "Limpiar número",
          )}
        </View>
      </View>

      {/* Inputs desplegables para Reventados y Mega (únicamente cuando están activos) */}
      {((revEnabled && revExtra) || (megaEnabled && megaExtra)) && (
        <View style={styles.extrasInputsSection}>
          {revEnabled && revExtra && (
            <View style={[styles.row, { marginTop: 4, marginBottom: 0 }]}>
              <View
                style={[
                  styles.montoEmbeddedBox,
                  { width: "100%" },
                  theme.isDarkMode &&
                    !isMontoRevLocked &&
                    !isRevOverRatio && { backgroundColor: theme.colors.inputBg },
                  isMontoRevLocked && styles.montoEmbeddedBoxLocked,
                  activeField === "montoRev" &&
                    !isMontoRevLocked && {
                      borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
                      borderWidth: 2,
                    },
                  isRevOverRatio && styles.inputSmallError,
                ]}
              >
                <TouchableOpacity
                  onPress={handleToggleMontoRevLock}
                  disabled={isInputDisabled}
                  style={[
                    styles.embeddedLockBtn,
                    isMontoRevLocked && styles.embeddedLockBtnLocked,
                  ]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons
                    name={isMontoRevLocked ? "lock" : "lock-open"}
                    size={18}
                    color={
                      isMontoRevLocked
                        ? theme.isDarkMode
                          ? theme.accentText
                          : primaryColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
                <TextInput
                  ref={montoRevRef}
                  value={montoRev}
                  showSoftInputOnFocus={false}
                  inputMode="none"
                  onFocus={() => {
                    if (!isInputDisabled) setActiveField("montoRev");
                  }}
                  onPressIn={() => {
                    if (!isInputDisabled) setActiveField("montoRev");
                  }}
                  onChangeText={(t) => {
                    if (isInputDisabled) return;
                    const clean = t.replace(/[^0-9.]/g, "").replace(/(\..*?)\..*/g, "$1");
                    setMontoRev(clean);
                  }}
                  placeholder={`Monto Rev (máx ${revRatio}x)`}
                  placeholderTextColor={
                    theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                  }
                  keyboardType="number-pad"
                  returnKeyType={megaEnabled && megaExtra ? "next" : "done"}
                  style={[
                    styles.embeddedMontoInput,
                    isMontoRevLocked && styles.embeddedMontoInputLocked,
                  ]}
                  editable={!isMontoRevLocked && !isInputDisabled}
                  onSubmitEditing={() => {
                    if (isInputDisabled) return;
                    if (megaEnabled && megaExtra) {
                      setActiveField("montoMega");
                      montoMegaRef.current?.focus();
                    } else {
                      setActiveField("numero");
                      numeroRef.current?.focus();
                    }
                  }}
                />
                {renderFieldRightAccessory(
                  montoRev,
                  isMontoRevLocked,
                  "montoRev",
                  () => {
                    setMontoRev("");
                    setActiveField("montoRev");
                    montoRevRef.current?.focus();
                  },
                  handleToggleKeypadMontoRev,
                  "Limpiar monto reventados",
                )}
              </View>
            </View>
          )}

          {megaEnabled && megaExtra && (
            <View style={{ marginTop: 8 }}>
              <View style={styles.megaHeaderRow}>
                <Text style={styles.megaRowLabel}>
                  MEGA REVENTADOS (MÁX {megaRatio}X REV)
                </Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  disabled={isInputDisabled}
                  onPress={() => {
                    if (isInputDisabled) return;
                    setMegaDifferentNumberMode((prev) => !prev);
                    setMegaNumber("");
                  }}
                  style={[
                    styles.megaModeSwitch,
                    theme.isDarkMode &&
                      !megaDifferentNumberMode && {
                        borderColor: "rgba(168, 85, 247, 0.4)",
                      },
                    megaDifferentNumberMode && styles.megaModeSwitchCustom,
                  ]}
                >
                  <Text
                    style={[
                      styles.megaModeSwitchText,
                      megaDifferentNumberMode && styles.megaModeSwitchTextCustom,
                    ]}
                  >
                    {megaDifferentNumberMode
                      ? "🎯 # Mega: Otro #"
                      : `🔗 # Mega: =Exacto (${numero || "00"})`}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.row}>
                <View
                  style={[
                    styles.montoEmbeddedBox,
                    !megaDifferentNumberMode && { width: "100%" },
                    theme.isDarkMode &&
                      !isMontoMegaLocked &&
                      !isMegaOverRatio && { backgroundColor: theme.colors.inputBg },
                    isMontoMegaLocked && styles.montoEmbeddedBoxLocked,
                    activeField === "montoMega" &&
                      !isMontoMegaLocked && {
                        borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
                        borderWidth: 2,
                      },
                    isMegaOverRatio && styles.inputSmallError,
                  ]}
                >
                  <TouchableOpacity
                    onPress={handleToggleMontoMegaLock}
                    disabled={isInputDisabled}
                    style={[
                      styles.embeddedLockBtn,
                      isMontoMegaLocked && styles.embeddedLockBtnLocked,
                    ]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons
                      name={isMontoMegaLocked ? "lock" : "lock-open"}
                      size={18}
                      color={
                        isMontoMegaLocked
                          ? theme.isDarkMode
                            ? theme.accentText
                            : primaryColor
                          : theme.isDarkMode
                            ? theme.colors.icon
                            : "#64748B"
                      }
                    />
                  </TouchableOpacity>
                  <TextInput
                    ref={montoMegaRef}
                    value={montoMega}
                    showSoftInputOnFocus={false}
                    inputMode="none"
                    onFocus={() => {
                      if (!isInputDisabled) setActiveField("montoMega");
                    }}
                    onPressIn={() => {
                      if (!isInputDisabled) setActiveField("montoMega");
                    }}
                    onChangeText={(t) => {
                      if (isInputDisabled) return;
                      const clean = t.replace(/[^0-9.]/g, "").replace(/(\..*?)\..*/g, "$1");
                      setMontoMega(clean);
                    }}
                    placeholder="Monto Mega"
                    placeholderTextColor={
                      theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"
                    }
                    keyboardType="number-pad"
                    returnKeyType={megaDifferentNumberMode ? "next" : "done"}
                    style={[
                      styles.embeddedMontoInput,
                      isMontoMegaLocked && styles.embeddedMontoInputLocked,
                    ]}
                    editable={!isMontoMegaLocked && !isInputDisabled}
                    onSubmitEditing={() => {
                      if (isInputDisabled) return;
                      if (megaDifferentNumberMode) {
                        setActiveField("megaNumber");
                        megaNumRef.current?.focus();
                      } else {
                        setActiveField("numero");
                        numeroRef.current?.focus();
                      }
                    }}
                  />
                  {renderFieldRightAccessory(
                    montoMega,
                    isMontoMegaLocked,
                    "montoMega",
                    () => {
                      setMontoMega("");
                      setActiveField("montoMega");
                      montoMegaRef.current?.focus();
                    },
                    handleToggleKeypadMontoMega,
                    "Limpiar monto mega",
                  )}
                </View>

                {megaDifferentNumberMode && (
                  isWeb ? (
                    <View
                      style={[
                        styles.montoEmbeddedBox,
                        { marginLeft: 8, maxWidth: 110 },
                        theme.isDarkMode && { backgroundColor: theme.colors.inputBg },
                        activeField === "megaNumber" && {
                          borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
                          borderWidth: 2,
                        },
                      ]}
                    >
                      <TextInput
                        ref={megaNumRef}
                        value={megaNumber}
                        showSoftInputOnFocus={false}
                        inputMode="none"
                        onFocus={() => {
                          if (!isInputDisabled) setActiveField("megaNumber");
                        }}
                        onPressIn={() => {
                          if (!isInputDisabled) setActiveField("megaNumber");
                        }}
                        onChangeText={handleMegaNumberChange}
                        placeholder="# Mega"
                        placeholderTextColor="#A78BFA"
                        keyboardType="number-pad"
                        returnKeyType="done"
                        maxLength={2}
                        editable={!isInputDisabled}
                        style={[
                          styles.embeddedMontoInput,
                          { textAlign: "center", fontWeight: "900", letterSpacing: 1.5 },
                        ]}
                      />
                      {Boolean(megaNumber) && !isInputDisabled && (
                        <TouchableOpacity
                          onPress={() => {
                            setMegaNumber("");
                            setActiveField("megaNumber");
                            megaNumRef.current?.focus();
                          }}
                          style={styles.embeddedClearBtn}
                          activeOpacity={0.7}
                          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                          accessibilityLabel="Limpiar número mega"
                        >
                          <MaterialIcons
                            name="cancel"
                            size={17}
                            color={
                              theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"
                            }
                          />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        onPress={handleToggleKeypadMegaNumero}
                        disabled={isInputDisabled}
                        style={[
                          styles.embeddedLockBtn,
                          keypadVisible && activeField === "megaNumber" && styles.embeddedLockBtnLocked,
                        ]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel="Mostrar teclado numérico"
                      >
                        <MaterialIcons
                          name="keyboard"
                          size={18}
                          color={
                            keypadVisible && activeField === "megaNumber"
                              ? theme.isDarkMode
                                ? theme.accentText
                                : primaryColor
                              : theme.isDarkMode
                                ? theme.colors.icon
                                : "#64748B"
                          }
                        />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TextInput
                      ref={megaNumRef}
                      value={megaNumber}
                      showSoftInputOnFocus={false}
                      inputMode="none"
                      onFocus={() => {
                        if (!isInputDisabled) setActiveField("megaNumber");
                      }}
                      onPressIn={() => {
                        if (!isInputDisabled) setActiveField("megaNumber");
                      }}
                      onChangeText={handleMegaNumberChange}
                      placeholder="# Mega"
                      placeholderTextColor="#A78BFA"
                      keyboardType="number-pad"
                      returnKeyType="done"
                      maxLength={2}
                      editable={!isInputDisabled}
                      style={[
                        styles.inputSmall,
                        styles.inputSmallMega,
                        theme.isDarkMode && {
                          color: "#DDD6FE",
                          borderColor: "rgba(168, 85, 247, 0.45)",
                        },
                        { marginLeft: 8, maxWidth: 90, textAlign: "center", fontWeight: "900", letterSpacing: 1.5 },
                        activeField === "megaNumber" && {
                          borderColor: theme.isDarkMode ? theme.accentText : primaryColor,
                          borderWidth: 2,
                        },
                      ]}
                    />
                  )
                )}
              </View>
            </View>
          )}
        </View>
      )}
        </View>
      </Pressable>
    </View>
  );
});

export default TiemposV2EntryCard;

const baseStyles = StyleSheet.create({
  entryCard: {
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
  modalityRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  modalityPill: {
    flex: 1,
    minWidth: 100,
    height: 40,
    minHeight: 40,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  modalityPillTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  modalityPillSub: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 1,
  },
  modalityPillTextActive: {
    color: "#FFFFFF",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
    width: "100%",
  },
  montoEmbeddedBox: {
    flex: 1,
    minWidth: 0,
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 4,
    overflow: "hidden",
    ...(Platform.OS === "web" && {
      minWidth: 0,
      width: 0,
      boxSizing: "border-box",
    }),
  },
  montoEmbeddedBoxLocked: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  embeddedLockBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  embeddedLockBtnLocked: {
    backgroundColor: "#E2E8F0",
  },
  embeddedLockSpacer: {
    width: 32,
    height: 32,
    flexShrink: 0,
  },
  embeddedClearBtn: {
    paddingHorizontal: 3,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  embeddedClearBtnMobile: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  embeddedGalloIcon: {
    fontSize: 17,
    textAlign: "center",
    includeFontPadding: false,
  },
  embeddedMontoInput: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    paddingHorizontal: 0,
    paddingVertical: 0,
    textAlign: "center",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      boxSizing: "border-box",
      minWidth: 0,
      width: 0,
    }),
  },
  embeddedMontoInputLocked: {
    color: "#64748B",
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  iconButtonLocked: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  inputSmall: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 14,
    color: "#0F172A",
    fontWeight: "700",
    textAlign: "center",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      minWidth: 0,
      width: 0,
      boxSizing: "border-box",
    }),
  },
  inputSmallLocked: {
    backgroundColor: "#F1F5F9",
    color: "#64748B",
  },
  inputSmallError: {
    borderColor: "#DC2626",
    backgroundColor: "#FEF2F2",
  },
  inputSmallRev: {
    backgroundColor: "#F0FDF4",
    borderColor: "#86EFAC",
    color: "#166534",
  },
  inputSmallMega: {
    backgroundColor: "#F5F3FF",
    borderColor: "#C4B5FD",
    color: "#5B21B6",
  },
  digitKeypadGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  digitKeyBtn: {
    width: "18%",
    flexGrow: 1,
    height: 40,
    minHeight: 40,
    borderRadius: 7,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  digitKeyText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  extrasSection: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  extraToggleRow: {
    flexDirection: "row",
    gap: 6,
    flexWrap: "wrap",
  },
  extraToggleChip: {
    flex: 1,
    minWidth: 100,
    height: 40,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 0,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  extrasInputsSection: {
    marginTop: 2,
    marginBottom: 2,
  },
  extraToggleChipRevActive: {
    backgroundColor: "#FEF2F2",
    borderColor: "#EF4444",
  },
  extraToggleChipMegaActive: {
    backgroundColor: "#F5F3FF",
    borderColor: "#8B5CF6",
  },
  extraToggleChipMultiActive: {
    backgroundColor: "#FFFBEB",
    borderColor: "#D97706",
  },
  extraToggleText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
  },
  extraToggleTextRevActive: {
    color: "#DC2626",
  },
  extraToggleTextMegaActive: {
    color: "#6D28D9",
  },
  extraToggleTextMultiActive: {
    color: "#B45309",
  },
  revBombIcon: {
    fontSize: 18,
    lineHeight: 20,
    marginRight: 2,
  },
  drumDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 3,
  },
  drumDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  megaHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  megaRowLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#6D28D9",
    letterSpacing: 0.5,
  },
  megaModeSwitch: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  megaModeSwitchCustom: {
    backgroundColor: "#7C3AED",
    borderColor: "#6D28D9",
  },
  megaModeSwitchText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#6D28D9",
  },
  megaModeSwitchTextCustom: {
    color: "#FFFFFF",
  },
  quickChipsRow: {
    width: "100%",
    marginTop: 10,
  },
  quickChip: {
    width: "100%",
    height: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  quickChipIcon: {
    fontSize: 15,
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },
  closedDrawBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  closedDrawBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "700",
    color: "#B91C1C",
  },
  disabledContent: {
    opacity: 0.5,
  },
});
