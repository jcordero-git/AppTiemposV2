import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  Switch,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { useSnackbar } from "../../context/SnackbarContext";
import { useAuth } from "../../context/AuthContext";
import { useKeypad, KeypadModalDock } from "../../context/KeypadContext";
import { getKeypadHeight } from "./NumericKeypadV2";
import { resolveBackendUrl } from "../../utils/v2/gamesApiClient";
import { convertNumero } from "../../utils/numeroUtils";
import {
  generateTiemposParejitas,
  generateTiemposTerminanEn,
  generateTiemposInicianCon,
  generateTiemposRango,
  generateMonazosTriples,
  generateMonazosTerminanEn,
  generateMonazosInicianCon,
  hasAllDistinctDigits,
} from "../../utils/v2/v2Combinatorics";

const TIEMPOS_CATEGORIES = [
  {
    id: "PAREJITAS",
    label: "Parejitas",
    desc: "00, 11, 22 ... 99 (10 jugadas)",
  },
  {
    id: "TERMINAN",
    label: "Terminan en...",
    desc: "10 números con dígito final (0-9)",
  },
  {
    id: "INICIAN",
    label: "Inician con...",
    desc: "10 números con dígito inicial (0-9)",
  },
  { id: "RANGO", label: "Rango (00-99)", desc: "Desde / Hasta numérico" },
  {
    id: "GALLOS",
    label: "Gallos Tapados",
    desc: "1, 3, 5 o 10 números sorpresa",
  },
  {
    id: "TEXTO",
    label: "Extraer de Texto",
    desc: "Parsea jugadas desde texto",
  },
];

const MONAZOS_CATEGORIES = [
  {
    id: "TRIPLES",
    label: "Triples (000..999)",
    desc: "0-0-0 hasta 9-9-9 en Orden (10 jugadas)",
  },
  {
    id: "TERMINAN",
    label: "Terminan en...",
    desc: "Filtra por 1 o 2 dígitos finales",
  },
  {
    id: "INICIAN",
    label: "Inician con...",
    desc: "Filtra por 1 o 2 dígitos iniciales",
  },
  {
    id: "GALLOS",
    label: "Gallos Tapados",
    desc: "1, 3, 5 o 10 triples sorpresa",
  },
];

const LOTTO_CATEGORIES = [
  {
    id: "GALLOS_LOTTO",
    label: "Gallos Tapados al Azar",
    desc: "Genera 1, 3, 5 o 10 jugadas de 5 bolitas",
  },
];

const GALLO_COUNTS = [1, 3, 5, 10];

export default function CategoriasPredeterminadasV2Modal({
  visible,
  onClose,
  selectedSorteo,
  onAddBatchPlays,
  categoriaDropdownRef,
  galloTapadoOptionRef,
  galloCountSelectorRef,
  forceDropdownOpen,
  forceSelectCategory,
  onOpenDropdownFromTour,
  onSelectGalloFromTour,
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { showSnackbar } = useSnackbar();
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = theme.isDarkMode ? theme.accentText : primaryColor;
  const iconBgColor = theme.isDarkMode ? theme.accentTint : `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const gameType = selectedSorteo?.gameType || "TIEMPOS_V2";
  const limits = selectedSorteo?.limits || {
    minBet: 100,
    maxBet: 50000,
    step: 100,
  };

  const categories = useMemo(() => {
    if (gameType === "MONAZOS") return MONAZOS_CATEGORIES;
    if (gameType === "LOTTO") return LOTTO_CATEGORIES;
    return TIEMPOS_CATEGORIES;
  }, [gameType]);

  const [selectedCat, setSelectedCat] = useState(
    categories[0]?.id || "PAREJITAS",
  );
  const [monto, setMonto] = useState("");
  const catMontoValueRef = useRef("");
  const catMontoInputRef = useRef(null);
  const [terminanEn, setTerminanEn] = useState("");
  const [inicianCon, setInicianCon] = useState("");
  const [rangoDesde, setRangoDesde] = useState("");
  const [rangoHasta, setRangoHasta] = useState("");
  const [galloCount, setGalloCount] = useState(1);
  const [freeText, setFreeText] = useState("");

  const { userData, logout } = useAuth();
  const backend_url = useMemo(() => resolveBackendUrl(userData), [userData]);
  const [loading, setLoading] = useState(false);
  const [isTextoFocused, setIsTextoFocused] = useState(false);

  const {
    openKeypad,
    toggleKeypad,
    closeKeypad,
    isKeypadVisible,
    activeFieldId,
    updateValue,
    dockRect,
  } = useKeypad();

  useEffect(() => {
    if (!visible && isKeypadVisible && activeFieldId?.startsWith("cat_")) {
      closeKeypad();
    }
  }, [visible, isKeypadVisible, activeFieldId, closeKeypad]);

  useEffect(() => {
    if (!visible || !isKeypadVisible) return;
    if (selectedCat === "TEXTO") {
      if (activeFieldId !== "cat_freeText") {
        openKeypad({
          fieldId: "cat_freeText",
          value: freeText,
          onChangeText: (v) => {
            setFreeText(v);
            updateValue("cat_freeText", v);
          },
          mode: "alphanumeric",
        });
      }
    } else if (!activeFieldId || !activeFieldId.startsWith("cat_")) {
      openKeypad({
        fieldId: "cat_monto",
        value: monto,
        onChangeText: (v) => {
          const clean = v.replace(/[^0-9]/g, "");
          setMonto(clean);
          updateValue("cat_monto", clean);
        },
        mode: "numeric",
      });
    }
  }, [visible, isKeypadVisible, selectedCat]);

  const fetchExtractNumbers = async (message) => {
    try {
      if (!backend_url) {
        showSnackbar("No se encontró la URL del servidor.", 3);
        return null;
      }
      if (!userData?.token) {
        showSnackbar("⚠️ Sesión no válida.", 3);
        if (logout) logout();
        return null;
      }

      const response = await fetch(
        `${backend_url}/api/ai/extract-numbers?token=${userData.token}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ message: message }),
        },
      );

      const data = await response.json();
      console.log("message", message);
      console.log("data", data);
      if (response.status === 401 || response.status === 403) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        if (logout) logout();
        return null;
      }
      if (data?.success === false) {
        console.warn(
          "error al extraer los numeros y montos del mensaje.",
          data?.message,
        );
        showSnackbar(
          data?.message || "Error al extraer los números y montos del mensaje.",
          3,
        );
        return null;
      }
      // Verifica si hay datos válidos
      if (response.ok && data && Object.keys(data).length > 0) {
        return data.data;
      } else {
        console.log("error al extraer los numeros y montos del mensaje.");
        showSnackbar("Error al extraer los números y montos del mensaje.", 3);
        return null;
      }
    } catch (error) {
      console.error(
        "error al extraer los numeros y montos del mensaje.",
        error,
      );
      showSnackbar("Error al extraer los números y montos del mensaje.", 3);
      return null;
    }
  };

  // Extras para TIEMPOS_V2
  const [revEnabled, setRevEnabled] = useState(false);
  const [montoRev, setMontoRev] = useState("");

  // Modalidad para MONAZOS
  const [monazosBetType, setMonazosBetType] = useState("ORDEN");

  // Switch +Revancha para LOTTO
  const [lottoRevancha, setLottoRevancha] = useState(false);

  // Dropdown colapsable para categorías de jugadas rápidas
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const expandAnim = useRef(new Animated.Value(0)).current;
  const arrowAnim = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef(null);
  const prevForceDropdownOpenRef = useRef(forceDropdownOpen);

  // Animación Top-Sheet móvil
  const [showModal, setShowModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-360)).current;

  const currentCat = useMemo(() => {
    return categories.find((c) => c.id === selectedCat) || categories[0];
  }, [categories, selectedCat]);

  const arrowRotate = arrowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  const dropdownHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 360],
  });

  const dropdownOpacity = expandAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0.6, 1],
  });

  const openDropdown = () => {
    setIsDropdownOpen(true);
    Animated.parallel([
      Animated.timing(expandAnim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(arrowAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      }),
    ]).start();
  };

  const closeDropdown = () => {
    Animated.parallel([
      Animated.timing(expandAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(arrowAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.ease),
        useNativeDriver: false,
      }),
    ]).start(() => {
      setIsDropdownOpen(false);
    });
  };

  const toggleDropdown = () => {
    if (categories.length <= 1) return;
    if (isDropdownOpen) {
      closeDropdown();
    } else {
      openDropdown();
    }
  };

  const handleSelectCategory = (catId) => {
    setSelectedCat(catId);
    closeDropdown();
    scrollViewRef.current?.scrollTo?.({ y: 0, animated: false });
  };

  useEffect(() => {
    if (forceDropdownOpen && !isDropdownOpen) {
      openDropdown();
    } else if (
      prevForceDropdownOpenRef.current &&
      !forceDropdownOpen &&
      isDropdownOpen
    ) {
      closeDropdown();
    }
    prevForceDropdownOpenRef.current = forceDropdownOpen;
  }, [forceDropdownOpen, isDropdownOpen]);

  useEffect(() => {
    if (forceSelectCategory && selectedCat !== forceSelectCategory) {
      handleSelectCategory(forceSelectCategory);
    }
  }, [forceSelectCategory, selectedCat]);

  useEffect(() => {
    setSelectedCat(categories[0]?.id || "PAREJITAS");
    setRevEnabled(false);
    setMontoRev("");
    setLottoRevancha(false);
    setMonazosBetType("ORDEN");
    setIsDropdownOpen(false);
    expandAnim.setValue(0);
    arrowAnim.setValue(0);
  }, [gameType, categories]);

  useEffect(() => {
    if (visible) {
      setIsDropdownOpen(false);
      expandAnim.setValue(0);
      arrowAnim.setValue(0);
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
    if (loading) return;
    setIsDropdownOpen(false);
    expandAnim.setValue(0);
    arrowAnim.setValue(0);
    setFreeText("");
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

  // Detectar si TIEMPOS_V2 soporta Reventados
  const exactoBetObj = useMemo(() => {
    if (gameType !== "TIEMPOS_V2") return null;
    return (
      (selectedSorteo?.betTypes || []).find((b) => b.code === "EXACTO") || null
    );
  }, [gameType, selectedSorteo]);

  const revExtra = useMemo(() => {
    return (
      (exactoBetObj?.extras || []).find((e) => e.code === "REVENTADOS") || null
    );
  }, [exactoBetObj]);

  // Detectar precios fijos de LOTTO / REVANCHA
  const lottoBetObj = useMemo(() => {
    if (gameType !== "LOTTO") return null;
    return (
      (selectedSorteo?.betTypes || []).find(
        (b) => b.code === "REGULAR" || b.code === "LOTTO",
      ) || null
    );
  }, [gameType, selectedSorteo]);

  const revanchaBetObj = useMemo(() => {
    if (gameType !== "LOTTO") return null;
    const fromExtras = (lottoBetObj?.extras || []).find(
      (e) => e.code === "REVANCHA",
    );
    if (fromExtras) return fromExtras;
    return (
      (selectedSorteo?.betTypes || []).find((b) => b.code === "REVANCHA") ||
      null
    );
  }, [gameType, selectedSorteo, lottoBetObj]);

  const validateBaseAmount = () => {
    const step = Number(limits.step) || 100;
    const minBet = Number(limits.minBet) || 100;
    const maxBet = Number(limits.maxBet) || 50000;
    const val = Number(monto) || 0;

    if (!val || val < minBet) {
      showSnackbar(`El monto mínimo es ₡${minBet.toLocaleString()}`, 3);
      return null;
    }
    if (val > maxBet) {
      showSnackbar(`El monto máximo es ₡${maxBet.toLocaleString()}`, 3);
      return null;
    }
    if (val % step !== 0) {
      showSnackbar(`El monto debe ser múltiplo de ₡${step}`, 3);
      return null;
    }
    return val;
  };

  const handleConfirm = async () => {
    if (!selectedSorteo) {
      showSnackbar("Seleccione un sorteo primero.", 3);
      return;
    }

    if (loading) return;

    const playsToAdd = [];

    if (gameType === "LOTTO") {
      const lottoBasePrice =
        Number(lottoBetObj?.price ?? lottoBetObj?.fixedAmount) ||
        Number(monto) ||
        Number(limits.minBet) ||
        600;
      const revanchaPrice =
        Number(revanchaBetObj?.price ?? revanchaBetObj?.fixedAmount) || 400;

      const lottoBetCode = lottoBetObj?.code || "REGULAR";
      for (let i = 0; i < galloCount; i++) {
        playsToAdd.push({
          betType: lottoBetCode,
          amount: lottoBasePrice,
          galloTapado: true,
          revancha: Boolean(lottoRevancha && revanchaBetObj),
          revanchaAmount: lottoRevancha && revanchaBetObj ? revanchaPrice : 0,
        });
      }

      if (onAddBatchPlays) onAddBatchPlays(playsToAdd);
      handleClose();
      return;
    }

    // Caso Extraer de Texto
    if (selectedCat === "TEXTO") {
      if (gameType !== "TIEMPOS_V2") {
        showSnackbar(
          "La extracción de texto solo está disponible para sorteos de 2 dígitos.",
          3,
        );
        return;
      }

      if (!freeText || !freeText.trim()) {
        showSnackbar("Pegue o ingrese el mensaje con números y montos.", 3);
        return;
      }

      setLoading(true);
      try {
        const result = await fetchExtractNumbers(freeText.trim());
        if (result && Array.isArray(result) && result.length > 0) {
          const plays = [];
          for (const item of result) {
            const numInt = parseInt(`${item.numero}`, 10);
            const amtInt = parseInt(`${item.monto}`, 10);

            // Validar que sea número de 2 dígitos (0 a 99) y monto válido
            if (isNaN(numInt) || numInt < 0 || numInt > 99) {
              continue;
            }
            if (isNaN(amtInt) || amtInt <= 0) {
              continue;
            }

            plays.push({
              betType: "EXACTO",
              selection: convertNumero(numInt),
              amount: amtInt,
              galloTapado: false,
            });
          }

          if (plays.length === 0) {
            showSnackbar(
              "No se encontraron jugadas válidas de 2 dígitos en el mensaje.",
              3,
            );
            return;
          }

          setFreeText("");
          if (onAddBatchPlays) onAddBatchPlays(plays);
          handleClose();
        } else if (result && Array.isArray(result) && result.length === 0) {
          showSnackbar("No se encontraron jugadas en el mensaje.", 3);
        }
      } catch (err) {
        console.error("Error al extraer jugadas de texto:", err);
        showSnackbar("Error al extraer los números y montos del mensaje.", 3);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Validar monto base para el resto de categorías
    const baseAmt = validateBaseAmount();
    if (!baseAmt) return;

    let revAmt = 0;
    if (gameType === "TIEMPOS_V2" && revEnabled && revExtra) {
      revAmt = Number(montoRev) || 0;
      const step = Number(limits.step) || 100;
      const minBet = Number(limits.minBet) || 100;
      const maxRatio = Number(
        revExtra?.amountRule?.ratio ?? revExtra?.maxRatioToExacto ?? 1,
      );
      if (!revAmt || revAmt < minBet || revAmt % step !== 0) {
        showSnackbar(
          `Ingrese un monto Reventado válido (múltiplo de ₡${step})`,
          3,
        );
        return;
      }
      if (revAmt > baseAmt * maxRatio) {
        showSnackbar(
          `El monto Reventado no puede superar ${maxRatio}x el monto Exacto`,
          3,
        );
        return;
      }
    }

    if (gameType === "TIEMPOS_V2") {
      if (selectedCat === "PAREJITAS") {
        const list = generateTiemposParejitas();
        list.forEach((sel) => {
          playsToAdd.push({
            betType: "EXACTO",
            selection: sel,
            amount: baseAmt,
            reventadosAmount: revAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "TERMINAN") {
        const list = generateTiemposTerminanEn(terminanEn);
        if (list.length === 0) {
          showSnackbar("Ingrese un dígito final (0-9).", 3);
          return;
        }
        list.forEach((sel) => {
          playsToAdd.push({
            betType: "EXACTO",
            selection: sel,
            amount: baseAmt,
            reventadosAmount: revAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "INICIAN") {
        const list = generateTiemposInicianCon(inicianCon);
        if (list.length === 0) {
          showSnackbar("Ingrese un dígito inicial (0-9).", 3);
          return;
        }
        list.forEach((sel) => {
          playsToAdd.push({
            betType: "EXACTO",
            selection: sel,
            amount: baseAmt,
            reventadosAmount: revAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "RANGO") {
        if (rangoDesde === "" || rangoHasta === "") {
          showSnackbar("Ingrese el rango Desde y Hasta (00-99).", 3);
          return;
        }
        const list = generateTiemposRango(rangoDesde, rangoHasta);
        if (list.length > 50) {
          showSnackbar("El rango máximo por lote es de 50 números.", 3);
          return;
        }
        list.forEach((sel) => {
          playsToAdd.push({
            betType: "EXACTO",
            selection: sel,
            amount: baseAmt,
            reventadosAmount: revAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "GALLOS") {
        for (let i = 0; i < galloCount; i++) {
          playsToAdd.push({
            betType: "EXACTO",
            amount: baseAmt,
            reventadosAmount: revAmt,
            galloTapado: true,
          });
        }
      }
    } else if (gameType === "MONAZOS") {
      if (selectedCat === "TRIPLES") {
        const list = generateMonazosTriples();
        list.forEach((sel) => {
          playsToAdd.push({
            betType: "ORDEN",
            selection: sel,
            amount: baseAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "TERMINAN") {
        const list = generateMonazosTerminanEn(terminanEn);
        if (list.length === 0) {
          showSnackbar("Ingrese 1 o 2 dígitos finales (ej. 5 o 25).", 3);
          return;
        }
        const requiresDistinct =
          monazosBetType === "DESORDEN" ||
          monazosBetType === "COMBO_ORDEN_DESORDEN";
        const filtered = requiresDistinct
          ? list.filter((s) => hasAllDistinctDigits(s))
          : list;
        filtered.slice(0, 50).forEach((sel) => {
          playsToAdd.push({
            betType: monazosBetType,
            selection: sel,
            amount: baseAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "INICIAN") {
        const list = generateMonazosInicianCon(inicianCon);
        if (list.length === 0) {
          showSnackbar("Ingrese 1 o 2 dígitos iniciales (ej. 7 o 72).", 3);
          return;
        }
        const requiresDistinct =
          monazosBetType === "DESORDEN" ||
          monazosBetType === "COMBO_ORDEN_DESORDEN";
        const filtered = requiresDistinct
          ? list.filter((s) => hasAllDistinctDigits(s))
          : list;
        filtered.slice(0, 50).forEach((sel) => {
          playsToAdd.push({
            betType: monazosBetType,
            selection: sel,
            amount: baseAmt,
            galloTapado: false,
          });
        });
      } else if (selectedCat === "GALLOS") {
        for (let i = 0; i < galloCount; i++) {
          playsToAdd.push({
            betType: monazosBetType,
            amount: baseAmt,
            galloTapado: true,
          });
        }
      }
    }

    if (playsToAdd.length === 0) {
      showSnackbar("No se generaron jugadas con esos parámetros.", 3);
      return;
    }

    if (onAddBatchPlays) onAddBatchPlays(playsToAdd);
    handleClose();
  };

  const isNative = Platform.OS !== "web";
  const dialogTop = isNative ? 42 : 74;
  const keypadTotalH = getKeypadHeight(height, isWeb, true);
  const webBottomLimit =
    !isNative && dockRect
      ? dockRect.top - 10
      : height - keypadTotalH - (isNative ? 28 : 90);
  const webDialogMaxHeight = isKeypadVisible
    ? Math.max(220, webBottomLimit - dialogTop)
    : isNative
      ? height - 56
      : height * 0.85;
  const scrollBodyMaxHeight = isWeb
    ? Math.max(120, webDialogMaxHeight - 140)
    : isKeypadVisible
      ? Math.max(120, height - keypadTotalH - 220)
      : height * 0.62;

  const renderBodyContent = () => (
    <ScrollView
      ref={scrollViewRef}
      style={{ maxHeight: scrollBodyMaxHeight }}
      contentContainerStyle={{ paddingBottom: 6 }}
      showsVerticalScrollIndicator={isWeb}
      nestedScrollEnabled={true}
      keyboardShouldPersistTaps="handled"
    >
      {/* Selector de Categoría (Dropdown colapsable con animación) */}
      <View style={styles.dropdownContainer}>
        <TouchableOpacity
          ref={categoriaDropdownRef}
          collapsable={false}
          activeOpacity={categories.length > 1 ? 0.75 : 1}
          onPress={() => {
            toggleDropdown();
            if (onOpenDropdownFromTour && !isDropdownOpen) {
              onOpenDropdownFromTour();
            }
          }}
          style={[
            styles.dropdownTrigger,
            {
              backgroundColor: theme.isDarkMode
                ? theme.accentTint
                : `${primaryColor}14`,
              borderColor: theme.isDarkMode
                ? theme.colors.borderStrong
                : primaryColor,
            },
          ]}
        >
          <View style={styles.dropdownTriggerLeft}>
            <Text
              style={[
                styles.catChipTitle,
                { color: accentColor, fontWeight: "800" },
              ]}
              numberOfLines={1}
            >
              {currentCat?.label}
            </Text>
            <Text style={styles.catChipDesc} numberOfLines={1}>
              {currentCat?.desc}
            </Text>
          </View>

          {categories.length > 1 && (
            <Animated.View
              style={[
                styles.dropdownArrowWrapper,
                { transform: [{ rotate: arrowRotate }] },
              ]}
            >
              <MaterialIcons
                name="keyboard-arrow-down"
                size={24}
                color={accentColor}
              />
            </Animated.View>
          )}
        </TouchableOpacity>

        {/* Lista expandible de opciones con animación suave */}
        {categories.length > 1 && (
          <Animated.View
            style={[
              styles.dropdownListWrapper,
              {
                maxHeight: dropdownHeight,
                opacity: dropdownOpacity,
              },
            ]}
            pointerEvents={isDropdownOpen ? "auto" : "none"}
          >
            <View style={styles.catGridDropdown}>
              {categories.map((cat) => {
                const isSelected = selectedCat === cat.id;
                const isGallo =
                  cat.id === "GALLOS" || cat.id === "GALLOS_LOTTO";
                const chip = (
                  <TouchableOpacity
                    key={cat.id}
                    activeOpacity={0.75}
                    onPress={() => {
                      handleSelectCategory(cat.id);
                      if (onSelectGalloFromTour && isGallo) {
                        onSelectGalloFromTour(cat.id);
                      }
                    }}
                    style={[
                      styles.catChip,
                      isSelected && {
                        backgroundColor: theme.isDarkMode
                          ? theme.accentTint
                          : `${primaryColor}14`,
                        borderColor: theme.isDarkMode
                          ? theme.colors.borderStrong
                          : primaryColor,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={[
                          styles.catChipTitle,
                          isSelected && {
                            color: accentColor,
                            fontWeight: "800",
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {cat.label}
                      </Text>
                      <Text style={styles.catChipDesc} numberOfLines={1}>
                        {cat.desc}
                      </Text>
                    </View>

                    {isSelected && (
                      <View
                        style={[
                          styles.checkCircle,
                          {
                            backgroundColor: theme.isDarkMode
                              ? "#3A3A46"
                              : primaryColor,
                          },
                        ]}
                      >
                        <MaterialIcons name="check" size={14} color="#FFFFFF" />
                      </View>
                    )}
                  </TouchableOpacity>
                );

                if (isGallo) {
                  return (
                    <View
                      key={cat.id}
                      ref={galloTapadoOptionRef}
                      collapsable={false}
                    >
                      {chip}
                    </View>
                  );
                }

                return chip;
              })}
            </View>
          </Animated.View>
        )}
      </View>

      {/* Selector de modalidad para MONAZOS (excepto Triples que son siempre ORDEN) */}
      {gameType === "MONAZOS" && selectedCat !== "TRIPLES" && (
        <View style={styles.sectionBox}>
          <Text style={styles.fieldLabel}>MODALIDAD 3 MONAZOS</Text>
          <View style={styles.pillsRow}>
            {(
              selectedSorteo?.betTypes || [{ code: "ORDEN", label: "Orden" }]
            ).map((bt) => {
              const active = monazosBetType === bt.code;
              return (
                <TouchableOpacity
                  key={bt.code}
                  onPress={() => setMonazosBetType(bt.code)}
                  style={[
                    styles.smallPill,
                    active && {
                      backgroundColor: primaryColor,
                      borderColor: theme.isDarkMode
                        ? theme.colors.borderStrong
                        : primaryColor,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.smallPillText,
                      active && { color: "#FFFFFF" },
                    ]}
                  >
                    {bt.label || bt.code}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Monto por jugada (cuando no es Texto Libre ni Lotto con monto fijo) */}
      {selectedCat !== "TEXTO" &&
        !(
          gameType === "LOTTO" &&
          (lottoBetObj?.price || lottoBetObj?.fixedAmount)
        ) && (
          <View style={styles.sectionBox}>
            <Text style={styles.fieldLabel}>MONTO POR JUGADA (₡)</Text>
            <View style={styles.inputContainer}>
              <TextInput
                ref={catMontoInputRef}
                placeholder={`Ej. ${limits.minBet || 100}`}
                placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
                showSoftInputOnFocus={false}
                inputMode="none"
                value={monto}
                onChangeText={(t) => {
                  const clean = t.replace(/[^0-9]/g, "");
                  catMontoValueRef.current = clean;
                  setMonto(clean);
                  updateValue("cat_monto", clean);
                }}
                onFocus={() => {
                  if (isNative || !isWeb || isKeypadVisible) {
                    openKeypad({
                      fieldId: "cat_monto",
                      value: catMontoValueRef.current,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "");
                        catMontoValueRef.current = clean;
                        setMonto(clean);
                        updateValue("cat_monto", clean);
                      },
                      mode: "numeric",
                      allowAmountsMode: true,
                      amountLimits: limits,
                    });
                  }
                }}
                keyboardType="number-pad"
                style={styles.standardInput}
              />
              {!!monto && (
                <TouchableOpacity
                  onPress={() => {
                    catMontoValueRef.current = "";
                    setMonto("");
                    updateValue("cat_monto", "");
                    catMontoInputRef.current?.focus();
                  }}
                  style={styles.clearButton}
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
                    isKeypadVisible && activeFieldId === "cat_monto" && styles.keypadToggleBtnActive,
                  ]}
                  onPress={() =>
                    toggleKeypad({
                      fieldId: "cat_monto",
                      value: catMontoValueRef.current,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "");
                        catMontoValueRef.current = clean;
                        setMonto(clean);
                        updateValue("cat_monto", clean);
                      },
                      mode: "numeric",
                      allowAmountsMode: true,
                      amountLimits: limits,
                    })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Mostrar teclado numérico"
                >
                  <MaterialIcons
                    name="keyboard"
                    size={18}
                    color={
                      isKeypadVisible && activeFieldId === "cat_monto"
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

      {/* Reventados opcional en TIEMPOS_V2 */}
      {gameType === "TIEMPOS_V2" && selectedCat !== "TEXTO" && revExtra && (
        <View style={styles.reventarCard}>
          <View style={styles.reventarHeader}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <MaterialIcons
                name="local-fire-department"
                size={18}
                color={
                  revEnabled
                    ? theme.isDarkMode
                      ? "#F87171"
                      : "#DC2626"
                    : theme.isDarkMode
                      ? theme.colors.textMuted
                      : "#94A3B8"
                }
              />
              <Text style={styles.reventarTitle}>Incluir Reventados</Text>
            </View>
            <Switch
              value={revEnabled}
              onValueChange={(v) => {
                setRevEnabled(v);
                if (v && !montoRev && monto) setMontoRev(monto);
              }}
              trackColor={{
                false: theme.isDarkMode ? "#383844" : "#CBD5E1",
                true: theme.isDarkMode ? "#4B4B5C" : primaryColor,
              }}
              thumbColor="#FFFFFF"
            />
          </View>
          {revEnabled && (
            <View style={[styles.inputContainer, { marginTop: 8 }]}>
              <TextInput
                placeholder="Monto Reventados (₡)"
                placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
                showSoftInputOnFocus={false}
                inputMode="none"
                value={montoRev}
                onChangeText={(t) => {
                  const clean = t.replace(/[^0-9]/g, "");
                  setMontoRev(clean);
                  updateValue("cat_montoRev", clean);
                }}
                onFocus={() => {
                  if (isNative || !isWeb || isKeypadVisible) {
                    openKeypad({
                      fieldId: "cat_montoRev",
                      value: montoRev,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "");
                        setMontoRev(clean);
                        updateValue("cat_montoRev", clean);
                      },
                      mode: "numeric",
                      allowAmountsMode: true,
                      amountLimits: limits,
                    });
                  }
                }}
                keyboardType="number-pad"
                style={styles.standardInput}
              />
              {isWeb && (
                <TouchableOpacity
                  style={[
                    styles.keypadToggleBtn,
                    isKeypadVisible && activeFieldId === "cat_montoRev" && styles.keypadToggleBtnActive,
                  ]}
                  onPress={() =>
                    toggleKeypad({
                      fieldId: "cat_montoRev",
                      value: montoRev,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "");
                        setMontoRev(clean);
                        updateValue("cat_montoRev", clean);
                      },
                      mode: "numeric",
                      allowAmountsMode: true,
                      amountLimits: limits,
                    })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Mostrar teclado numérico"
                >
                  <MaterialIcons
                    name="keyboard"
                    size={18}
                    color={
                      isKeypadVisible && activeFieldId === "cat_montoRev"
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      )}

      {/* Parámetros específicos según categoría */}
      {selectedCat === "TERMINAN" && (
        <View style={styles.sectionBox}>
          <Text style={styles.fieldLabel}>
            {gameType === "MONAZOS"
              ? "TERMINAN EN (1 O 2 DÍGITOS, EJ. 25)"
              : "DÍGITO FINAL (0-9)"}
          </Text>
          <View style={styles.inputContainer}>
            <TextInput
              placeholder={gameType === "MONAZOS" ? "Ej. 25" : "0 - 9"}
              placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
              showSoftInputOnFocus={false}
              inputMode="none"
              value={terminanEn}
              onChangeText={(t) => {
                const clean = t
                  .replace(/[^0-9]/g, "")
                  .slice(0, gameType === "MONAZOS" ? 2 : 1);
                setTerminanEn(clean);
                updateValue("cat_terminanEn", clean);
              }}
              onFocus={() => {
                if (isNative || !isWeb || isKeypadVisible) {
                  openKeypad({
                    fieldId: "cat_terminanEn",
                    value: terminanEn,
                    onChangeText: (v) => {
                      const clean = v
                        .replace(/[^0-9]/g, "")
                        .slice(0, gameType === "MONAZOS" ? 2 : 1);
                      setTerminanEn(clean);
                      updateValue("cat_terminanEn", clean);
                    },
                    mode: "numeric",
                  });
                }
              }}
              keyboardType="number-pad"
              maxLength={gameType === "MONAZOS" ? 2 : 1}
              style={[styles.standardInput, { textAlign: "center" }]}
            />
            {isWeb && (
              <TouchableOpacity
                style={[
                  styles.keypadToggleBtn,
                  isKeypadVisible &&
                    activeFieldId === "cat_terminanEn" &&
                    styles.keypadToggleBtnActive,
                ]}
                onPress={() =>
                  toggleKeypad({
                    fieldId: "cat_terminanEn",
                    value: terminanEn,
                    onChangeText: (v) => {
                      const clean = v
                        .replace(/[^0-9]/g, "")
                        .slice(0, gameType === "MONAZOS" ? 2 : 1);
                      setTerminanEn(clean);
                      updateValue("cat_terminanEn", clean);
                    },
                    mode: "numeric",
                  })
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessibilityLabel="Mostrar teclado numérico"
              >
                <MaterialIcons
                  name="keyboard"
                  size={18}
                  color={
                    isKeypadVisible && activeFieldId === "cat_terminanEn"
                      ? primaryColor
                      : "#64748B"
                  }
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {selectedCat === "INICIAN" && (
        <View style={styles.sectionBox}>
          <Text style={styles.fieldLabel}>
            {gameType === "MONAZOS"
              ? "INICIAN CON (1 O 2 DÍGITOS, EJ. 72)"
              : "DÍGITO INICIAL (0-9)"}
          </Text>
          <View style={styles.inputContainer}>
            <TextInput
              placeholder={gameType === "MONAZOS" ? "Ej. 72" : "0 - 9"}
              placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
              showSoftInputOnFocus={false}
              inputMode="none"
              value={inicianCon}
              onChangeText={(t) => {
                const clean = t
                  .replace(/[^0-9]/g, "")
                  .slice(0, gameType === "MONAZOS" ? 2 : 1);
                setInicianCon(clean);
                updateValue("cat_inicianCon", clean);
              }}
              onFocus={() => {
                if (isNative || !isWeb || isKeypadVisible) {
                  openKeypad({
                    fieldId: "cat_inicianCon",
                    value: inicianCon,
                    onChangeText: (v) => {
                      const clean = v
                        .replace(/[^0-9]/g, "")
                        .slice(0, gameType === "MONAZOS" ? 2 : 1);
                      setInicianCon(clean);
                      updateValue("cat_inicianCon", clean);
                    },
                    mode: "numeric",
                  });
                }
              }}
              keyboardType="number-pad"
              maxLength={gameType === "MONAZOS" ? 2 : 1}
              style={[styles.standardInput, { textAlign: "center" }]}
            />
            {isWeb && (
              <TouchableOpacity
                style={[
                  styles.keypadToggleBtn,
                  isKeypadVisible &&
                    activeFieldId === "cat_inicianCon" &&
                    styles.keypadToggleBtnActive,
                ]}
                onPress={() =>
                  toggleKeypad({
                    fieldId: "cat_inicianCon",
                    value: inicianCon,
                    onChangeText: (v) => {
                      const clean = v
                        .replace(/[^0-9]/g, "")
                        .slice(0, gameType === "MONAZOS" ? 2 : 1);
                      setInicianCon(clean);
                      updateValue("cat_inicianCon", clean);
                    },
                    mode: "numeric",
                  })
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessibilityLabel="Mostrar teclado numérico"
              >
                <MaterialIcons
                  name="keyboard"
                  size={18}
                  color={
                    isKeypadVisible && activeFieldId === "cat_inicianCon"
                      ? primaryColor
                      : "#64748B"
                  }
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {selectedCat === "RANGO" && (
        <View style={styles.sectionBox}>
          <Text style={styles.fieldLabel}>RANGO DESDE / HASTA (00-99)</Text>
          <View style={styles.rangeRow}>
            <View style={[styles.inputContainer, { flex: 1 }]}>
              <TextInput
                placeholder="Desde (00)"
                placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
                showSoftInputOnFocus={false}
                inputMode="none"
                value={rangoDesde}
                onChangeText={(t) => {
                  const clean = t.replace(/[^0-9]/g, "").slice(0, 2);
                  setRangoDesde(clean);
                  updateValue("cat_rangoDesde", clean);
                }}
                onFocus={() => {
                  if (isNative || !isWeb || isKeypadVisible) {
                    openKeypad({
                      fieldId: "cat_rangoDesde",
                      value: rangoDesde,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "").slice(0, 2);
                        setRangoDesde(clean);
                        updateValue("cat_rangoDesde", clean);
                      },
                      mode: "numeric",
                    });
                  }
                }}
                keyboardType="number-pad"
                maxLength={2}
                style={[styles.standardInput, { textAlign: "center" }]}
              />
              {isWeb && (
                <TouchableOpacity
                  style={[
                    styles.keypadToggleBtn,
                    isKeypadVisible &&
                      activeFieldId === "cat_rangoDesde" &&
                      styles.keypadToggleBtnActive,
                  ]}
                  onPress={() =>
                    toggleKeypad({
                      fieldId: "cat_rangoDesde",
                      value: rangoDesde,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "").slice(0, 2);
                        setRangoDesde(clean);
                        updateValue("cat_rangoDesde", clean);
                      },
                      mode: "numeric",
                    })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Mostrar teclado numérico"
                >
                  <MaterialIcons
                    name="keyboard"
                    size={16}
                    color={
                      isKeypadVisible && activeFieldId === "cat_rangoDesde"
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
            <MaterialIcons
              name="arrow-forward"
              size={18}
              color={theme.isDarkMode ? theme.colors.textMuted : "#94A3B8"}
              style={{ marginHorizontal: 8 }}
            />
            <View style={[styles.inputContainer, { flex: 1 }]}>
              <TextInput
                placeholder="Hasta (99)"
                placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
                showSoftInputOnFocus={false}
                inputMode="none"
                value={rangoHasta}
                onChangeText={(t) => {
                  const clean = t.replace(/[^0-9]/g, "").slice(0, 2);
                  setRangoHasta(clean);
                  updateValue("cat_rangoHasta", clean);
                }}
                onFocus={() => {
                  if (isNative || !isWeb || isKeypadVisible) {
                    openKeypad({
                      fieldId: "cat_rangoHasta",
                      value: rangoHasta,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "").slice(0, 2);
                        setRangoHasta(clean);
                        updateValue("cat_rangoHasta", clean);
                      },
                      mode: "numeric",
                    });
                  }
                }}
                keyboardType="number-pad"
                maxLength={2}
                style={[styles.standardInput, { textAlign: "center" }]}
              />
              {isWeb && (
                <TouchableOpacity
                  style={[
                    styles.keypadToggleBtn,
                    isKeypadVisible &&
                      activeFieldId === "cat_rangoHasta" &&
                      styles.keypadToggleBtnActive,
                  ]}
                  onPress={() =>
                    toggleKeypad({
                      fieldId: "cat_rangoHasta",
                      value: rangoHasta,
                      onChangeText: (v) => {
                        const clean = v.replace(/[^0-9]/g, "").slice(0, 2);
                        setRangoHasta(clean);
                        updateValue("cat_rangoHasta", clean);
                      },
                      mode: "numeric",
                    })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityLabel="Mostrar teclado numérico"
                >
                  <MaterialIcons
                    name="keyboard"
                    size={16}
                    color={
                      isKeypadVisible && activeFieldId === "cat_rangoHasta"
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      )}

      {(selectedCat === "GALLOS" || selectedCat === "GALLOS_LOTTO") && (
        <View
          ref={galloCountSelectorRef}
          collapsable={false}
          style={styles.sectionBox}
        >
          <Text style={styles.fieldLabel}>CANTIDAD DE GALLOS TAPADOS</Text>
          <View style={styles.pillsRow}>
            {GALLO_COUNTS.map((cnt) => {
              const active = galloCount === cnt;
              return (
                <TouchableOpacity
                  key={cnt}
                  onPress={() => setGalloCount(cnt)}
                  style={[
                    styles.countPill,
                    active && {
                      backgroundColor: primaryColor,
                      borderColor: theme.isDarkMode
                        ? theme.colors.borderStrong
                        : primaryColor,
                    },
                  ]}
                >
                  <MaterialIcons
                    name="casino"
                    size={15}
                    color={
                      active
                        ? "#FFFFFF"
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B"
                    }
                  />
                  <Text
                    style={[
                      styles.countPillText,
                      active && { color: "#FFFFFF" },
                    ]}
                  >
                    {cnt} {cnt === 1 ? "jugada" : "jugadas"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {gameType === "LOTTO" && revanchaBetObj && (
            <View style={[styles.reventarCard, { marginTop: 10 }]}>
              <View style={styles.reventarHeader}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <MaterialIcons
                    name="stars"
                    size={18}
                    color={
                      lottoRevancha
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.textMuted
                          : "#94A3B8"
                    }
                  />
                  <Text style={styles.reventarTitle}>Incluir +Revancha</Text>
                </View>
                <Switch
                  value={lottoRevancha}
                  onValueChange={setLottoRevancha}
                  trackColor={{
                    false: theme.isDarkMode ? "#383844" : "#CBD5E1",
                    true: theme.isDarkMode ? "#4B4B5C" : primaryColor,
                  }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>
          )}
        </View>
      )}

      {selectedCat === "TEXTO" && (
        <View style={styles.sectionBox}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 4,
            }}
          >
            <Text style={styles.fieldLabel}>PEGAR MENSAJE CON JUGADAS</Text>
            {isWeb && (
              <TouchableOpacity
                style={[
                  styles.keypadToggleBtn,
                  isKeypadVisible &&
                    activeFieldId === "cat_freeText" &&
                    styles.keypadToggleBtnActive,
                  { flexDirection: "row", alignItems: "center", gap: 4 },
                ]}
                onPress={() =>
                  toggleKeypad({
                    fieldId: "cat_freeText",
                    value: freeText,
                    onChangeText: (v) => {
                      setFreeText(v);
                      updateValue("cat_freeText", v);
                    },
                    mode: "alphanumeric",
                  })
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              >
                <MaterialIcons
                  name="keyboard"
                  size={16}
                  color={
                    isKeypadVisible && activeFieldId === "cat_freeText"
                      ? accentColor
                      : theme.isDarkMode
                        ? theme.colors.icon
                        : "#64748B"
                  }
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color:
                      isKeypadVisible && activeFieldId === "cat_freeText"
                        ? accentColor
                        : theme.isDarkMode
                          ? theme.colors.icon
                          : "#64748B",
                  }}
                >
                  Teclado
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <View
            style={[
              styles.textAreaContainer,
              isTextoFocused && { borderColor: accentColor },
            ]}
          >
            <TextInput
              placeholder="Pega aquí el mensaje con números y montos..."
              placeholderTextColor={theme.isDarkMode ? theme.colors.placeholder : "#94A3B8"}
              showSoftInputOnFocus={false}
              inputMode="none"
              value={freeText}
              onChangeText={(t) => {
                setFreeText(t);
                updateValue("cat_freeText", t);
              }}
              multiline
              numberOfLines={4}
              editable={!loading}
              onFocus={() => {
                setIsTextoFocused(true);
                if (!loading && (isNative || !isWeb || isKeypadVisible)) {
                  openKeypad({
                    fieldId: "cat_freeText",
                    value: freeText,
                    onChangeText: (v) => {
                      setFreeText(v);
                      updateValue("cat_freeText", v);
                    },
                    mode: "alphanumeric",
                  });
                }
              }}
              onBlur={() => setIsTextoFocused(false)}
              style={styles.textAreaInput}
            />
          </View>
        </View>
      )}
    </ScrollView>
  );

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
          <Dialog.Content style={{ paddingBottom: 4 }}>
            <View style={styles.webHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[styles.iconCircle, { backgroundColor: iconBgColor }]}
                >
                  <MaterialIcons name="bolt" size={22} color={accentColor} />
                </View>
                <Text style={styles.webTitle}>JUGADAS RÁPIDAS</Text>
              </View>

              <TouchableOpacity
                onPress={handleClose}
                style={[styles.closeButton, loading && { opacity: 0.5 }]}
                activeOpacity={0.7}
                disabled={loading}
              >
                <MaterialIcons
                  name="close"
                  size={18}
                  color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
                />
              </TouchableOpacity>
            </View>

            {renderBodyContent()}
          </Dialog.Content>

          <Dialog.Actions>
            <Button
              mode="contained"
              buttonColor={theme.isDarkMode ? "#2B2B34" : "#0F172A"}
              textColor="#FFFFFF"
              style={{ borderRadius: 8, marginBottom: 10 }}
              onPress={handleConfirm}
              loading={loading}
              disabled={loading}
            >
              APLICAR
            </Button>
          </Dialog.Actions>
        </Dialog>
        <KeypadModalDock fieldPrefix="cat_" />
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
            onPress={loading ? undefined : handleClose}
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
                <MaterialIcons name="bolt" size={19} color={accentColor} />
              </View>
              <Text style={styles.mobileTitle}>JUGADAS RÁPIDAS</Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={[styles.closeButton, loading && { opacity: 0.5 }]}
              activeOpacity={0.7}
              disabled={loading}
            >
              <MaterialIcons
                name="close"
                size={18}
                color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {renderBodyContent()}

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[
                styles.confirmActionButton,
                { backgroundColor: theme.isDarkMode ? "#2B2B34" : "#0F172A" },
                loading && { opacity: 0.7 },
              ]}
              onPress={handleConfirm}
              activeOpacity={0.8}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                  style={{ marginRight: 6 }}
                />
              ) : (
                <MaterialIcons
                  name="check"
                  size={18}
                  color="#FFFFFF"
                  style={{ marginRight: 6 }}
                />
              )}
              <Text style={styles.confirmActionText}>
                {loading ? "Extrayendo..." : "Aplicar"}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.handleBar} />
        </Animated.View>

        <KeypadModalDock fieldPrefix="cat_" />
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  dialogWebBase: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    marginHorizontal: 20,
    overflow: "hidden",
  },
  actionButton: {
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    borderRadius: 8,
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  webTitle: {
    fontWeight: "bold",
    color: "#0F172A",
    fontSize: 17,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mobileTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0F172A",
    letterSpacing: 0.3,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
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
  dropdownContainer: {
    marginBottom: 8,
  },
  dropdownTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  dropdownTriggerLeft: {
    flex: 1,
    paddingRight: 8,
  },
  dropdownArrowWrapper: {
    marginLeft: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  dropdownListWrapper: {
    overflow: "hidden",
  },
  catGridDropdown: {
    gap: 6,
    paddingTop: 6,
    paddingBottom: 2,
  },
  catGrid: {
    gap: 6,
    marginBottom: 10,
  },
  catChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  catChipTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  catChipDesc: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionBox: {
    marginTop: 8,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    marginBottom: 4,
    letterSpacing: 0.4,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
  },
  standardInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
    paddingVertical: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
    }),
  },
  clearButton: {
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
  rangeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  smallPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  smallPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  countPill: {
    flex: 1,
    minWidth: 75,
    flexDirection: "row",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  countPillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
  },
  reventarCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    marginTop: 8,
  },
  reventarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reventarTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },
  textAreaContainer: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 8,
    height: 96,
  },
  textAreaInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    textAlignVertical: "top",
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
    }),
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  closeActionButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeActionText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#EF4444",
  },
  confirmActionButton: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 8,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  confirmActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
