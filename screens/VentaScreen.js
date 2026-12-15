/* global setTimeout, clearTimeout, fetch */
import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  TextInput,
  Switch,
  FlatList,
  useWindowDimensions,
  Alert,
  Platform,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
  StatusBar,
  Modal,
  Dimensions,
  TouchableHighlight,
  InteractionManager,
} from "react-native";
import {
  Menu,
  Divider,
  Provider,
  Portal,
  Dialog,
  Button,
} from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { WebView } from "react-native-webview";
import JsBarcode from "jsbarcode";

import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import { generateHTML } from "../utils/share/generateHTML";
import PrinterUtils from "../utils/print/printerUtils";

import { useCameraPermissions } from "expo-camera";
import { CameraView } from "expo-camera"; // ✅ import correcto del componente

import Octicons from "@expo/vector-icons/Octicons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSnackbar } from "../context/SnackbarContext"; // Ajusta el path

import DateTimePicker from "@react-native-community/datetimepicker";
import DatePickerWeb from "../components/DatePickerWeb";
import DatePickerNativeModal from "../components/DatePickerNativeModal";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useTour } from "../context/TourContext";
import ShowcaseSpotlight from "../components/showcase/ShowcaseSpotlight";
import SorteoSelectorModal from "../components/SorteoSelectorModal";
import RestringidosModal from "../components/RestringidosModal";
import TiemposVendidosModal from "../components/TiemposVendidosModal";
import VentaMenuModal from "../components/VentaMenuModal";
import PreCargarModal from "../components/PreCargarModal";
import CategoriasPredeterminadasModal from "../components/CategoriasPredeterminadasModal";
import PrintTicketModal from "../components/PrintTicketModal";
import DesgloseVentaModal from "../components/DesgloseVentaModal";
import ConfirmModal from "../components/ConfirmModal";
import RestringidoAvisoModal from "../components/RestringidoAvisoModal";
import mSorteo from "../models/mSorteoSingleton.js";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";
import { useTiempo } from "../models/mTiempoContext";
import {
  convertNumero,
  validateMonto,
  expandRestrictedRules,
} from "../utils/numeroUtils";
import { parseMessage } from "../utils/UtilParseMessageAI";
import Constants from "expo-constants";
import { formatDate, formatDateLocal } from "../utils/datetimeUtils"; // ajusta el path si es necesario
import {
  isAvailableOn,
  resetSorteoSingleton,
} from "../utils/drawCategoryAvailability";
import { useIsFocused } from "@react-navigation/native";
import useCheckAppVersion from "../utils/versionChecker";
import getHtml2Canvas from "../utils/getHtml2Canvas";
import { el, tr } from "date-fns/locale";

//import crashlytics from "@react-native-firebase/crashlytics";
let crashlytics;
if (Platform.OS !== "web") {
  crashlytics = require("@react-native-firebase/crashlytics").default;
}

export default function VentaScreen({ navigation, route }) {
  //const crashlytics = getCrashlytics();
  const ticketRef = useRef(null);
  const { width: windowWidth } = useWindowDimensions();
  const isWebLayout = windowWidth > 710;
  const [html, setHtml] = React.useState(null);
  const [loaded, setLoaded] = useState(false);
  const [webviewHeight, setWebviewHeight] = useState(100); // altura inicial mínima
  const [iframeHeight, setIframeHeight] = useState(100);
  const iframeRef = useRef(null);
  const [generateImage, setGenerateImage] = useState(false);
  const [items, setItems] = useState([]);
  const [pendingValidations, setPendingValidations] = useState(0);
  const validationPromiseRef = useRef(Promise.resolve());
  const itemsQueueRef = useRef([]);
  const galloTapadoKeysRef = useRef(new Set());

  useEffect(() => {
    itemsQueueRef.current = items;
  }, [items]);

  const { showSnackbar, showConfirm } = useSnackbar();
  const { isStepPending, markStepCompleted } = useTour();
  const [galloTourStep, setGalloTourStep] = useState(0); // 0 = inactivo, 1..4 = pasos del tour
  const galloTourStepRef = useRef(0);
  const menuHeaderRef = useRef(null);
  const menuCategoriasItemRef = useRef(null);
  const categoriaDropdownRef = useRef(null);
  const galloTapadoOptionRef = useRef(null);
  const tourTimerRef = useRef(null);

  const clearTourTimers = useCallback(() => {
    if (tourTimerRef.current) {
      clearTimeout(tourTimerRef.current);
      tourTimerRef.current = null;
    }
  }, []);

  const safeTourTimeout = useCallback(
    (fn, delay) => {
      clearTourTimers();
      tourTimerRef.current = setTimeout(() => {
        tourTimerRef.current = null;
        fn();
      }, delay);
    },
    [clearTourTimers],
  );

  useEffect(() => {
    return () => {
      clearTourTimers();
    };
  }, [clearTourTimers]);

  const updateGalloTourStep = useCallback((step) => {
    galloTourStepRef.current = step;
    setGalloTourStep(step);
  }, []);

  useEffect(() => {
    galloTourStepRef.current = galloTourStep;
  }, [galloTourStep]);

  // Transición Paso 1 -> Paso 2 (abrir menú con espera de animación en móvil: 350ms, web: 80ms)
  const handleGalloStep1To2 = useCallback(() => {
    openMenuHeader();
    const delay = isWebLayout ? 80 : 350;
    safeTourTimeout(() => {
      updateGalloTourStep(2);
    }, delay);
  }, [isWebLayout, safeTourTimeout, updateGalloTourStep]);

  // Transición Paso 2 -> Paso 3 (cerrar menú, esperar salida, abrir categorías, esperar entrada)
  const handleGalloStep2To3 = useCallback(() => {
    updateGalloTourStep(0);
    closeMenuHeader();
    const closeDelay = isWebLayout ? 40 : 240;
    safeTourTimeout(() => {
      setDialogVisible(true);
      const openDelay = isWebLayout ? 80 : 350;
      safeTourTimeout(() => {
        updateGalloTourStep(3);
      }, openDelay);
    }, closeDelay);
  }, [isWebLayout, safeTourTimeout, updateGalloTourStep]);

  // Transición Paso 3 -> Paso 4 (abrir selector dropdown con espera de animación)
  const handleGalloStep3To4 = useCallback(() => {
    updateGalloTourStep(0);
    openCategoriaSelector();
    const openDelay = isWebLayout ? 80 : 350;
    safeTourTimeout(() => {
      updateGalloTourStep(4);
    }, openDelay);
  }, [isWebLayout, safeTourTimeout, updateGalloTourStep]);

  // Cancelar o descartar tour
  const handleDismissGalloTour = useCallback(() => {
    clearTourTimers();
    updateGalloTourStep(0);
    markStepCompleted("gallo_tapado_tour");
  }, [clearTourTimers, markStepCompleted, updateGalloTourStep]);

  const [menuVisibleHeader, setMenuVisibleHeader] = useState(false);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [categoriaDialogVisible, setCategoriaDialogVisible] = useState(false); // Diálogo selector de categoría
  const [dialogTicketsVisible, setDialogTicketsVisible] = useState(false);
  const [dialogRestringidoVisible, setDialogRestringidoVisible] =
    useState(false);
  const [dialogPrintVisible, setDialogPrintVisible] = useState(false);
  const [dialogPrecargarVisible, setDialogPrecargarVisible] = useState(false);
  const [dialogDesgloseVentaVisible, setDialogDesgloseVentaVisible] =
    useState(false);

  const [codigo, setCodigo] = useState("");
  const [idTicketSeleccionado, setIdTicketSeleccionado] = useState(0);
  const [idTicketRechazado, setIdTicketRechazado] = useState(null);
  const [posisionSorteoModalAlaIzquierda, setposisionSorteoModalAlaIzquierda] =
    useState(false);

  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState(null);
  const [categoriasMonto, setCategoriasMonto] = useState("");
  const [categoriasMontoReventado, setCategoriasMontoReventado] = useState("");
  const [categoriasTerminaEn, setCategoriasTerminaEn] = useState("");
  const [categoriasInicianCon, setCategoriasInicianCon] = useState("");
  const [categoriasDesde, setCategoriasDesde] = useState("");
  const [categoriasHasta, setCategoriasHasta] = useState("");
  const [categoriasExtraerTexto, setCategoriasExtraerTexto] = useState("");
  const [loading, setLoading] = useState(false);
  let tiempoNumerosBackup = null;
  const ejecutadoPorRestringidoDialogRef = useRef(false);
  const [hovered, setHovered] = useState(false);
  const [totalHovered, setTotalHovered] = useState(false);

  const [ventaTotalNormalFloat, setVentaTotalNormalFloat] = useState(0);
  const [ventaTotalReventadosFloat, setVentaTotalReventadosFloat] = useState(0);
  const [ventaTotalTotalFloat, setVentaTotalTotalFloat] = useState(0);

  const [permission, requestPermission] = useCameraPermissions();
  const [modalCameraVisible, setModalCameraVisible] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [scannedData, setScannedData] = useState("");
  const cameraRef = useRef(null);

  const [categoriasMontoTemporal, setCategoriasMontoTemporal] =
    useState(categoriasMonto);
  const { tiempo, setTiempo, resetTiempo, setClientName } = useTiempo();
  const { userData, logout, ticketProfile, login, saveTicketProfile } =
    useAuth();
  const { theme } = useTheme();
  //const token = userData.token;

  const menuAnchorRef = useRef(null);
  const settingBackendURL = userData.settings.find(
    (s) => s.backend_url !== undefined,
  );
  const backend_url = settingBackendURL ? settingBackendURL.backend_url : "";
  const settingPorcentakeRevRestringido = userData.settings.find(
    (s) => s.porcentaje_reventado_restringido !== undefined,
  );
  const { checkVersion } = useCheckAppVersion(false);

  useEffect(() => {
    if (Platform.OS !== "web" && crashlytics) {
      crashlytics().setUserId(userData.id?.toString() ?? "unknown");
      crashlytics().setAttributes({
        id: userData.id?.toString() ?? "unknown",
        usuario: userData.name?.toString() ?? "unknown",
        backendUrl: backend_url?.toString() ?? "unknown",
        screen: "ventas",
      });
      crashlytics().log("📌 Entrando a pantalla VentaScreen");
    }
  }, [userData, backend_url]);

  const cerrarButtonRef = useRef(null);

  useEffect(() => {
    if (Platform.OS === "android") {
      checkVersion();
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === "android") {
        StatusBar.setBackgroundColor(theme.primary, false);
        StatusBar.setBarStyle("light-content", false);
      }
    }, [theme.primary]),
  );

  useEffect(() => {
    if (Platform.OS === "android") {
      StatusBar.setBackgroundColor(theme.primary, false);
      StatusBar.setBarStyle("light-content", false);
    }
  }, [theme.primary]);

  useEffect(() => {
    if (dialogVisible) setCategoriasMontoTemporal(categoriasMonto);
  }, [dialogVisible]);

  const openMenuHeader = () => setMenuVisibleHeader(true);
  const closeMenuHeader = () => setMenuVisibleHeader(false);

  //PROMESAS
  const resolverDialogRef = useRef(null);
  const [dialogNumeroRestringido, setDialogNumeroRestringido] = useState("");
  const [
    dialogMontoRestringidoDisponible,
    setDialogMontoRestringidoDisponible,
  ] = useState("");
  function esperarConfirmacionDialog(numero, montoDisponible) {
    return new Promise((resolve) => {
      setDialogNumeroRestringido(numero);
      setDialogMontoRestringidoDisponible(montoDisponible);
      setDialogRestringidoVisible(true);
      resolverDialogRef.current = resolve;
    });
  }

  const dialogAbierto = dialogRestringidoVisible || dialogPrecargarVisible;
  useEffect(() => {
    if (Platform.OS === "web" && dialogAbierto) {
      const timeout = window.setTimeout(() => {
        const boton = window.document.querySelector(
          '[aria-label="cerrar-boton"]',
        );
        if (boton) {
          boton.focus();
          console.log("Botón CANCELAR enfocado");
        } else {
          console.log("Botón CANCELAR no encontrado");
        }
      }, 100);

      return () => window.clearTimeout(timeout);
    }
  }, [dialogAbierto]);

  // 🔹 MÉTODOS DEL DIÁLOGO

  const openDialoPrint = () => {
    setDialogPrintVisible(true);
  };

  const closeDialogPrint = () => {
    setDialogPrintVisible(false);
  };

  const openDialogRestringido = () => {
    setDialogRestringidoVisible(true);
  };

  const closeDialogRestringido = async () => {
    setNumero("");
    //numeroRef.current?.focus();
    setDialogRestringidoVisible(false);
  };

  const closeDialogDesgloseVenta = async () => {
    setDialogDesgloseVentaVisible(false);
  };

  const closeDialogPreCarga = async () => {
    setDialogPrecargarVisible(false);
    setCodigo("");
  };

  const actualizaRestringidos = async () => {
    // Paso 1: Obtener restricciones
    const response = await fetch(
      //`https://3jbe.tiempos.website/api/restrictedNumbers/byUser/${userData.id}/${mSorteo.id}`,
      `${backend_url}/api/restrictedNumbers/byUser/${userData.id}/${mSorteo.id}`,
    );
    const data = await response.json();

    const diaDelMes = new Date().getDate().toString().padStart(2, "0");
    const reglasProcesadas = data.map((item) => {
      if (item.restricted === "{DATE}") {
        return { ...item, restricted: diaDelMes };
      }
      return item;
    });
    mSorteo.restringidos = reglasProcesadas;
  };

  const openDialogTickets = () => {
    Keyboard.dismiss(); // Oculta el teclado
    const actualizaTiemposVendidos = async () => {
      const { tiemposVendidos, lastTicketNumber } =
        await fetchTiemposAnteriores(
          tiempoRef.current?.drawCategoryId,
          tiempoRef.current?.drawDate,
        );
    };
    actualizaTiemposVendidos();
    setDialogTicketsVisible(true);
  };

  const closeDialogTickets = () => {
    setDialogTicketsVisible(false);
  };
  const openDialogCategorias = useCallback(() => {
    if (galloTourStepRef.current === 2) {
      handleGalloStep2To3();
    } else {
      closeMenuHeader();
      setDialogVisible(true);
    }
  }, [handleGalloStep2To3]);

  const closeDialogCategorias = () => {
    setDialogVisible(false);
    if (galloTourStepRef.current > 0) {
      updateGalloTourStep(0);
      markStepCompleted("gallo_tapado_tour");
    }
    setCategoriaSeleccionada(null);
    setCategoriasMonto("");
    setCategoriasMontoReventado("");
    setCategoriasTerminaEn("");
    setCategoriasInicianCon("");
    setCategoriasDesde("");
    setCategoriasHasta("");
    setCategoriasExtraerTexto("");
  };

  const SelectTicket = () => {
    closeDialogTickets();
  };

  const OKDialogCategorias = async () => {
    let montoTemp;
    let montoRevTemp = 0;
    if (categoriaSeleccionada !== "Extraer de Texto") {
      montoTemp = parseInt(categoriasMonto);
      if (!validateMonto(montoTemp)) {
        //Alert.alert("Monto inválido", "Debe ser un múltiplo de 50.");
        showSnackbar("Monto no permitido.", 3);
        return;
      }
      if (reventar) {
        montoRevTemp = parseInt(categoriasMontoReventado);
        if (!validateMonto(montoRevTemp)) {
          showSnackbar("Monto reventado no permitido.", 3);
          return;
        }
        if (montoTemp < montoRevTemp) {
          showSnackbar("El monto reventado no puede ser mayor al normal.", 3);
          return;
        }
      }
    }
    setDialogVisible(false);
    setLoading(true);

    // Envolver todo el proceso de categorías en la cola de validación
    validationPromiseRef.current = validationPromiseRef.current.then(
      async () => {
        try {
          let currentItems = [...itemsQueueRef.current];

          const procesarLote = async (numerosALoad) => {
            for (const numObj of numerosALoad) {
              const [nextItems, isValid] =
                await verificaRestringidosYAgregaNumero(
                  numObj.monto,
                  numObj.numero,
                  numObj.reventar,
                  numObj.montoReventado,
                  currentItems,
                  tiemposAnteriores,
                );
              if (isValid) {
                currentItems = nextItems;
                itemsQueueRef.current = nextItems;
                setItems([...nextItems]);
              }
            }
          };

          if (categoriaSeleccionada === "Parejitas") {
            const lote = [];
            for (let i = 0; i <= 9; i++) {
              lote.push({
                monto: montoTemp,
                numero: convertNumero(parseInt(`${i}${i}`)),
                reventar,
                montoReventado: montoRevTemp,
              });
            }
            await procesarLote(lote);
          } else if (categoriaSeleccionada === "Terminan en...") {
            const lote = [];
            for (let i = 0; i <= 9; i++) {
              lote.push({
                monto: montoTemp,
                numero: convertNumero(parseInt(`${i}${categoriasTerminaEn}`)),
                reventar,
                montoReventado: montoRevTemp,
              });
            }
            await procesarLote(lote);
          } else if (categoriaSeleccionada === "Inician con...") {
            const lote = [];
            for (let i = 0; i <= 9; i++) {
              lote.push({
                monto: montoTemp,
                numero: convertNumero(parseInt(`${categoriasInicianCon}${i}`)),
                reventar,
                montoReventado: montoRevTemp,
              });
            }
            await procesarLote(lote);
          } else if (categoriaSeleccionada === "Desde / Hasta") {
            const lote = [];
            const desde = parseInt(categoriasDesde);
            const hasta = parseInt(categoriasHasta);
            for (let i = desde; i <= hasta; i++) {
              lote.push({
                monto: montoTemp,
                numero: convertNumero(parseInt(`${i}`)),
                reventar,
                montoReventado: montoRevTemp,
              });
            }
            await procesarLote(lote);
          } else if (categoriaSeleccionada === "Extraer de Texto") {
            const result = await fetchExtractNumbers(categoriasExtraerTexto);
            if (result) {
              const lote = result.map((item) => ({
                monto: parseInt(`${item.monto}`),
                numero: convertNumero(parseInt(`${item.numero}`)),
                reventar: false,
                montoReventado: 0,
              }));
              await procesarLote(lote);
            }
          } else if (categoriaSeleccionada === "Gallo Tapado") {
            // 1. Calcular venta total por numero del dia/sorteo actual
            const ventaPorNumero = {};
            for (let i = 0; i <= 99; i++) {
              ventaPorNumero[convertNumero(i)] = 0;
            }
            const ticketsValidos = tiemposAnteriores.filter(
              (t) => t.status !== 202,
            );
            ticketsValidos.forEach((ticket) => {
              (ticket.numbers || []).forEach(({ numero, monto: m }) => {
                const num = convertNumero(parseInt(numero, 10));
                if (ventaPorNumero[num] !== undefined) {
                  ventaPorNumero[num] += Number(m || 0);
                }
              });
            });

            // 2. Excluir numeros ya en el ticket actual
            const numerosEnTicketActual = new Set(
              currentItems.map((i) => i.numero),
            );

            // 3. Ordenar disponibles de menor a mayor venta total
            const numerosDisponibles = Object.entries(ventaPorNumero)
              .filter(([num]) => !numerosEnTicketActual.has(num))
              .sort((a, b) => a[1] - b[1]);

            // 4. Obtener la menor venta acumulada disponible y agrupar TODOS los números que tengan esa menor venta
            // (Si hay muchos números con venta 0 o empatados en el monto mínimo, entran TODOS al sorteo aleatorio)
            let candidatos = [];
            if (numerosDisponibles.length > 0) {
              const menorVenta = numerosDisponibles[0][1];
              // Filtramos todos los que compartan el mismo monto de venta mínima (o al menos los 10 primeros si no hay suficientes empatados)
              const empatadosMenorVenta = numerosDisponibles.filter(
                ([, venta]) => venta === menorVenta,
              );

              if (empatadosMenorVenta.length >= 10) {
                candidatos = empatadosMenorVenta.map(([num]) => num);
              } else {
                candidatos = numerosDisponibles
                  .slice(0, 10)
                  .map(([num]) => num);
              }
            }

            // Mezclar aleatoriamente el grupo completo de candidatos empatados (de 00 a 99 si la mayoría está en 0)
            candidatos = candidatos.sort(() => Math.random() - 0.5);

            if (candidatos.length === 0) {
              showSnackbar("No hay números disponibles para Gallo Tapado.", 3);
            } else {
              // 5. Elegir el primer candidato aleatorio del grupo de 10 que no esté restringido
              let numeroElegido = null;
              for (const candidato of candidatos) {
                const permitido = await esNumeroPermitido(
                  candidato,
                  montoTemp,
                  montoRevTemp,
                  reventar,
                  currentItems,
                  tiemposAnteriores,
                );
                if (permitido) {
                  numeroElegido = candidato;
                  break;
                }
              }

              if (numeroElegido === null) {
                showSnackbar(
                  "Todos los candidatos están restringidos. Intente más tarde.",
                  3,
                );
              } else {
                // 6. Insertar el numero elegido y registrar su key en galloTapadoKeysRef
                const { updatedItems, key } = addNumeroToListAdapter(
                  currentItems,
                  montoTemp,
                  numeroElegido,
                  reventar,
                  montoRevTemp,
                  false,
                );
                galloTapadoKeysRef.current.add(key);
                currentItems = updatedItems;
                itemsQueueRef.current = updatedItems;
                setItems([...updatedItems]);
              }
            }
          }

          // Actualizar estados finales
          itemsQueueRef.current = currentItems;
          setItems([...currentItems]);

          const nuevosMontoNumeros = currentItems.map((item) => ({
            monto: item.monto,
            numero: item.numero,
            reventado: item.reventado,
            montoReventado: item.montoReventado,
          }));
          actualizarMontoNumerosEnTiempo(nuevosMontoNumeros);
        } catch (error) {
          console.error("Error procesando categorías:", error);
        } finally {
          setLoading(false);
          setCategoriaSeleccionada(null);
          setCategoriasMonto("");
          setCategoriasMontoReventado("");
          setCategoriasTerminaEn("");
          setCategoriasInicianCon("");
          setCategoriasDesde("");
          setCategoriasHasta("");
          setCategoriasExtraerTexto("");
        }
      },
    );
  };

  const fetchExtractNumbers = async (message) => {
    try {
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
      if (response.status === 403) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        logout();
        return null;
      }
      if (data.success === false) {
        console.warn(
          "error al extraer los numeros y montos del mensaje.",
          data.message,
        );
        return null;
      }
      // Verifica si hay datos válidos
      if (response.ok && data && Object.keys(data).length > 0) {
        return data.data;
      } else {
        console.log("error al extraer los numeros y montos del mensaje.");
        return null;
      }
    } catch (error) {
      console.error(
        "error al extraer los numeros y montos del mensaje.",
        error,
      );
      return null;
    }
  };

  const loginUser = async ({ username, password, imei, apkVersion }) => {
    try {
      const response = await fetch("https://auth.tiempos.website/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ username, password, imei, apkVersion }),
      });

      const data = await response.json();
      if (data.success === false) {
        console.warn("Usuario no encontrado.", data.message);
        return null;
      }

      // Verifica si hay datos válidos
      if (response.ok && data && Object.keys(data).length > 0) {
        //console.log("Login exitoso:", data);
        return data;
      } else {
        console.log("Credenciales incorrectas o sin respuesta");
        return null;
      }
    } catch (error) {
      console.error("Error al hacer login:", error);
      return null;
    }
  };

  const getStoredUUID = async () => {
    return "uuid";
  };

  const handleLogin = async () => {
    //setLoading(true); // Mostrar loader

    const apkVersion =
      Constants.manifest?.version || Constants.expoConfig?.version;
    const imei = await getStoredUUID();

    console.log("apkVersion", apkVersion);

    const result = await loginUser({
      username: userData.username,
      password: userData.password,
      imei: imei, // Puedes obtenerlo con expo-device si es real
      apkVersion: apkVersion,
    });

    if (result) {
      // console.log("Respuesta del login data:", result); // 🔍 Imprime el resultado en la consola
      //  console.log("Respuesta del login user id:", result.id); // 🔍 Imprime el resultado en la consola
      await login(result, userData.username, userData.password); // guarda los datos globalmente

      // ✅ Obtener ticketProfile usando el ID del usuario
      const userId = result.id || result.userId; // depende del nombre exacto en la respuesta
      try {
        const profileResponse = await fetch(
          `${backend_url}/api/ticketProfile/${userId}`,
        );
        if (profileResponse.ok) {
          const profileData = await profileResponse.json();

          if (Object.keys(profileData).length === 0) {
            // ✅ Si no hay ticketProfile, crear uno por defecto
            const defaultProfile = {
              userId,
              ticketTitle: "",
              sellerName: result.name || "", // usa nombre del login
              phoneNumber: result.phone || "", // usa teléfono del login
              ticketFooter: "",
              printerSize: "58",
              lastPrinterMacAddress: "",
              printBarCode: true,
            };

            await saveTicketProfile(defaultProfile);
          } else {
            console.log("Ticket Profile encontrado:", profileData);
            await saveTicketProfile(profileData);
          }
        } else {
          // ⚠️ Error del servidor o no encontrado → crear por defecto también
          const defaultProfile = {
            userId,
            ticketTitle: "",
            sellerName: result.name || "",
            phoneNumber: result.phone || "",
            ticketFooter: "",
            printerSize: "58",
            lastPrinterMacAddress: "",
            printBarCode: true,
          };

          console.warn("No se encontró ticketProfile, se usará default");
          await saveTicketProfile(defaultProfile);
        }
      } catch (err) {
        console.error("Error al obtener ticketProfile:", err);
      }

      //setLoading(false); // Mostrar loader
      return result;
      //navigation.replace("Home", { userData: result });
    } else {
      setLoading(false);
      //Alert.alert("Error", "Usuario o contraseña incorrectos");
      showSnackbar("Usuario o contraseña incorrectos", 3);
      return null;
    }
  };

  // 🔹 MÉTODOS DEL DROPDOWN
  const openCategoriaSelector = () => {
    setCategoriaDialogVisible(true);
  };
  const closeCategoriaSelector = () => {
    setCategoriaDialogVisible(false);
    if (galloTourStepRef.current === 4) {
      updateGalloTourStep(0);
      markStepCompleted("gallo_tapado_tour");
    }
  };

  const seleccionarCategoria = (categoria) => {
    setCategoriaSeleccionada(categoria);
    closeCategoriaSelector();
    if (galloTourStepRef.current > 0) {
      updateGalloTourStep(0);
      markStepCompleted("gallo_tapado_tour");
    }
  };

  const handleFinishGalloTour = useCallback(
    (selectOption = false) => {
      clearTourTimers();
      updateGalloTourStep(0);
      markStepCompleted("gallo_tapado_tour");
      if (selectOption) {
        seleccionarCategoria("Gallo Tapado");
      }
    },
    [clearTourTimers, markStepCompleted, updateGalloTourStep],
  );

  useEffect(() => {}, [categoriaDialogVisible]);

  // El botón que actuará como anchor para el menú
  const MenuAnchor = (
    <TouchableOpacity
      ref={menuHeaderRef}
      collapsable={false}
      onPress={() => {
        if (galloTourStepRef.current === 1) {
          handleGalloStep1To2();
        } else {
          openMenuHeader();
        }
      }}
      style={{ marginRight: 10 }}
    >
      <MaterialIcons name="more-vert" size={24} color="#fff" />
    </TouchableOpacity>
  );
  //const [refreshHeader, setRefreshHeader] = useState(0);
  const [isSharing, setIsSharing] = useState(false);
  const isSharingRef = useRef(false);
  //const [modalVisiblePreCargar, setModalVisiblePreCargar] = useState(false);
  const [restringidosModalVisible, setRestringidosModalVisible] =
    useState(false);

  React.useLayoutEffect(() => {
    if (idTicketSeleccionado > 0) {
      navigation.setOptions({
        title: `CÓDIGO #${idTicketSeleccionado}`,
      });
    } else {
      navigation.setOptions({
        title: "VENTA",
      });
    }

    navigation.setOptions({
      headerStyle: { backgroundColor: theme.primary },
      headerTintColor: "#fff",
      headerRight: () => (
        <>
          {/* <Pressable style={{ marginRight: 20 }} onPress={openDialogTickets}>
            <Text style={{ color: "#fff", fontSize: 16, fontWeight: "bold" }}>
              {idTicketSeleccionado}
            </Text>
          </Pressable> */}

          <MaterialIcons
            name="list"
            size={24}
            color="#fff"
            style={{ marginRight: 20 }}
            onPress={openDialogTickets}
          />

          {((tiempoRef.current &&
            tiempoRef.current.drawCategoryId > 0 &&
            !!tiempoRef.current.drawDate &&
            Array.isArray(tiempoRef.current.numbers) &&
            tiempoRef.current.numbers.length > 0 &&
            !dialogPrintVisible) ||
            (tiempoSeleccionado &&
              tiempoSeleccionado.id > 0 &&
              tiempoSeleccionado.status === 201 &&
              !dialogPrintVisible)) && (
            <>
              <TouchableOpacity
                disabled={isSharingRef.current || pendingValidations > 0}
                onPress={handleShare}
                style={{
                  opacity:
                    isSharingRef.current || pendingValidations > 0 ? 0.4 : 1,
                }}
              >
                <MaterialIcons
                  name={tiempoSeleccionado?.id > 0 ? "share" : "save"}
                  size={24}
                  color="#fff"
                  style={{ marginRight: 15 }}
                />
              </TouchableOpacity>
            </>
          )}
          {/* Menú contextual (Dropdown en web, Bottom Sheet en móvil) */}
          <VentaMenuModal
            visible={menuVisibleHeader}
            onClose={closeMenuHeader}
            anchor={MenuAnchor}
            tiempoSeleccionado={tiempoSeleccionado}
            onNuevoTiempo={handleNuevoTiempo}
            onPreCargar={() => {
              setDialogPrecargarVisible(true);
              handleNuevoTiempo();
              if (tiempoSeleccionado !== null) {
                setCodigo(String(tiempoSeleccionado.id));
              }
            }}
            onCategorias={() => {
              if (galloTourStepRef.current === 2) {
                handleGalloStep2To3();
              } else {
                openDialogCategorias();
              }
            }}
            onBorrarTiempo={() => {
              if (tiempoSeleccionado?.id) {
                handleBorrarTiempo(tiempoSeleccionado.id);
              }
            }}
            menuCategoriasItemRef={menuCategoriasItemRef}
          />
        </>
      ),
    });
  }, [
    navigation,
    menuVisibleHeader,
    idTicketSeleccionado,
    //refreshHeader,
    ticketProfile,
    isSharing,
    tiempo,
    dialogPrintVisible,
    pendingValidations,
    theme,
    galloTourStep,
  ]);

  const handleNuevoTiempo = async (id) => {
    limpiarDespuesDeImprimir(true);
    setMostrarCampos(true);
    setcamposBloqueados(false);
    setIsHeaderCollapsed(false);
    setTiempoSeleccionado(null);
    setIdTicketRechazado(null);
    // Limpiar keys de Gallo Tapado al iniciar nuevo tiempo
    galloTapadoKeysRef.current = new Set();
  };

  // function convertirFecha(fechaPreCarga) {
  //   const dia = parseInt(fechaPreCarga.slice(0, 2), 10);
  //   const mes = parseInt(fechaPreCarga.slice(2, 4), 10) - 1; // mes en JS es 0-based
  //   const anioCorto = parseInt(fechaPreCarga.slice(4, 6), 10);
  //   const anioCompleto = anioCorto < 50 ? 2000 + anioCorto : 1900 + anioCorto;

  //   const fecha = new Date(Date(anioCompleto, mes, dia));
  //   //fecha.setUTCDate(fecha.getUTCDate() + 1); // Compensar el desfase
  //   return formatDate(fecha, "yyyy-MM-dd");
  // }

  const fetchRestringidosBySorteoID = async () => {
    // Paso 1: Obtener restricciones
    const response = await fetch(
      //`https://3jbe.tiempos.website/api/restrictedNumbers/byUser/${userData.id}/${mSorteo.id}`,
      `${backend_url}/api/restrictedNumbers/byUser/${userData.id}/${mSorteo.id}`,
    );
    const data = await response.json();

    const diaDelMes = new Date().getDate().toString().padStart(2, "0");
    const reglasProcesadas = data.map((item) => {
      if (item.restricted === "{DATE}") {
        return { ...item, restricted: diaDelMes };
      }
      return item;
    });

    mSorteo.restringidos = reglasProcesadas;
  };

  const handleMuestraDesgloseVenta = async (resultado) => {
    Keyboard.dismiss(); // Oculta el teclado
    const actualizaTiemposVendidos = async () => {
      const { tiemposVendidos, lastTicketNumber } =
        await fetchTiemposAnteriores(
          tiempoRef.current?.drawCategoryId,
          tiempoRef.current?.drawDate,
        );
    };
    actualizaTiemposVendidos();

    const tiemposVendidos = tiemposAnteriores.filter(
      (item) => item.status === 201,
    );

    const agrupados = {};

    tiemposVendidos.forEach((ticket) => {
      ticket.numbers.forEach(({ numero, monto, montoReventado, reventado }) => {
        if (!agrupados[numero]) {
          agrupados[numero] = {
            numero,
            monto: 0,
            montoReventado: 0,
            reventado: false,
          };
        }

        // Forzamos suma numérica para evitar concatenación de strings
        agrupados[numero].monto += Number(monto || 0);
        agrupados[numero].montoReventado += Number(montoReventado || 0);

        // Si al menos uno es reventado, se marca como true
        if (reventado) {
          agrupados[numero].reventado = true;
        }
      });
    });
    const items = Array.from({ length: 100 }, (_, i) => {
      const numero = i.toString().padStart(2, "0");
      return agrupados[numero]
        ? { ...agrupados[numero], key: generateKey() }
        : {
            numero,
            monto: 0,
            montoReventado: 0,
            reventado: false,
            key: generateKey(),
          };
    });

    // 🔴 Aseguramos sumas numéricas en los reductores
    const totalNormal = items.reduce(
      (acc, item) => acc + Number(item.monto || 0),
      0,
    );

    const totalReventados = items.reduce(
      (acc, item) => acc + Number(item.montoReventado || 0),
      0,
    );

    const totalTotal = items.reduce(
      (acc, item) =>
        acc + Number(item.monto || 0) + Number(item.montoReventado || 0),
      0,
    );

    setVentaTotalNormalFloat(totalNormal);
    setVentaTotalReventadosFloat(totalReventados);
    setVentaTotalTotalFloat(totalTotal); // ⬅️ Guardás en el estado

    setDialogDesgloseVentaVisible(true);
  };

  const [restringidosDisponibles, setRestrigosDisponibles] = useState([]);
  const handleMuestraRestringidosDisponibles = async () => {
    try {
      setLoading(true);
      const drawCategoryId = mSorteo.id;

      const url = `${backend_url}/api/v2/restrictedNumbers/status?drawCategoryId=${drawCategoryId}&token=${userData.token}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data && data.rules) {
        // Agrupar por número y quedarse con el de menor monto disponible
        const expandedRules = expandRestrictedRules(data.rules, "number");
        const groupedRules = expandedRules.reduce((acc, rule) => {
          const num = rule.number;
          if (!acc[num] || rule.available < acc[num].available) {
            acc[num] = rule;
          }
          return acc;
        }, {});

        const rules = Object.values(groupedRules).map((rule) => ({
          numero: rule.number,
          monto: rule.available,
          scope: rule.scope,
          rev_monto: 0,
        }));
        setRestrigosDisponibles(rules);
      } else {
        setRestrigosDisponibles([]);
      }

      setRestringidosModalVisible(true);
    } catch (error) {
      console.error("Error fetching restricted status:", error);
      showSnackbar("Error al obtener números restringidos", 3);
    } finally {
      setLoading(false);
    }
  };

  const handlePreCargaTiempo = async (codigo) => {
    const codigoPreCargaInt = parseInt(codigo, 10);
    const tiempoSeleccionado = await fetchTiempoByID(codigoPreCargaInt);
    console.log("tiempoSeleccionado precargar", tiempoSeleccionado);

    if (tiempoSeleccionado != null) {
      setDialogPrecargarVisible(false);
      setCodigo("");

      tiempoRef.current = {
        ...tiempoRef.current,
        numbers: [...tiempoSeleccionado.numbers],
        clientName: tiempoSeleccionado.clientName,
      };
      tiempoNumerosBackup = tiempoSeleccionado;

      setPendingValidations((prev) => prev + 1);

      validationPromiseRef.current = validationPromiseRef.current.then(
        async () => {
          try {
            const resultado = await inicializarYProcesar(tiempoRef.current);
            if (resultado) {
              // El proceso interno ya dispara setItems y actualizarMontoNumerosEnTiempo
            }
          } finally {
            setPendingValidations((prev) => prev - 1);
          }
        },
      );
    } else {
      showSnackbar("⚠️ Tiempo a precargar no encontrado.", 3);
    }
  };

  const fetchTiempoByID = async (code) => {
    try {
      if (code === 0) {
        return null;
      }
      const apkVersion =
        Constants.manifest?.version || Constants.expoConfig?.version;
      const response = await fetch(
        //`https://3jbe.tiempos.website/api/ticket/${code}`,
        `${backend_url}/api/ticket/${code}?token=${userData.token}`,

        {
          method: "GET",
          headers: {
            //"X-Access-Token": `${token}`,
            "Content-Type": "application/json",
            "jj-apk-version": apkVersion,
          },
        },
      );
      const data = await response.json();

      console.log("response", data);
      if (response.status !== 200) {
        console.warn(`⚠️ Error al obtener tiempos: Status ${response.status}`);
        //showSnackbar("⚠️ Error al obtener tiempos: Status: ");
        return null;
      }
      return data;
    } catch (error) {
      console.error("Error al cargar el tiempo:", error);
      //showSnackbar("⚠️ Tiempo no encontrado.", 2);
      return null; // ✅ fallback seguro
    }
  };

  const fetchDeleteTiempo = async (id) => {
    const apkVersion =
      Constants.manifest?.version || Constants.expoConfig?.version;
    const url = `${backend_url}/api/ticket/${id}?token=${userData.token}`;
    setLoading(true);
    try {
      const response = await fetch(url, {
        method: "DELETE",
        headers: {
          //"x-access-token": `${token}`,
          "Content-Type": "application/json",
          "jj-apk-version": apkVersion,
        },
        // body: JSON.stringify(tiempoParaImprimir),
      });
      const result = await response.json();
      if (!response.ok) {
        // showSnackbar("Error al eliminar el ticket.", 3);
        // throw new Error(`Error en el envío: ${response.status}`);
        if (response.status === 403) {
          showSnackbar("⚠️ El usuario no tiene permisos.", 3);
          logout();
        }
        showSnackbar(`El sorteo se encuentra cerrado`, 3);
        setLoading(false);
        return;
      }

      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      let tiempoSeleccionado;
      let intentos = 0;
      const maxIntentos = 20;
      let procesadoCorrectamente = false;

      do {
        tiempoSeleccionado = await fetchTiempoByID(id);
        const queueStatus = tiempoSeleccionado.queueStatus;
        const status = tiempoSeleccionado.status;
        //console.log(`Intento ${intentos + 1}: queueStatus =`, queueStatus);
        //console.log(`Intento ${intentos + 1}: Status =`, status);

        if (queueStatus === "FNS") {
          if (status === 202) {
            procesadoCorrectamente = true;
            break;
          }
          if (status === 400) {
            showSnackbar(`El sorteo se encuentra cerrado`, 3);
            break;
          }
        }

        if (queueStatus === "ERR") {
          showSnackbar(
            "El ticket no fue procesado correctamente. Intente nuevamente.",
            3,
          );
          setLoading(false);
          return;
        }

        intentos++;
        if (intentos < maxIntentos) await sleep(500);
      } while (intentos < maxIntentos);

      if (!procesadoCorrectamente) {
        showSnackbar(
          "El ticket no fue procesado correctamente. Intente nuevamente.",
          3,
        );
        setLoading(false);
        return;
      }

      if (procesadoCorrectamente) {
        showSnackbar("Ticket eliminado correctamente.", 1);
      }
      //setTiempo(null);
      setItems([]);
      //setUltimoTicket(0);
      //tiempoSeleccionadoRef.current = null; // limpiar ref
      setTiempoSeleccionado(null);
      setIdTicketSeleccionado(0);
      setcamposBloqueados(false);
      setTiempo([]);
      setClientName("");
      ejecutadoPorRestringidoDialogRef.current = false;

      tiempoNumerosBackup = tiempoRef.current;
      const isAllowed = await inicializarYProcesar(tiempoNumerosBackup);
      setMostrarCampos(true);
    } catch (error) {
      console.error("Error al enviar el ticket:", error);
      //Alert.alert("Error", "No se pudo eliminar el ticket.");
      showSnackbar("Error al eliminar el ticket.", 3);
      setLoading(false);
    }
  };

  const handleBorrarTiempo = async (id) => {
    showConfirm({
      title: "CONFIRMAR ELIMINACIÓN",
      message: "¿Estás seguro de que deseas eliminar este ticket?",
      confirmText: "ELIMINAR",
      cancelText: "CANCELAR",
      confirmColor: "#DC2626",
      icon: "delete",
      position: "top",
      onConfirm: () => fetchDeleteTiempo(id),
    });
  };

  const [tiemposAnteriores, setTiemposAnteriores] = useState([]);

  const [modalVisible, setModalVisible] = useState(false);

  const [sorteoNombre, setSorteoNombre] = useState(() =>
    mSorteo.id !== 0 ? mSorteo.name || "" : "",
  );
  const [sorteoId, setSorteoId] = useState(null);

  const [menuVisible, setMenuVisible] = useState(false);
  const [limpiar, setLimpiar] = useState(true);
  const [reventar, setReventar] = useState(false);
  const [sorteo, setSorteo] = useState("");
  const [fecha, setFecha] = useState(
    () => mFechaSeleccionada.getFecha() || new Date(),
  );

  useEffect(() => {
    if (fecha) {
      mFechaSeleccionada.setFecha(fecha);
    }
  }, [fecha]);

  const [monto, setMonto] = useState("");
  const [numero, setNumero] = useState("");
  const [montoDisponible, setMontoDisponible] = useState("");
  const [montoReventado, setMontoReventado] = useState("");
  const [useReventado, setUseReventado] = useState(false);
  const [abiertoPorReventado, setAbiertoPorReventado] = useState(false);

  const toggleMenu = () => setMenuVisible(!menuVisible);
  const [showPicker, setShowPicker] = useState(false);
  const [mostrarCampos, setMostrarCampos] = useState(true);
  const [camposBloqueados, setcamposBloqueados] = useState(false);
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);

  const numeroRef = useRef(null);
  const montoRef = useRef(null);
  const montoRevRef = useRef(null);
  const clientNameRef = useRef(null);

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  const onChange = (event, selectedDate) => {
    setShowPicker(false);
    if (selectedDate) setFecha(selectedDate);
  };

  //const [menuVisibleHeader, setMenuVisibleHeader] = useState(false);
  //const openMenu = () => setMenuVisibleHeader(true);
  //const closeMenu = () => setMenuVisibleHeader(false);

  const renderItem_old = ({ item }) => (
    <View>
      <View style={styles.itemRowGeneral}>
        <View style={styles.itemRow}>
          <Text style={styles.itemLeft}>₡{item.monto}</Text>
          <Text style={styles.itemRight}>{item.numero}</Text>
        </View>
        {item.reventado && (
          <View style={styles.itemRowRev}>
            <Text style={styles.itemLeft}>₡{item.montoReventado}</Text>
            <Text style={styles.itemRight}>REVENTADO</Text>
          </View>
        )}
      </View>
    </View>
  );

  const renderItem_old2 = ({ item }) => {
    const content = (
      <View style={styles.itemRowGeneral}>
        <View style={styles.itemRow}>
          <Text style={styles.itemLeft}>₡{item.monto}</Text>
          <Text style={styles.itemRight}>{item.numero}</Text>
        </View>
        {item.reventado && (
          <View style={styles.itemRowRev}>
            <Text style={styles.itemLeft}>₡{item.montoReventado}</Text>
            <Text style={styles.itemRight}>REVENTADO</Text>
          </View>
        )}
      </View>
    );

    if (Platform.OS === "web") {
      return (
        <View style={styles.itemWrapper}>
          {content}
          <TouchableOpacity
            onPress={() => solicitarEliminarItem(item)}
            style={styles.deleteIcon}
          >
            <Text>🗑️</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <TouchableHighlight
        onLongPress={() => solicitarEliminarItem(item)}
        underlayColor="#eee"
      >
        {content}
      </TouchableHighlight>
    );
  };

  const [itemAEliminar, setItemAEliminar] = useState(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [confirmVaciarVisible, setConfirmVaciarVisible] = useState(false);

  // const eliminarItem = () => {
  //   setItems((prevItems) =>
  //     prevItems.filter((i) => i.key !== itemAEliminar?.key),
  //   );
  //   setItemAEliminar(null);
  //   setConfirmVisible(false);
  // };
  const eliminarItem = (item) => {
    // Elimina el item de la lista

    if (!item) return; // 🔒 protección

    // Limpiar del Set de Gallo Tapado si aplica
    galloTapadoKeysRef.current.delete(item.key);

    const nuevosItems = items.filter((i) => i.key !== item.key);
    setItems(nuevosItems);

    // Construye el nuevo arreglo de montoNumeros para el tiempo
    const nuevosMontoNumeros = nuevosItems.map((i) => {
      const datos = {
        monto: i.monto,
        numero: i.numero,
      };
      if (i.reventado) {
        datos.reventado = true;
        datos.montoReventado = i.montoReventado;
      }
      return datos;
    });

    // Actualiza el objeto tiempo
    actualizarMontoNumerosEnTiempo(nuevosMontoNumeros);

    // Limpieza del estado de confirmación (web)
    setItemAEliminar(null);
    setConfirmVisible(false);
  };

  const solicitarEliminarItem = (item) => {
    setItemAEliminar(item);
    setConfirmVisible(true);

    // if (Platform.OS === "web") {
    //   setItemAEliminar(item);
    //   setConfirmVisible(true);
    // } else {
    //   Alert.alert("Eliminar", "¿Estás seguro que deseas eliminar este item?", [
    //     { text: "Cancelar", style: "cancel" },
    //     { text: "OK", onPress: () => eliminarItem(item) },
    //   ]);
    // }
  };

  const tiempoRef = useRef(tiempo);
  const tiempoAImprimirRef = useRef(tiempo);
  //const tiempoSeleccionadoRef = useRef(tiempo);
  const [tiempoSeleccionado, setTiempoSeleccionado] = useState(null);
  const limpiarRef = useRef(limpiar);

  const parseFechaLocalDesdeInput = (value) => {
    const [year, month, day] = value.split("-");
    return new Date(Number(year), Number(month) - 1, Number(day));
  };

  const formattedDate = formatDate(fecha, "EE dd/MM/yyyy");

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    console.log("event.type", event.type);
    if (event.type === "dismissed") return; // 🚫 ignorar cancel
    if (selectedDate) {
      setFecha(selectedDate);
      setTiempo((prev) => ({
        ...prev,
        drawDate: selectedDate,
      }));
    }
  };

  const handleReventarChange = (event) => {
    setReventar(!reventar);
    if (reventar === false) {
      setMontoReventado("");
      setIsMontoRevLocked(false);
    }
    //montoRef?.current?.focus();
  };

  const handleOpenScanner = async () => {
    const res = await requestPermission();
    if (res.granted) {
      setModalCameraVisible(true);
      setScanned(false); // ← importante para permitir nuevo escaneo
    } else {
      Alert.alert(
        "Permiso denegado",
        "Se necesita acceso a la cámara para escanear.",
      );
    }
  };

  const handleBarCodeScanned = (scanningResult) => {
    const { data } = scanningResult;
    setScanned(true);
    setModalCameraVisible(false);
    setScannedData(data);
    setCodigo(data);
  };

  const handleSubmitReventar = (event) => {
    if (numero.length === 0) {
      showSnackbar("Debe ingresar un número válido.", 3);
      numeroRef.current.focus();
      return;
    }

    const mMonto = monto;
    const mNumero = numero;
    const mReventar = reventar;
    const mMontoReventado = montoReventado;

    // 2. Limpiar inputs síncronamente (igual que submitNumero)
    setNumero("");
    if (!isMontoLocked) {
      setMonto("");
      montoRef.current?.focus();
    } else if (!isMontoRevLocked) {
      setMontoReventado("");
      montoRevRef.current?.focus();
    } else {
      numeroRef.current?.focus();
    }
    if (!isMontoRevLocked) {
      setMontoReventado("");
    }

    // 3. Inserción Optimista usando la COLA síncrona
    const { updatedItems: optimisticItems, key } = addNumeroToListAdapter(
      [...itemsQueueRef.current],
      mMonto,
      mNumero,
      mReventar,
      mMontoReventado,
      true, // isValidating: true
    );
    itemsQueueRef.current = optimisticItems; // Actualización inmediata
    setItems([...optimisticItems]); // Reflejo en UI

    setPendingValidations((prev) => prev + 1); // Correcto: incrementar pendientes

    validationPromiseRef.current = validationPromiseRef.current.then(
      async () => {
        try {
          const targetItemInQueue = itemsQueueRef.current.find(
            (i) => i.key === key,
          );
          const totalMontoProposed = targetItemInQueue
            ? targetItemInQueue.monto
            : mMonto;
          const totalMontoRevProposed = targetItemInQueue
            ? targetItemInQueue.montoReventado
            : 0;

          const currentSnapshot = itemsQueueRef.current.filter(
            (i) => i.key !== key,
          );

          const [finalItems, isValid] = await verificaRestringidosYAgregaNumero(
            totalMontoProposed,
            mNumero,
            mReventar,
            totalMontoRevProposed,
            currentSnapshot,
            tiemposAnteriores,
          );

          if (isValid) {
            const itemValidado = finalItems.find((i) => i.key === key);

            // Actualización Síncrona de la cola
            itemsQueueRef.current = itemsQueueRef.current.map((i) =>
              i.key === key
                ? { ...i, ...itemValidado, isValidating: false }
                : i,
            );

            setItems([...itemsQueueRef.current]);

            // Actualizar ticket oficial
            const validados = itemsQueueRef.current.filter(
              (i) => !i.isValidating,
            );
            actualizarMontoNumerosEnTiempo(
              validados.map((v) => ({
                monto: v.monto,
                numero: v.numero,
                reventado: v.reventado,
                montoReventado: v.montoReventado,
              })),
            );
          } else {
            // Actualización Síncrona de la cola
            itemsQueueRef.current = itemsQueueRef.current.filter(
              (i) => i.key !== key,
            );
            setItems([...itemsQueueRef.current]);

            // Actualizar ticket oficial (quitando el restringido)
            const validados = itemsQueueRef.current.filter(
              (i) => !i.isValidating,
            );
            actualizarMontoNumerosEnTiempo(
              validados.map((v) => ({
                monto: v.monto,
                numero: v.numero,
                reventado: v.reventado,
                montoReventado: v.montoReventado,
              })),
            );
          }
        } catch (error) {
          console.error("Error validación reventado:", error);
          setItems((prev) => {
            const nextItems = prev.filter((i) => i.key !== key);
            itemsQueueRef.current = nextItems;
            return nextItems;
          });
        } finally {
          setPendingValidations((prev) => prev - 1);
        }
      },
    );
  };

  const fetchSorteos = async (sorteoSeleccionado) => {
    try {
      const res = await fetch(
        `${backend_url}/api/drawCategory/user/${userData.id}`,
      );
      const data = await res.json();

      const sorteosOrdenados = data.sort((a, b) => {
        const horaA = new Date(`1970-01-01T${a.limitTime}Z`);
        const horaB = new Date(`1970-01-01T${b.limitTime}Z`);
        return horaA - horaB;
      });

      const sorteoActualizado = sorteosOrdenados.find(
        (s) => s.id === sorteoSeleccionado.id,
      );

      if (sorteoActualizado) {
        return sorteoActualizado;
      } else {
        console.warn("⚠️ Sorteo no encontrado tras actualización.");
        return sorteoSeleccionado; // fallback
      }
    } catch (error) {
      console.error("Error al obtener sorteos:", error);
      return sorteoSeleccionado; // fallback en error
    }
  };

  const isWebMobile = () => {
    if (typeof navigator === "undefined") return false;
    return /Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(
      navigator.userAgent,
    );
  };

  const handlePrintBt = async () => {
    try {
      //const sorteoSnapshot2 = { ...mSorteo };
      const sorteoSnapshot = JSON.parse(JSON.stringify(mSorteo));

      //console.log("sorteo snap 1", sorteoSnapshot2);
      console.log("sorteo snap 2", sorteoSnapshot);

      let tiempoAImprimir =
        tiempoSeleccionado !== null
          ? tiempoSeleccionado
          : tiempoAImprimirRef.current;
      if (Platform.OS === "android" || Platform.OS === "ios") {
        const mac = ticketProfile.lastPrinterMacAddress;
        try {
          await PrinterUtils.connectToDevice(mac);
        } catch (error) {
          //await PrinterUtils.disconnect();// LINEA DE CODIGO PARA SER HABILITADA EN CASO DE QUE SIGA FALLANDO EN LAS MAQUINAS SUNMI
          console.warn("No se pudo conectar al MAC guardado. Escaneando...");
          const dispositivos = [];
          await new Promise((resolve, reject) => {
            PrinterUtils.scanDevices((device) => {
              dispositivos.push(device);
              if (device.id === mac) {
                resolve();
              }
            });
            setTimeout(() => {
              reject(new Error("Tiempo de escaneo agotado"));
            }, 10000);
          });
          const found = dispositivos.find((d) => d.id === mac);
          if (!found) {
            showSnackbar(
              "Impresora no encontrada. Por favor empareje desde ajustes.",
              3,
            );
            return;
          }
          await PrinterUtils.connectToDevice(found.id);
        }
        await PrinterUtils.printTicket({
          tiempo: tiempoAImprimir,
          sorteoSeleccionado: sorteoSnapshot,
          vendedorData: userData,
          ticketProfile: ticketProfile,
          re_impresion: tiempoSeleccionado !== null ? true : false,
        });

        if (limpiarRef.current && !tiempoSeleccionado) {
          limpiarDespuesDeImprimir();
        }
        await PrinterUtils.disconnect();
        setDialogPrintVisible(false);
      } else if (Platform.OS === "web") {
        const iframeWindow = iframeRef?.current?.contentWindow;
        if (iframeWindow) {
          iframeWindow.focus();
          iframeWindow.print();
        }

        if (!isWebMobile()) {
          setTimeout(() => {
            setDialogPrintVisible(false);
          }, 100);
        }
        if (limpiarRef.current && !tiempoSeleccionado) {
          limpiarDespuesDeImprimir();
        }
      }
    } catch (e) {
      console.error("Error al imprimir:", e);
      showSnackbar(
        "Hubo un error al imprimir. Revisa la conexión con la impresora.",
        3,
      );
      await PrinterUtils.disconnect();
    } finally {
      setLoading(false);
      await PrinterUtils.disconnect();
    }
  };

  const handleShare = async () => {
    if (isSharingRef.current) return; // Bloquea inmediatamente
    isSharingRef.current = true;
    setIsSharing(true); // Estado visual

    setIframeHeight(100);
    setWebviewHeight(100);
    let result;

    // 💡 Esperar que React Native aplique el cambio visualmente
    // await new Promise((resolve) =>
    //   requestAnimationFrame(() => {
    //     InteractionManager.runAfterInteractions(resolve);
    //   }),
    // );

    try {
      if (!fecha || !sorteoId || !userData?.id) return;

      if (tiempoSeleccionado !== null) {
        result = tiempoSeleccionado;
      } else {
        if (tiempoRef.current.numbers.length === 0) {
          showSnackbar(
            "Ingrese al menos un numero con su apuesta respectiva.",
            3,
          );
          return;
        }

        // if (
        //   formatDate(fecha, "yyyy-MM-dd") !==
        //     formatDate(getInternetDate(), "yyyy-MM-dd") &&
        //   !tiempoSeleccionado
        // ) {
        //   showSnackbar("SORTEO CERRARO.", 3);
        //   return;
        // } else {
        //   const updatedSorteo = await fetchSorteos(mSorteo);
        //   Object.assign(mSorteo, sorteo);
        //   const internetTimeStr = format(
        //     await getUpdatedInternetDate(),
        //     "HH:mm:ss",
        //   );
        //   const serverLimit = updatedSorteo.limitTime;
        //   if (
        //     timeStrToMilliseconds(serverLimit) <=
        //     timeStrToMilliseconds(internetTimeStr)
        //   ) {
        //     showSnackbar("SORTEO CERRARO.", 3);
        //     return;
        //   }
        // }

        //const userDataUpdated = await handleLogin();
        //userData.token = userDataUpdated.token;

        // 🛡️ MODIFICACIÓN: Eliminamos la re-validación pesada de inicializarYProcesar
        // porque el Backend ya valida y nosotros validamos optimistamente al insertar.

        // Preparamos el ticket directamente con los números que están en la tabla
        const numbersFinales = itemsQueueRef.current.map((i) => ({
          monto: Number(i.monto),
          numero: i.numero,
          reventado: i.reventado,
          montoReventado: Number(i.montoReventado || 0),
        }));

        const tiempoParaImprimir = {
          ...tiempoRef.current,
          drawDate: formatDate(fecha, "yyyy-MM-dd"),
          userId: userData.id,
          drawCategoryId: mSorteo.id,
          numbers: numbersFinales,
        };

        setLoading(true);
        const apkVersion =
          Constants.manifest?.version || Constants.expoConfig?.version;
        const url = idTicketRechazado
          ? `${backend_url}/api/v2/tickets/${idTicketRechazado}/edit-restricted?token=${userData.token}`
          : `${backend_url}/api/ticket?token=${userData.token}`;

        const method = idTicketRechazado ? "PUT" : "POST";
        const requestBody = idTicketRechazado
          ? JSON.stringify({ numbers: tiempoParaImprimir.numbers })
          : JSON.stringify(tiempoParaImprimir);

        const response = await fetch(url, {
          method: method,
          headers: {
            "Content-Type": "application/json",
            "jj-apk-version": apkVersion,
          },
          body: requestBody,
        });

        const rawResult = await response.json();

        // El endpoint viejo devuelve el ticket directo, el nuevo v2 lo devuelve en rawResult.ticket
        result =
          idTicketRechazado && rawResult.ticket ? rawResult.ticket : rawResult;

        if (!response.ok) {
          if (response.status === 403) {
            showSnackbar("⚠️ El usuario no tiene permisos.", 3);
            logout();
            return {
              tiemposVendidos: [],
              lastTicketNumber: 0,
            };
          }

          showSnackbar(`El sorteo se encuentra cerrado`, 3);
          setLoading(false);
          return;
          //throw new Error(`Error en el envío: ${response.ok}`);
        }

        // const tiempoSeleccionado = await fetchTiempoByID(result.id);
        // console.log("RESPONSE tiempoSeleccionado: ", tiempoSeleccionado);
        // if (tiempoSeleccionado.queueStatus === "CRT") {
        //   showSnackbar("El ticket se esta procesando", 2);
        // }
        // Reintentar hasta 3 veces si queueStatus sigue en "CRT"
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        let tiempoSeleccionado;
        let intentos = 0;
        const maxIntentos = 20;
        let procesadoCorrectamente = false;

        do {
          tiempoSeleccionado = await fetchTiempoByID(result.id);
          const queueStatus = tiempoSeleccionado.queueStatus;
          const status = tiempoSeleccionado.status;
          //console.log(`Intento ${intentos + 1}: queueStatus =`, queueStatus);
          //console.log(`Intento ${intentos + 1}: Status =`, status);

          if (queueStatus === "FNS") {
            if (status === 201) {
              procesadoCorrectamente = true;
              break;
            }
            if (status === 400) {
              showSnackbar(`El sorteo se encuentra cerrado`, 3);
              break;
            }
          }

          if (queueStatus === "RJT") {
            showSnackbar(
              "Ticket rechazado por reglas de restricción. Por favor, edite los números e intente de nuevo.",
              3,
            );
            setIdTicketRechazado(tiempoSeleccionado.id);
            setLoading(false);
            return;
          }

          if (queueStatus === "ERR") {
            showSnackbar(
              "El ticket no fue procesado correctamente. Intente nuevamente.",
              3,
            );
            setLoading(false);
            return;
          }

          intentos++;
          if (intentos < maxIntentos) await sleep(500);
        } while (intentos < maxIntentos);

        if (!procesadoCorrectamente) {
          showSnackbar(
            "El ticket no fue procesado correctamente. Intente nuevamente.",
            3,
          );
          setLoading(false);
          return;
        }

        const { tiemposVendidos, lastTicketNumber } =
          await fetchTiemposAnteriores(
            tiempoParaImprimir.drawCategoryId,
            tiempoParaImprimir.drawDate,
          );
        setLoading(false);
        setIdTicketRechazado(null);
        showSnackbar("El ticket fue registrado correctamente.", 1);
        tiempoRef.current = tiempoParaImprimir;
        tiempoAImprimirRef.current = result;
      }

      const htmlGenerado = await generateHTML(
        result,
        mSorteo,
        userData,
        ticketProfile,
        tiempoSeleccionado !== null ? true : false,
      );
      setHtml(htmlGenerado);
      setLoaded(false);
      setDialogPrintVisible(true);
      Keyboard.dismiss(); // Oculta el teclado

      // if (Platform.OS === "web") {
      //   window.location.href = "whatsapp://";
      // }

      if (limpiarRef.current && !tiempoSeleccionado) {
        //limpiarDespuesDeImprimir();//TODO: revisar esta linea, hay que limmpiar el tiemmpo.ref
      }
      isSharingRef.current = false;
      setIsSharing(false); // Estado visual
    } catch (error) {
      console.error("Error al enviar el ticket:", error);
      // Alert.alert("Error", "No se pudo enviar el ticket.");
      showSnackbar("Error al registrar el ticket, intente nuevamente.", 3);
      setLoaded(false);
    } finally {
      isSharingRef.current = false;
      setIsSharing(false); // Estado visual
    }
  };

  const [imageToShare, setImageToShare] = useState(null);

  useEffect(() => {
    if (!imageToShare) return;

    const share = async () => {
      const path = FileSystem.documentDirectory + `ticket_${Date.now()}.png`;

      await FileSystem.writeAsStringAsync(
        path,
        imageToShare.replace("data:image/png;base64,", ""),
        { encoding: FileSystem.EncodingType.Base64 },
      );
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(path, {
          mimeType: "image/png",
          dialogTitle: "Compartir ticket",
        });
        //window.setTimeout(() => setGenerateImage(false), 500); // esperar medio segundo antes de ocultar
      }

      setGenerateImage(false);
      setImageToShare(null); // limpiar
    };

    // Pequeño retraso para asegurar el contexto correcto del intent
    setTimeout(share, 100);
  }, [imageToShare]);

  useEffect(() => {
    if (!html || !loaded) return;

    const compartir = async () => {
      if (Platform.OS === "web") {
        const html2canvas = getHtml2Canvas();
        if (!html2canvas) {
          showSnackbar("html2canvas no disponible en esta plataforma.", 3);
          return;
        }

        const container = window.document.createElement("div");

        container.innerHTML = html;
        container.style.width = "60mm";
        container.style.padding = "10px";
        container.style.margin = "10";
        container.style.boxSizing = "border-box";
        container.style.backgroundColor = "white";

        window.document.body.appendChild(container);
        await new Promise((r) => window.setTimeout(r, 100));

        const svg = container.querySelector("#barcode");
        if (svg) {
          JsBarcode(
            svg,
            tiempoSeleccionado !== null
              ? tiempoSeleccionado.id
              : tiempoAImprimirRef.current.id,
            {
              format: "CODE128",
              lineColor: "#000",
              width: 3,
              height: 30,
              displayValue: false,
              fontSize: 14,
              margin: 0,
            },
          );
        }

        // Esperar un poco más para asegurar render
        await new Promise((r) => window.setTimeout(r, 100));

        const canvas = await html2canvas(container, {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
        });

        // const imgDataUrl = canvas.toDataURL("image/png");
        // const link = window.document.createElement("a");
        // link.href = imgDataUrl;
        // link.download = `ticket_${Date.now()}.png`;
        // link.click();

        const blob = await new Promise((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png"),
        );

        if (blob) {
          const ClipboardItem = window.ClipboardItem || window.clipboardItem;
          const clipboardItem = new ClipboardItem({ "image/png": blob });
          try {
            await navigator.clipboard.write([clipboardItem]);
            showSnackbar(
              "✅ Imagen copiada. Ahora podés pegarla en WhatsApp Web (Ctrl+V).",
              1,
            );
            // if (Platform.OS === "web") {
            window.location.href = "whatsapp://";
            // }
            setDialogPrintVisible(false);
            limpiarDespuesDeImprimir();
          } catch (error) {
            console.error("❌ Error copiando al portapapeles:", error);
            showSnackbar(
              "Tu navegador no permite copiar imágenes al portapapeles.",
              3,
            );
          }
        }

        window.document.body.removeChild(container);
      } else {
        // try {
        //   const uri = await captureRef(ticketRef.current, {
        //     format: "png",
        //     quality: 1,
        //     result: "tmpfile", // o base64 si prefieres compartir directamente
        //   });

        //   const canShare = await Sharing.isAvailableAsync();

        //   if (canShare) {
        //     await Sharing.shareAsync(uri, {
        //       mimeType: "image/png",
        //       dialogTitle: "Compartir ticket",
        //     });
        //   } else {
        //     const url = `whatsapp://send?text=${encodeURIComponent("Revisa el ticket generado.")}`;
        //     Linking.openURL(url);
        //   }
        // } catch (e) {
        //   console.error("Error compartiendo el ticket:", e);
        // }
        setGenerateImage(true); // activa WebView oculto para capturar
      }
    };

    compartir();
  }, [loaded]);

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const handleMessage = (event) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        event.data.type === "htmlHeight"
      ) {
        const newHeight = parseInt(event.data.height, 10);
        setIframeHeight((prev) => (newHeight > prev ? newHeight : prev));
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const cargarTiempoSeleccionado = (tiempoCargado) => {
    setIdTicketSeleccionado(tiempoCargado.id);
    setClientName(tiempoCargado.clientName || "Sin Nombre");
    const numbersConKey = (tiempoCargado.numbers || []).map((item) => ({
      ...item,
      key: generateKey(), // Asignas un key único aquí
    }));
    setItems(numbersConKey || []);
    //setTiempo(tiempoCargado);
    //tiempoRef.current = tiempoCargado;

    setTiempoSeleccionado(tiempoCargado);
    setMostrarCampos(false);
    setLimpiar(true);
    setReventar(false);
    setIsMontoLocked(false);
    setcamposBloqueados(true);
  };

  const limpiarDespuesDeImprimir = (desdeNuevoTiempo = false) => {
    if ((limpiarRef.current && !tiempoSeleccionado) || desdeNuevoTiempo) {
      const tiempoLimpio = {
        ...tiempo,
        numbers: [],
        clientName: "",
      };
      setTiempo(tiempoLimpio);
      setItems([]);
      tiempoRef.current = tiempoLimpio;
      setIdTicketSeleccionado(0);
      //setDialogPrintVisible(false);

      setIsMontoLocked(false);
      setIsMontoRevLocked(false);
      setMontoReventado("");
      setMonto("");
      setNumero("");

      // Limpiar keys de Gallo Tapado al limpiar el ticket
      galloTapadoKeysRef.current = new Set();
    }

    //montoRef.current?.focus();
  };

  const [isMontoLocked, setIsMontoLocked] = useState(false);
  const [isMontoRevLocked, setIsMontoRevLocked] = useState(false);
  const [shouldFocusMonto, setShouldFocusMonto] = useState(false);
  const [shouldFocusMontoRev, setShouldFocusMontoRev] = useState(false);
  const [shouldFocusClientName, setShouldFocusClientName] = useState(false);

  // useEffect(() => {
  //   console.log("isMontoLocked", isMontoLocked);
  //   console.log("shouldFocusMonto", shouldFocusMonto);
  //   if (!isMontoLocked && shouldFocusMonto) {
  //     window.setTimeout(() => {
  //       montoRef.current?.focus();
  //       console.log("focusing monto");
  //     }, 100);
  //     setShouldFocusMonto(false); // Reset
  //   }
  // }, [isMontoLocked, shouldFocusMonto, reventar]);

  useEffect(() => {
    if (shouldFocusMonto) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          montoRef?.current?.focus();
          console.log("✔ focusing monto");
        }, 0);
      });
      setShouldFocusMonto(false);
    }
  }, [shouldFocusMonto, isMontoLocked, reventar]);

  useEffect(() => {
    if (shouldFocusMontoRev) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          montoRevRef?.current?.focus();
          console.log("✔ focusing monto rev");
        }, 0);
      });
      setShouldFocusMontoRev(false);
    }
  }, [shouldFocusMontoRev, isMontoRevLocked, reventar]);

  useEffect(() => {
    if (shouldFocusClientName && !isHeaderCollapsed) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          clientNameRef?.current?.focus();
        }, 50);
      });
      setShouldFocusClientName(false);
    }
  }, [shouldFocusClientName, isHeaderCollapsed]);

  function getMontoPorNumero(items, numero) {
    return items?.reduce((sum, item) => {
      const mismoNumero = item.numero === numero;
      const monto = parseFloat(item.monto);
      const montoValido = mismoNumero && !isNaN(monto) ? monto : 0;
      return sum + montoValido;
    }, 0);
  }

  function getMontoPorNumeroEnTiemposVendidos(tiemposAnteriores, numero) {
    return tiemposAnteriores
      .filter((ticket) => ticket.status !== true) // solo los no confirmados
      .reduce((total, ticket) => {
        const sumaMontosTicket = ticket.numbers.reduce((sum, num) => {
          const esNumeroBuscado = num.numero === numero;
          const monto = parseFloat(num.monto);
          return sum + (esNumeroBuscado && !isNaN(monto) ? monto : 0);
        }, 0);
        return total + sumaMontosTicket;
      }, 0);
  }

  function getMontoReventadoPorNumero(items, numero) {
    return items?.reduce((sum, item) => {
      const mismoNumero = item.numero === numero;
      const monto = parseFloat(item.montoReventado);
      const montoValido = mismoNumero && !isNaN(monto) ? monto : 0;
      return sum + montoValido;
    }, 0);
  }

  function getMontoPorNumeroReventadoEnTiemposVendidos(
    tiemposAnteriores,
    numero,
  ) {
    return tiemposAnteriores
      .filter((ticket) => ticket.status !== true) // solo los no confirmados
      .reduce((total, ticket) => {
        const sumaMontosTicket = ticket.numbers.reduce((sum, num) => {
          const esNumeroBuscado = num.numero === numero;
          const monto = parseFloat(num.montoReventado);
          return sum + (esNumeroBuscado && !isNaN(monto) ? monto : 0);
        }, 0);
        return total + sumaMontosTicket;
      }, 0);
  }

  // Calcular total
  const total = items?.reduce((sum, item) => {
    const monto = parseFloat(item.monto);
    const montoReventado = parseFloat(item.montoReventado);

    const montoValido = !isNaN(monto) ? monto : 0;
    const montoReventadoValido = !isNaN(montoReventado) ? montoReventado : 0;

    return sum + montoValido + montoReventadoValido;
  }, 0);

  // Calcular total sin reventados
  function totalSinReventados(tiemposActualNumbers = []) {
    return tiemposActualNumbers.reduce((sum, item) => {
      const monto = parseFloat(item.monto);
      const montoValido = !isNaN(monto) ? monto : 0;
      return sum + montoValido;
    }, 0);
  }

  // Calcular total solo reventados
  function totalNormalYReventados(tiemposActualNumbers = []) {
    return tiemposActualNumbers.reduce((sum, item) => {
      const monto = parseFloat(item.monto) + parseFloat(item.montoReventado);
      const montoValido = !isNaN(monto) ? monto : 0;
      return sum + montoValido;
    }, 0);
  }

  function sumaTotalSinReventadosVendidos(tiemposVendidos = []) {
    return tiemposVendidos
      .filter((ticket) => ticket.status !== true)
      .reduce((total, ticket) => {
        const sumaMontosTicket = ticket.numbers.reduce((sum, num) => {
          const monto = parseFloat(num.monto);
          return sum + (!isNaN(monto) ? monto : 0);
        }, 0);
        return total + sumaMontosTicket;
      }, 0);
  }

  function sumaTotalNormalYReventadosVendidos(tiemposVendidos = []) {
    return tiemposVendidos
      .filter((ticket) => ticket.status !== true) // filtrar los que no tengan status true
      .reduce((total, ticket) => {
        const sumaMontosTicket = ticket.numbers.reduce((sum, num) => {
          const monto = parseFloat(num.monto) + parseFloat(num.montoReventado);
          return sum + (!isNaN(monto) ? monto : 0);
        }, 0);
        return total + sumaMontosTicket;
      }, 0);
  }

  // const asignarItemsAMontoNumeros = () => {
  //   setTiempo((prev) => {
  //     const nuevoTiempo = {
  //       ...prev,
  //       montoNumeros: items.map((item) => ({
  //         monto: item.monto,
  //         numero: item.numero,
  //         ...(item.montoReventado ? { rev: item.montoReventado } : {}),
  //       })),
  //     };

  //     return nuevoTiempo;
  //   });
  // };

  const reventarRef = useRef(null);

  const txtNumeroDone = (
    currentItems,
    monto,
    numero,
    reventar,
    montoReventado,
  ) => {
    setNumero(""); // Limpiar número

    if (!isMontoLocked) {
      setMonto(""); // Solo limpiar si no está bloqueado
    }
    if (!isMontoRevLocked) {
      setMontoReventado(""); // Solo limpiar si no está bloqueado
    }

    // Determinar el enfoque correcto según las combinaciones
    if (!isMontoLocked && !isMontoRevLocked) {
      montoRef.current?.focus();
    } else if (!isMontoLocked && isMontoRevLocked) {
      montoRef.current?.focus();
    } else if (isMontoLocked && !isMontoRevLocked) {
      montoRevRef.current?.focus();
    } else {
      numeroRef.current?.focus(); // Ambos bloqueados
    }

    // if (!isMontoLocked) {
    //   setMonto(""); // Limpiar monto
    //   montoRef.current?.focus(); // Volver a poner el enfoque en el monto
    // } else {
    //   numeroRef.current?.focus();
    // }
    // if (!isMontoRevLocked) {
    //   setMontoReventado("");
    //   montoRef.current?.focus(); // Volver a poner el enfoque en el monto
    // } else {
    //   numeroRef.current?.focus();
    // }

    return addNumeroToListAdapter(
      currentItems,
      monto,
      numero,
      reventar,
      montoReventado,
    );
  };

  const txtNumeroDonev2 = (currentItems, monto, numero) => {
    //const restricciones = mSorteo.restringidos || [];

    //if (validarMontoContraRestricciones(numero, monto, restricciones)) {
    //return currentItems; // Se detiene si hay una restricción
    //}
    //addNumeroToListAdapter(monto, numero, reventar, monto_reventar);
    const updatedItems = addNumeroToListAdapter(
      currentItems,
      monto,
      numero,
      reventar,
      montoReventado,
    );

    setNumero(""); // Limpiar número
    if (!isMontoLocked) {
      setMonto(""); // Limpiar monto
      montoRef.current?.focus(); // Volver a poner el enfoque en el monto
    } else {
      numeroRef.current?.focus();
    }
    setMontoReventado("");
    return updatedItems;
  };

  const actualizarMontoNumerosEnTiempov1 = (montoNumeros) => {
    setTiempo((prev) => ({
      ...prev,
      numbers: montoNumeros,
    }));
    //setRefreshHeader((prev) => prev + 1);
  };
  const actualizarMontoNumerosEnTiempo = (montoNumeros) => {
    //const t0 = global?.performance.now();
    requestAnimationFrame(() => {
      setTiempo((prev) => {
        const res = { ...prev, numbers: montoNumeros };
        //const t1 = global?.performance.now();
        //console.log(`⏱️ setTiempo ejecutado en ${(t1 - t0).toFixed(2)} ms`);
        return res;
      });
    });
  };

  const addNumeroToListAdapter = (
    currentItems,
    monto,
    numero,
    reventar,
    montoReventado,
    isValidating = false,
  ) => {
    const existingItemIndex = currentItems.findIndex(
      (item) => String(item.numero) === String(numero),
    );
    let updatedItems = [...currentItems];
    let affectedKey = "";

    if (existingItemIndex !== -1) {
      const existingItem = updatedItems[existingItemIndex];
      affectedKey = existingItem.key;

      const updatedItem = {
        ...existingItem,
        monto: (parseInt(existingItem.monto) + parseInt(monto)).toString(),
        isValidating,
      };

      if (reventar) {
        updatedItem.montoReventado = (
          parseInt(existingItem.montoReventado || 0) +
          parseInt(montoReventado || 0)
        ).toString();
        updatedItem.reventado = true;
      }

      updatedItems[existingItemIndex] = updatedItem;

      // Mover al principio
      const itemToMove = updatedItems.splice(existingItemIndex, 1)[0];
      updatedItems.unshift(itemToMove);
    } else {
      affectedKey = generateKey();
      const newItem = {
        key: affectedKey,
        monto: parseInt(monto, 10).toString(),
        numero: numero.toString(),
        reventado: reventar,
        montoReventado: reventar
          ? parseInt(montoReventado, 10).toString()
          : "0",
        isValidating,
      };
      updatedItems = [newItem, ...updatedItems];
    }

    return { updatedItems, key: affectedKey };
  };

  function generateKey() {
    return `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  }

  const validarMontoContraRestricciones = (numero, monto, restricciones) => {
    const montoNumerico = parseFloat(monto);

    const restriccionViolada = restricciones.find((regla) => {
      // Si es una regla de tipo fecha
      if (regla.restricted === "{DATE}") {
        const hoy = new Date();
        const dia = hoy.toLocaleDateString("es-ES", {
          day: "2-digit",
          timeZone: "America/Costa_Rica", // Asegúrate de usar el timezone correcto si es necesario
        });
        const aplicaAlNumero = numero === dia;
        return (
          aplicaAlNumero && montoNumerico > parseFloat(regla.restrictedAmount)
        );
      }

      const valoresRestringidos = regla.restricted
        ?.split(",")
        .map((val) => val.trim());

      const aplicaAlNumero = valoresRestringidos?.includes(numero);
      return (
        aplicaAlNumero && montoNumerico > parseFloat(regla.restrictedAmount)
      );
    });

    if (restriccionViolada) {
      // Alert.alert(
      //   "Restricción activa",
      //   `El monto para el número ${numero} debe ser mínimo ₡${restriccionViolada.restrictedAmount}.`,
      // );
      return true; // Hubo una violación
    }
    return false; // Todo bien
  };

  const fetchTiemposAnteriores = async (drawCategoryId, drawDate) => {
    try {
      if (drawCategoryId === 0 || !drawDate) {
        return {
          tiemposVendidos: [],
          lastTicketNumber: 0,
        };
      }
      const apkVersion =
        Constants.manifest?.version || Constants.expoConfig?.version;
      const response = await fetch(
        `${backend_url}/api/ticket/${drawCategoryId}/${drawDate}/${userData.id}?token=${userData.token}`,
        {
          method: "GET",
          headers: {
            //"x-access-token": `${token}`,
            "Content-Type": "application/json",
            "jj-apk-version": apkVersion,
          },
        },
      );
      if (response.status === 403) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
        logout();
        return {
          tiemposVendidos: [],
          lastTicketNumber: 0,
        };
      }

      if (response.status !== 200) {
        console.warn(`⚠️ Error al obtener tiempos: Status ${response.status}`);
        showSnackbar("⚠️ Error al obtener tiempos vendidos", 3);
        //logout();
        return {
          tiemposVendidos: [],
          lastTicketNumber: 0,
        };
      }

      const data = await response.json();
      const sortedData = data.sort((a, b) => b.id - a.id);
      setTiemposAnteriores(sortedData);
      const ticketNumbers = sortedData
        .map((item) => item.id)
        .filter((n) => typeof n === "number" && n > 0);

      const lastTicketNumber =
        ticketNumbers.length > 0 ? Math.max(...ticketNumbers) : 0;

      return {
        tiemposVendidos: sortedData,
        lastTicketNumber,
      };
    } catch (error) {
      console.error("Error al cargar tiempos anteriores:", error);

      return [[], 0]; // ✅ fallback seguro
    }
  };

  function allowRestringidoFunction(
    numero,
    monto,
    items,
    tiemposVendidosExternos,
  ) {
    const montoInt = Number(monto || 0);
    let montoDisponible = 0;

    const sumMonto_restrictedNum = sumaTotalSinReventadosVendidos(
      tiemposVendidosExternos,
    );

    const montoAlreadyInserted = totalSinReventados(items);

    const motoVentaTotal = montoAlreadyInserted + sumMonto_restrictedNum;
    const totalPorNumero_AlreadyInserted = getMontoPorNumero(items, numero);
    const totalPorNumero_TiemposVendidos = Number(
      getMontoPorNumeroEnTiemposVendidos(tiemposVendidosExternos, numero) || 0,
    );

    let montoAllowed = 0;
    if (getMontoRestringido(numero, motoVentaTotal) !== null) {
      montoAllowed = Number(getMontoRestringido(numero, motoVentaTotal) || 0);
    } else {
      return [true, montoAllowed];
    }

    if (montoAllowed === null) {
      return [true, montoAllowed];
    } else {
      if (
        totalPorNumero_TiemposVendidos +
          montoInt +
          totalPorNumero_AlreadyInserted >
        montoAllowed
      ) {
        montoDisponible =
          montoAllowed -
          (totalPorNumero_TiemposVendidos + totalPorNumero_AlreadyInserted);
        return [false, montoDisponible];
      } else {
        montoDisponible =
          montoAllowed -
          (totalPorNumero_TiemposVendidos + totalPorNumero_AlreadyInserted);
        return [true, montoDisponible];
      }
    }
  }

  function allowRestringidoReventadoFunction(
    numero,
    monto,
    porcentajeReventado,
    items,
    tiemposVendidosExternos,
  ) {
    const montoInt = Number(monto || 0);
    let montoDisponible = 0;

    const sumMonto_restrictedNum = sumaTotalNormalYReventadosVendidos(
      tiemposVendidosExternos,
    );

    const montoAlreadyInserted = totalNormalYReventados(items);
    const motoVentaTotal = montoAlreadyInserted + sumMonto_restrictedNum;
    const totalPorNumero_AlreadyInserted = getMontoReventadoPorNumero(
      items,
      numero,
    );
    const totalPorNumero_TiemposVendidos = Number(
      getMontoPorNumeroReventadoEnTiemposVendidos(
        tiemposVendidosExternos,
        numero,
      ) || 0,
    );

    let montoAllowed = 0;
    if (getMontoRestringido(numero, motoVentaTotal) !== null) {
      montoAllowed = Number(
        getMontoRestringido(numero, motoVentaTotal) *
          (porcentajeReventado / 100) || 0,
      );
    } else {
      return [true, montoAllowed];
    }

    if (montoAllowed === null) {
      return [true, montoAllowed];
    } else {
      if (
        totalPorNumero_TiemposVendidos +
          montoInt +
          totalPorNumero_AlreadyInserted >
        montoAllowed
      ) {
        montoDisponible =
          montoAllowed -
          (totalPorNumero_TiemposVendidos + totalPorNumero_AlreadyInserted);
        return [false, montoDisponible];
      } else {
        montoDisponible =
          montoAllowed -
          (totalPorNumero_TiemposVendidos + totalPorNumero_AlreadyInserted);
        return [true, montoDisponible];
      }
    }
  }

  function getMontoRestringido(numero, totalVenta) {
    const montosPermitidos = [];

    const restricciones = mSorteo.restringidos || [];

    restricciones.forEach((regla) => {
      const valoresRestringidos = regla.restricted.split(",");

      if (valoresRestringidos.includes(numero.toString())) {
        if (regla.isRestrictedByPercent) {
          const porcentaje = regla.sellerRestrictedPercent / 100;
          let montoPermitido = totalVenta * porcentaje;

          if (montoPermitido < regla.restrictedAmount) {
            montosPermitidos.push(regla.restrictedAmount);
          } else {
            montosPermitidos.push(montoPermitido);
          }
        } else {
          montosPermitidos.push(regla.restrictedAmount);
        }
      }
    });

    if (montosPermitidos.length > 0) {
      return Math.min(...montosPermitidos);
    } else {
      return null;
    }
  }

  /**
   * Verifica silenciosamente si un numero esta permitido (sin mostrar dialogs ni snackbars).
   * Valida llamando a /api/v2/restrictedNumbers/validate tal como en verificaRestringidosYAgregaNumero.
   * Usado internamente por Gallo Tapado para elegir candidatos validos.
   */
  async function esNumeroPermitido(
    numero,
    monto,
    montoReventado,
    esReventado,
    currentItems,
    tiemposAnteriores,
  ) {
    let updatedItems = currentItems ? [...currentItems] : [...items];

    const proposedNumbersMap = new Map();
    updatedItems.forEach((item) => {
      proposedNumbersMap.set(String(item.numero), {
        numero: String(item.numero),
        monto: Number(item.monto),
        reventado: item.reventado || false,
        montoReventado: item.montoReventado || 0,
      });
    });

    const parsedNumero = String(numero);
    if (proposedNumbersMap.has(parsedNumero)) {
      const existing = proposedNumbersMap.get(parsedNumero);
      existing.monto += Number(monto);
      if (esReventado) {
        existing.reventado = true;
        existing.montoReventado += Number(montoReventado);
      }
    } else {
      proposedNumbersMap.set(parsedNumero, {
        numero: parsedNumero,
        monto: Number(monto),
        reventado: esReventado,
        montoReventado: Number(montoReventado),
      });
    }

    const proposedNumbers = Array.from(proposedNumbersMap.values());

    try {
      const url = `${backend_url}/api/v2/restrictedNumbers/validate?token=${userData.token}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userData?.id,
          drawCategoryId: mSorteo.id,
          numbers: proposedNumbers,
        }),
      });

      const result = await response.json();

      if (!result.valid && result.violations && result.violations.length > 0) {
        // Si hay alguna violacion relacionada con el numero candidato
        const hasViolation = result.violations.some(
          (v) => String(v.number) === String(numero),
        );
        if (hasViolation) {
          return false;
        }
      }

      if (esReventado && mSorteo.useReventado !== true) {
        return false;
      }

      // Validacion de cliente adicional como respaldo
      const [isAllowedNormal] = allowRestringidoFunction(
        numero,
        monto,
        currentItems,
        tiemposAnteriores,
      );
      if (!isAllowedNormal) return false;

      if (esReventado && montoReventado > 0) {
        const porcentajeReventado = settingPorcentakeRevRestringido
          ? settingPorcentakeRevRestringido.porcentaje_reventado_restringido
          : 100;
        const [isAllowedRev] = allowRestringidoReventadoFunction(
          numero,
          montoReventado,
          porcentajeReventado,
          currentItems,
          tiemposAnteriores,
        );
        if (!isAllowedRev) return false;
      }

      return true;
    } catch (e) {
      console.error(
        "Error al validar con api/v2/restrictedNumbers/validate en esNumeroPermitido:",
        e,
      );
      return false;
    }
  }

  const inicializarYProcesar = async (tiempoNumerosBackup) => {
    try {
      setLoading(true); // Mostrar loader

      let isAllowed = true;
      let resultIsAllowedFromMethod = true;

      // Paso 1: Obtener restricciones
      const response = await fetch(
        `${backend_url}/api/restrictedNumbers/byUser/${userData.id}/${mSorteo.id}`,
      );
      const data = await response.json();

      const diaDelMes = new Date().getDate().toString().padStart(2, "0");
      const reglasProcesadas = data.map((item) => {
        if (item.restricted === "{DATE}") {
          return { ...item, restricted: diaDelMes };
        }
        return item;
      });

      mSorteo.restringidos = reglasProcesadas;

      // Paso 2: Guardar copia de números anteriores
      const numbersOriginales = [...(tiempoNumerosBackup.numbers || [])];

      // Paso 3: Limpiar tiempo y items
      const tiempoBackup = { ...tiempoNumerosBackup };

      const tiempoBase = {
        ...tiempo,
        ticketNumber: 1,
        userId: userData.id,
        drawCategoryId: mSorteo.id,
        //drawDate: format(fecha, "yyyy-MM-dd", { locale: es }),
        drawDate: formatDate(fecha, "yyyy-MM-dd"),
        numbers: [],
      };
      //setTiempo(tiempoBase);
      setItems([]);

      // Paso 4: Fetch de tiempos anteriores
      const { tiemposVendidos, lastTicketNumber } =
        await fetchTiemposAnteriores(mSorteo.id, tiempoBase.drawDate);

      // const tiempoBaseActualizaTicketNummber = {
      //   ...tiempoBase,
      //   ticketNumber: lastTicketNumber + 1,
      // };
      // setTiempo(tiempoBaseActualizaTicketNummber);

      // Paso 5: Reinsertar números uno por uno
      let currentItems = [];

      for (const item of numbersOriginales) {
        const monto = parseInt(item.monto, 10);
        const numero = item.numero;
        const reventar = item.reventado;
        const montoReventado = parseInt(item.montoReventado, 10);

        [currentItems, resultIsAllowedFromMethod] =
          await verificaRestringidosYAgregaNumero(
            monto,
            numero,
            reventar,
            montoReventado,
            currentItems,
            tiemposVendidos,
          );
        // Si la validación falló y no lo agregó
        if (resultIsAllowedFromMethod === false) {
          isAllowed = false;
        } else {
          // Actualización en tiempo real para procesos largos (Pre-carga/Cambio sorteo)
          itemsQueueRef.current = currentItems;
          setItems([...currentItems]);
        }
      }

      // Paso 6: Actualizar estado final
      itemsQueueRef.current = currentItems;
      setItems([...currentItems]);
      const nuevosMontoNumeros = currentItems
        .map((item) => ({
          monto: item.monto,
          numero: item.numero,
          reventado: item.reventado,
          montoReventado: item.montoReventado,
        }))
        .sort((a, b) => b.monto - a.monto); // Orden descendente por monto

      actualizarMontoNumerosEnTiempo(nuevosMontoNumeros);

      const tiempoFinal = {
        ...tiempoBackup, // <-- esto asegura que se mantenga clientName y demás
        drawDate: tiempoBase.drawDate,
        userId: tiempoBase.userId,
        drawCategoryId: tiempoBase.drawCategoryId,
        ticketNumber: lastTicketNumber + 1,
        numbers: nuevosMontoNumeros,
      };
      //setUltimoTicket(lastTicketNumber + 1);
      //setUltimoTicket("Tiempos Vendidos");
      setTiempo(tiempoFinal);

      tiempoRef.current = tiempoFinal;
      tiempoAImprimirRef.current = tiempoFinal;
      setLoading(false); // Ocultar loader
      return isAllowed ? tiempoFinal : false;
      //return isAllowed; // ✅ validaciones pasaron
    } catch (error) {
      console.error("Error en inicialización de sorteo/fecha:", error);
      return false;
    } finally {
      setLoading(false); // Ocultar loader
    }
  };

  useEffect(() => {
    if (!fecha || !userData?.id) return;

    mFechaSeleccionada.setFecha(fecha);

    if (mSorteo.id !== 0 && !isAvailableOn(mSorteo, fecha)) {
      resetSorteoSingleton(mSorteo);
      setSorteoId(null);
      setSorteoNombre("");
      setUseReventado(false);
      setReventar(false);
      setMontoReventado("");
      setTiemposAnteriores([]);
      setIsHeaderCollapsed(false);
      setTiempo((prev) => ({
        ...prev,
        drawCategoryId: 0,
        drawDate: formatDate(fecha, "yyyy-MM-dd"),
      }));
      return;
    }

    if (!sorteoId) return;

    // 🛡️ PROTECCIÓN: Si hay validaciones en curso, no podemos inicializar y borrar todo
    if (pendingValidations > 0) {
      console.log("⚠️ Postergando inicialización: validaciones pendientes");
      return;
    }

    async function execute() {
      ejecutadoPorRestringidoDialogRef.current = false;

      // ✅ Actualiza el singleton
      mFechaSeleccionada.setFecha(fecha);

      tiempoNumerosBackup = tiempoRef.current;

      const isAllowed = await inicializarYProcesar(tiempoNumerosBackup);
    }

    execute();
  }, [sorteoId, fecha]);

  // useEffect(() => {
  //   if (!fecha || !sorteoId || !userData?.id) return;
  //   async function execute() {
  //     ejecutadoPorRestringidoDialogRef.current = false;
  //     tiempoNumerosBackup = tiempoRef.current;
  //     mFechaSeleccionada.setFecha(fecha);
  //     const isAllowed = await inicializarYProcesar(tiempoNumerosBackup);
  //   }
  //   execute();
  // }, [sorteoId, fecha]);

  useEffect(() => {
    tiempoRef.current = tiempo;
  }, [tiempo]);

  useEffect(() => {
    limpiarRef.current = limpiar;
  }, [limpiar]);

  async function verificaRestringidosYAgregaNumero(
    monto,
    numero,
    reventar,
    montoReventado,
    currentItems,
    tiemposVendidosExternos,
  ) {
    const setting = userData.settings.find(
      (s) => s.porcentaje_reventado_restringido !== undefined,
    );
    const porcentaje_reventado_restringido = setting
      ? parseFloat(setting.porcentaje_reventado_restringido)
      : 100; // valor por defecto si no se encuentra

    let updatedItems = currentItems ? [...currentItems] : [...items];

    // Preparar el arreglo concatenando los actuales + el nuevo para la API
    const proposedNumbersMap = new Map();
    updatedItems.forEach((item) => {
      proposedNumbersMap.set(String(item.numero), {
        numero: String(item.numero),
        monto: Number(item.monto),
        reventado: item.reventado || false,
        montoReventado: item.montoReventado || 0,
      });
    });

    const parsedNumero = String(numero);
    if (proposedNumbersMap.has(parsedNumero)) {
      const existing = proposedNumbersMap.get(parsedNumero);
      existing.monto += Number(monto);
      if (reventar) {
        existing.reventado = true;
        existing.montoReventado += Number(montoReventado);
      }
    } else {
      proposedNumbersMap.set(parsedNumero, {
        numero: parsedNumero,
        monto: Number(monto),
        reventado: reventar,
        montoReventado: Number(montoReventado),
      });
    }

    const proposedNumbers = Array.from(proposedNumbersMap.values());

    try {
      const url = `${backend_url}/api/v2/restrictedNumbers/validate?token=${userData.token}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userData?.id,
          drawCategoryId: mSorteo.id,
          numbers: proposedNumbers,
        }),
      });

      const result = await response.json();

      // La API v2 ahora es la ÚNICA fuente de la verdad para todas las restricciones (normales y reventados)
      if (!result.valid && result.violations && result.violations.length > 0) {
        // Encontrar la violación más restrictiva
        const violation = result.violations.reduce(
          (min, v) => (v.limit < min.limit ? v : min),
          result.violations[0],
        );

        // 🛡️ CRITICAL FIX: Solo bloquear si la violación es para el número que estamos validando ACTUALMENTE
        // Si la violación es para OTRO número que ya estaba en la lista optimista,
        // lo ignoramos aquí porque ese otro número tendrá su propio turno de validación en la cola.
        if (String(violation.number) !== String(numero)) {
          console.log(
            `⚠️ Ignorando violación colateral del número ${violation.number} mientras se valida ${numero}`,
          );
          return [updatedItems, true]; // El número actual (numero) es válido por sí mismo
        }

        let amountAlreadyInCartNormal = 0;
        let amountAlreadyInCartRev = 0;
        const existingItem = updatedItems.find(
          (i) => String(i.numero) === String(violation.number),
        );
        if (existingItem) {
          amountAlreadyInCartNormal = Number(existingItem.monto);
          amountAlreadyInCartRev = Number(existingItem.montoReventado) || 0;
        }

        const requestedAmount = violation.wouldBe - violation.current;
        const proposedNormal = amountAlreadyInCartNormal + Number(monto);
        const proposedRev = reventar
          ? amountAlreadyInCartRev + Number(montoReventado)
          : amountAlreadyInCartRev;

        let isReventadoViolation = false;

        if (violation.key && violation.key.toLowerCase().includes("rev")) {
          isReventadoViolation = true;
        } else if (
          requestedAmount === proposedRev &&
          requestedAmount !== proposedNormal
        ) {
          isReventadoViolation = true;
        } else if (
          requestedAmount === proposedNormal &&
          requestedAmount !== proposedRev
        ) {
          isReventadoViolation = false;
        } else {
          isReventadoViolation = reventar ? true : false;
        }

        const amountAlreadyInCart = isReventadoViolation
          ? amountAlreadyInCartRev
          : amountAlreadyInCartNormal;
        const disp = Math.max(
          0,
          violation.limit - violation.current - amountAlreadyInCart,
        );

        setAbiertoPorReventado(isReventadoViolation);
        await esperarConfirmacionDialog(violation.number, disp);
        return [currentItems ?? items, false];
      }

      if (reventar && mSorteo.useReventado !== true) {
        showSnackbar("El sorteo no admite reventados.", 3);
        return [currentItems ?? items, false];
      }

      const adapterResult = addNumeroToListAdapter(
        updatedItems,
        monto,
        numero,
        reventar,
        montoReventado,
      );
      updatedItems = adapterResult.updatedItems;

      return [updatedItems, true];
    } catch (e) {
      console.error("Error validando API v2:", e);
      showSnackbar("Error al validar con el servidor. Intente de nuevo.", 3);
      return [currentItems ?? items, false];
    }
  }

  const submitNumerov1 = async () => {
    if (!reventar) {
      if (numero.length === 2) {
        if (monto.trim() === "" || numero.trim() === "") {
          //Alert.alert("Error", "Debe ingresar monto y número válidos.");
          return;
        }
        tiempoNumerosBackup = tiempoRef.current;
        const nuevoNumero = {
          monto: monto,
          numero: numero,
          reventado: false,
          montoReventado: 0,
        };
        tiempoNumerosBackup.numbers.push(nuevoNumero);
        ejecutadoPorRestringidoDialogRef.current = false;

        const [currentItems] = await verificaRestringidosYAgregaNumero(
          monto,
          numero,
          false,
          0,
          items,
          tiemposAnteriores,
        );
        console.log("paso 2");
        setItems(currentItems);
        console.log("paso 3");
        const nuevosMontoNumeros = currentItems.map((item) => ({
          monto: item.monto,
          numero: item.numero,
          reventado: item.reventado,
          montoReventado: item.montoReventado,
        }));
        actualizarMontoNumerosEnTiempo(nuevosMontoNumeros);
        console.log("paso 4");
      } else if (numero.length > 2) {
        // Si el número tiene más de 2 dígitos, limpiamos el campo
        setNumero(""); // Limpiar número si tiene más de 2 dígitos
        //Alert.alert("Error", "El número debe tener exactamente 2 dígitos.");
      }
    } else {
      if (numero.length === 2 && useReventado) {
        reventarRef.current?.focus();
      }
    }
  };

  const submitNumero = () => {
    if (!reventar) {
      if (numero.length === 2) {
        if (monto.trim() === "" || numero.trim() === "") {
          console.log("❌ monto o número vacío");
          return;
        }

        const mMonto = monto;
        const mNumero = numero;

        // 1. Capturar estado previo para posible reversión
        const previousItemsActual = [...items];

        // 2. Limpiar inputs síncronamente
        setNumero("");
        if (!isMontoLocked) {
          setMonto("");
          montoRef.current?.focus();
        } else {
          numeroRef.current?.focus();
        }
        if (!isMontoRevLocked) {
          setMontoReventado("");
        }

        // 3. Inserción Optimista usando la COLA síncrona como base (Evita borrar ingresos rápidos)
        const { updatedItems: optimisticItems, key } = addNumeroToListAdapter(
          [...itemsQueueRef.current],
          mMonto,
          mNumero,
          false,
          0,
          true, // isValidating: true
        );
        itemsQueueRef.current = optimisticItems; // Actualización inmediata síncrona
        setItems([...optimisticItems]); // Reflejo en UI
        ejecutadoPorRestringidoDialogRef.current = false;

        setPendingValidations((prev) => prev + 1);

        // 4. Cola de validación
        validationPromiseRef.current = validationPromiseRef.current.then(
          async () => {
            try {
              // Obtener el estado actual del ítem en la cola (que ya tiene el monto acumulado)
              const targetItemInQueue = itemsQueueRef.current.find(
                (i) => i.key === key,
              );
              const totalMontoProposed = targetItemInQueue
                ? targetItemInQueue.monto
                : mMonto;
              const totalMontoRevProposed = targetItemInQueue
                ? targetItemInQueue.montoReventado
                : 0;

              // Snapshot del resto de los items (excluyendo el que estamos validando)
              const currentSnapshot = itemsQueueRef.current.filter(
                (i) => i.key !== key,
              );

              const [finalItems, isValid] =
                await verificaRestringidosYAgregaNumero(
                  totalMontoProposed,
                  mNumero,
                  false,
                  totalMontoRevProposed,
                  currentSnapshot,
                  tiemposAnteriores,
                );

              if (isValid) {
                // Éxito: Marcar como validado y actualizar montos finales
                const itemValidado = finalItems.find((i) => i.key === key);

                // Actualización Síncrona de la cola (Fuente de verdad inmediata)
                itemsQueueRef.current = itemsQueueRef.current.map((i) =>
                  i.key === key
                    ? { ...i, ...itemValidado, isValidating: false }
                    : i,
                );

                setItems([...itemsQueueRef.current]);

                // Actualizar ticket oficial usando la cola ya sincronizada
                const validados = itemsQueueRef.current.filter(
                  (i) => !i.isValidating,
                );
                actualizarMontoNumerosEnTiempo(
                  validados.map((v) => ({
                    monto: v.monto,
                    numero: v.numero,
                    reventado: v.reventado,
                    montoReventado: v.montoReventado,
                  })),
                );
              } else {
                // Restricción detectada: Eliminar de la lista
                // Actualización Síncrona de la cola
                itemsQueueRef.current = itemsQueueRef.current.filter(
                  (i) => i.key !== key,
                );
                setItems([...itemsQueueRef.current]);

                // Actualizar ticket oficial
                const validados = itemsQueueRef.current.filter(
                  (i) => !i.isValidating,
                );
                actualizarMontoNumerosEnTiempo(
                  validados.map((v) => ({
                    monto: v.monto,
                    numero: v.numero,
                    reventado: v.reventado,
                    montoReventado: v.montoReventado,
                  })),
                );
              }
            } catch (error) {
              console.error("Error en validación de número:", error);
              // En caso de error técnico, mejor revertir por seguridad
              setItems((prev) => {
                const nextItems = prev.filter((i) => i.key !== key);
                itemsQueueRef.current = nextItems;
                return nextItems;
              });
            } finally {
              setPendingValidations((prev) => prev - 1);
            }
          },
        );
      } else if (numero.length > 2) {
        setNumero("");
      }
    } else {
      if (numero.length === 2 && useReventado) {
        reventarRef.current?.focus();
      }
    }
  };

  const cargaSorteoSeleccionado = async () => {
    Object.assign(mSorteo, mSorteo); // ✅ Copia las propiedades sin reemplazar el objeto
    setSorteoNombre(mSorteo.name);
    setSorteoId(mSorteo.id);
    setUseReventado(mSorteo.useReventado);

    // setTiempo((prev) => ({
    //   ...prev,
    //   drawCategoryId: mSorteo.id,
    //   // drawDate: fecha,
    // }));

    handleNuevoTiempo();
  };

  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused) return;

    const fechaSelected = mFechaSeleccionada.getFecha();
    setFecha(fechaSelected);

    if (mSorteo.id !== 0 && !isAvailableOn(mSorteo, fechaSelected)) {
      resetSorteoSingleton(mSorteo);
    }

    setTiempo((prev) => ({
      ...prev,
      drawDate: formatDate(fechaSelected, "yyyy-MM-dd"),
      drawCategoryId: mSorteo.id, // ✅ siempre usa el valor actualizado de mSorteo
    }));

    if (mSorteo.id !== 0 && mSorteo.name && fechaSelected) {
      cargaSorteoSeleccionado();
    } else {
      setSorteoNombre("");
      setSorteoId(null);
      setUseReventado(false);
      setReventar(false);
      setMontoReventado("");
      setTiemposAnteriores([]);
      setIsHeaderCollapsed(false);
    }
  }, [isFocused]);

  // useFocusEffect(
  //   useCallback(() => {
  //     (async () => {
  //       const fechaSelected = mFechaSeleccionada.getFecha();
  //       console.log("FECHA EN CARGA SORTEO: ", fechaSelected);
  //       setFecha(fechaSelected);

  //       // ✅ Asignar el tiempo completo directamente aquí
  //       setTiempo((prev) => ({
  //         ...prev,
  //         drawDate: formatDate(fechaSelected, "yyyy-MM-dd"),
  //         drawCategoryId: mSorteo.id,
  //       }));

  //       if (mSorteo.id !== 0) {
  //         await cargaSorteoSeleccionado(); // que ya no vuelva a hacer setTiempo
  //       }
  //     })();
  //   }, []), // Dependé solo del sorteo, no de fecha ni sorteoId
  // );

  // useFocusEffect(
  //   useCallback(() => {
  //     (async () => {

  //       const fechaSelected = mFechaSeleccionada.getFecha();
  //       console.log("FECHA EN CARGA SORTEO: ", fechaSelected);
  //       setFecha(fechaSelected);
  //       setTiempo((prev) => ({
  //         ...prev,
  //         drawDate: fechaSelected,
  //       }));

  //       if (mSorteo.id !== 0) {
  //         await cargaSorteoSeleccionado();
  //       }
  //     })();
  //   }, [fecha, sorteoId]), // <--- agregá las dependencias acá
  // );

  useEffect(() => {
    if (numero.length === 2) {
      if (reventar) {
        const montoNum = parseInt(monto, 10);
        const montoReventadoNum = parseInt(montoReventado, 10);

        if (isNaN(montoReventadoNum) || !validateMonto(montoReventadoNum)) {
          showSnackbar("Debe ingresar un monto válido.", 3);
          setTimeout(() => {
            reventarRef.current?.focus();
          }, 100);
          return;
        }

        if (montoReventadoNum > montoNum) {
          showSnackbar(
            "El monto reventado no puede ser mayor al monto original.",
            3,
          );
          setTimeout(() => {
            reventarRef.current?.focus();
          }, 100);
          return;
        }

        handleSubmitReventar();
      } else {
        if (monto !== "") submitNumero();
      }
    }
  }, [numero, reventar]);

  const extractBodyFromHTML = (htmlString) => {
    const bodyContentMatch = htmlString.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    return bodyContentMatch ? bodyContentMatch[1] : htmlString;
  };

  const renderItem = ({ item, index }) => {
    const isGalloTapado = galloTapadoKeysRef.current.has(item.key);
    const numeroDisplay = isGalloTapado ? "🐓" : item.numero;
    const normalVal = parseInt(item.monto, 10) || 0;
    const revVal = item.reventado ? parseInt(item.montoReventado, 10) || 0 : 0;
    const subtotal = normalVal + revVal;

    const rowContent = (
      <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
        {/* Columna Nº con Badge Oscuro */}
        <View style={styles.colNumero}>
          <View
            style={[
              styles.numeroBadge,
              isGalloTapado && styles.numeroBadgeGallo,
            ]}
          >
            <Text style={styles.numeroBadgeText}>{numeroDisplay}</Text>
          </View>
        </View>

        {/* Columna Normal */}
        <View style={styles.colNormal}>
          <Text style={styles.cellNormalText}>
            ₡{normalVal.toLocaleString()}
          </Text>
        </View>

        {/* Columna Reventado */}
        {useReventado && (
          <View style={styles.colReventado}>
            {item.reventado && revVal > 0 ? (
              <View style={styles.pillReventado}>
                <Text style={styles.pillReventadoText}>
                  ₡{revVal.toLocaleString()}
                </Text>
              </View>
            ) : (
              <Text style={styles.cellEmptyText}>-</Text>
            )}
          </View>
        )}

        {/* Columna Subtotal */}
        <View style={styles.colSubtotal}>
          <Text style={styles.cellSubtotalText}>
            ₡{subtotal.toLocaleString()}
          </Text>
        </View>

        {/* Columna Acciones */}
        <View style={styles.colActions}>
          {item.isValidating ? (
            <ActivityIndicator
              size={18}
              color={theme?.primary || "#1B8755"}
              style={{ width: 18, height: 18 }}
            />
          ) : tiempoSeleccionado == null ? (
            <TouchableOpacity
              onPress={() => solicitarEliminarItem(item)}
              style={styles.deleteButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons name="delete-outline" size={20} color="#EF4444" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );

    return (
      <TouchableHighlight
        onLongPress={() =>
          !item.isValidating &&
          tiempoSeleccionado === null &&
          solicitarEliminarItem(item)
        }
        underlayColor="#F1F5F9"
        disabled={tiempoSeleccionado !== null || item.isValidating}
      >
        {rowContent}
      </TouchableHighlight>
    );
  };

  return (
    <Provider>
      <View style={{ flex: 1 }}>
        {loading && (
          <TouchableWithoutFeedback onPress={() => {}}>
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: "rgba(0,0,0,0.4)",
                justifyContent: "center",
                alignItems: "center",
                zIndex: 9999, // asegurarse de que esté encima de todo
              }}
            >
              <ActivityIndicator size="large" color="#fff" />
            </View>
          </TouchableWithoutFeedback>
        )}

        {/* Tu contenido de pantalla */}
        <>
          <View style={styles.container}>
            {/* Formulario y Lista */}

            <View
              style={[styles.formAndListContainer, isWeb && styles.webLayout]}
            >
              {/* Formulario */}

              <View
                style={[styles.formContainer, isWeb && styles.webFormContainer]}
              >
                {/* <ScrollView style={{ flex: 1 }}> */}
                {!isWeb && isHeaderCollapsed && mostrarCampos ? (
                  <Pressable
                    style={styles.formCardSummary}
                    onPress={() => {
                      montoRef.current?.blur();
                      numeroRef.current?.blur();
                      montoRevRef.current?.blur();
                      Keyboard.dismiss();
                      setIsHeaderCollapsed(false);
                    }}
                  >
                    <View style={styles.summaryContentRow}>
                      <Text
                        style={[
                          styles.summarySorteoText,
                          !sorteoNombre && { color: "#94A3B8" },
                        ]}
                        numberOfLines={1}
                      >
                        {sorteoNombre || "Sin sorteo"}
                      </Text>

                      <Text style={styles.summaryDot}>•</Text>

                      <Text style={styles.summaryDateText} numberOfLines={1}>
                        {formattedDate || "Sin fecha"}
                      </Text>

                      <Text style={styles.summaryDot}>•</Text>

                      <View style={styles.summaryClientWrap}>
                        <MaterialIcons
                          name="person-outline"
                          size={14}
                          color="#64748B"
                        />
                        <Text
                          style={[
                            styles.summaryClientText,
                            !tiempo.clientName?.trim() &&
                              styles.summaryClientPlaceholder,
                          ]}
                          numberOfLines={1}
                        >
                          {tiempo.clientName?.trim() || "Sin cliente"}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.summaryEditBadge}>
                      <MaterialIcons name="edit" size={15} color="#475569" />
                    </View>
                  </Pressable>
                ) : (
                  <View style={styles.formCard}>
                    {/* Fila Sorteo y Fecha */}
                    <View style={styles.formRow}>
                      <Pressable
                        style={styles.selectorDropdown}
                        onPress={() => {
                          setposisionSorteoModalAlaIzquierda(true);
                          setModalVisible(true);
                        }}
                        editable={!camposBloqueados}
                        disabled={camposBloqueados}
                      >
                        <View style={{ flex: 1, justifyContent: "center" }}>
                          <Text
                            style={[
                              styles.selectorValue,
                              !sorteoNombre && { color: "#94A3B8" },
                            ]}
                            numberOfLines={1}
                          >
                            {sorteoNombre || "Seleccionar Sorteo"}
                          </Text>
                        </View>
                        <MaterialIcons
                          name="arrow-drop-down"
                          size={24}
                          color="#64748B"
                        />
                      </Pressable>

                      {Platform.OS === "web" ? (
                        <View
                          style={{ flex: 1 }}
                          pointerEvents={camposBloqueados ? "none" : "auto"}
                        >
                          <DatePickerWeb
                            value={fecha}
                            isDropdown={true}
                            editable={!camposBloqueados}
                            disabled={camposBloqueados}
                            onChange={(date) => {
                              if (date) {
                                setFecha(date);
                                mFechaSeleccionada.setFecha(date);
                                setTiempo((prev) => ({
                                  ...prev,
                                  drawDate: formatDate(date, "yyyy-MM-dd"),
                                }));
                              }
                            }}
                          />
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => setShowPicker(true)}
                          style={styles.selectorDropdown}
                          editable={!camposBloqueados}
                          disabled={camposBloqueados}
                        >
                          <View style={{ flex: 1, justifyContent: "center" }}>
                            <Text
                              style={styles.selectorValue}
                              numberOfLines={1}
                            >
                              {formattedDate || "Selecciona fecha"}
                            </Text>
                          </View>
                          <MaterialIcons
                            name="calendar-today"
                            size={18}
                            color="#64748B"
                          />
                        </Pressable>
                      )}
                    </View>

                    {/* Nombre Cliente */}
                    <View
                      style={{ marginTop: 8 }}
                      pointerEvents={camposBloqueados ? "none" : "auto"}
                    >
                      <TextInput
                        ref={clientNameRef}
                        placeholder="Nombre Cliente (Opcional)"
                        placeholderTextColor="#94A3B8"
                        style={styles.clientInput}
                        value={tiempo.clientName}
                        onChangeText={(text) => setClientName(text)}
                        editable={!camposBloqueados}
                      />
                    </View>
                  </View>
                )}

                {Platform.OS !== "web" && (
                  <DatePickerNativeModal
                    visible={showPicker}
                    value={fecha}
                    onClose={() => setShowPicker(false)}
                    onChange={(newDate) => {
                      if (newDate) {
                        setFecha(newDate);
                        mFechaSeleccionada.setFecha(newDate);
                        setTiempo((prev) => ({
                          ...prev,
                          drawDate: formatDate(newDate, "yyyy-MM-dd"),
                        }));
                      }
                    }}
                  />
                )}

                {mostrarCampos && (
                  <View style={styles.entryCard}>
                    {/* Switches: Limpiar a la izquierda, Reventar a la derecha */}
                    <View style={styles.switchRowContainer}>
                      <Pressable
                        style={styles.switchRow}
                        onPress={() => setLimpiar(!limpiar)}
                      >
                        <Text style={styles.switchLabel}>Limpiar</Text>
                        <Switch
                          value={limpiar}
                          trackColor={{ false: "#CBD5E1", true: theme.primary }}
                          thumbColor={limpiar ? "#fff" : "#f4f3f4"}
                          onValueChange={setLimpiar}
                        />
                      </Pressable>

                      {useReventado && (
                        <Pressable
                          style={styles.switchRowRev}
                          onPress={() => handleReventarChange(!reventar)}
                        >
                          <Text style={styles.switchLabel}>Reventar</Text>
                          <Switch
                            value={reventar}
                            trackColor={{
                              false: "#CBD5E1",
                              true: theme.primary,
                            }}
                            thumbColor={reventar ? "#fff" : "#f4f3f4"}
                            onValueChange={handleReventarChange}
                          />
                        </Pressable>
                      )}
                    </View>

                    {/* Botón, Monto y Número en una fila */}
                    <View
                      style={[
                        styles.row,
                        !isWeb && !(useReventado && reventar) && { marginBottom: 0 },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => {
                          if (isMontoLocked) {
                            setIsMontoLocked(false);
                            setMonto("");
                            setShouldFocusMonto(true);
                          } else {
                            const montoNum = parseInt(monto, 10);
                            if (!isNaN(montoNum) && validateMonto(montoNum)) {
                              setIsMontoLocked(true); // Bloquear el campo

                              if (reventar) {
                                montoRevRef?.current?.focus();
                              } else {
                                numeroRef.current?.focus(); // Volver a poner el enfoque en el numero
                              }
                            } else {
                              showSnackbar("Debe ingresar un monto válido.", 3);
                              montoRef?.current?.focus();
                            }
                          }
                        }}
                      >
                        <MaterialIcons
                          name={isMontoLocked ? "lock" : "lock-open"}
                          size={20}
                          color="gray"
                        />
                      </TouchableOpacity>

                      <TextInput
                        key="monto"
                        ref={montoRef}
                        placeholder="Monto"
                        placeholderTextColor="#94A3B8"
                        style={[
                          styles.inputSmall,
                          { marginLeft: 8, minWidth: 70 },
                          isMontoLocked && styles.inputSmallLocked,
                        ]}
                        value={monto}
                        onFocus={() => {
                          if (!isWeb) {
                            setIsHeaderCollapsed(true);
                          }
                        }}
                        onChangeText={(text) => {
                          if (!isWeb && !isHeaderCollapsed) {
                            setIsHeaderCollapsed(true);
                          }
                          // Permitir solo un "-" al inicio y dígitos
                          const sanitized = text.replace(/[^0-9-]/g, "");
                          const cleaned = sanitized.startsWith("-")
                            ? "-" + sanitized.slice(1).replace(/-/g, "")
                            : sanitized.replace(/-/g, "");

                          if (cleaned !== monto) {
                            setMonto(cleaned);
                          }
                        }}
                        keyboardType="number-pad"
                        returnKeyType="done"
                        editable={!isMontoLocked}
                        autoFocus={false}
                        blurOnSubmit={false}
                        onKeyPress={({ nativeEvent }) => {
                          if (nativeEvent.key === "Tab") {
                            nativeEvent.preventDefault(); // evita el tabulador nativo
                          }
                        }}
                        onSubmitEditing={() => {
                          const montoNum = parseInt(monto, 10);
                          if (!isNaN(montoNum) && validateMonto(montoNum)) {
                            if (reventar) {
                              const montoRevNum = parseInt(montoReventado, 10);
                              if (
                                !isNaN(montoRevNum) &&
                                validateMonto(montoRevNum)
                              ) {
                                numeroRef.current?.focus();
                              } else {
                                montoRevRef.current?.focus();
                              }
                            } else {
                              numeroRef.current?.focus();
                            }
                          } else {
                            showSnackbar("Debe ingresar un monto válido.", 3);
                            montoRef.current?.focus();
                          }
                        }}
                      />

                      <TextInput
                        ref={numeroRef}
                        placeholder="Número"
                        placeholderTextColor="#94A3B8"
                        style={[
                          styles.inputSmall,
                          { marginLeft: 8, minWidth: 70 },
                        ]}
                        value={numero}
                        onChangeText={(text) => {
                          if (!isWeb && !isHeaderCollapsed) {
                            setIsHeaderCollapsed(true);
                          }
                          const cleaned = text
                            .replace(/[^0-9]/g, "")
                            .slice(0, 2);
                          setNumero(cleaned);
                        }}
                        keyboardType="number-pad"
                        returnKeyType="done"
                        blurOnSubmit={false}
                        maxLength={2}
                        onFocus={() => {
                          if (!isWeb) {
                            setIsHeaderCollapsed(true);
                          }
                          const montoNum = parseInt(monto, 10);
                          if (
                            !monto ||
                            monto.trim() === "" ||
                            isNaN(montoNum) ||
                            !validateMonto(montoNum)
                          ) {
                            montoRef.current?.focus();
                            showSnackbar("Debe ingresar un monto válido.", 3);
                            return;
                          }

                          if (reventar) {
                            const montoRevNum = parseInt(montoReventado, 10);
                            if (
                              !monto ||
                              monto.trim() === "" ||
                              isNaN(montoRevNum) ||
                              !validateMonto(montoRevNum)
                            ) {
                              montoRevRef.current?.focus();
                              showSnackbar(
                                "Debe ingresar un monto reventado válido.",
                                3,
                              );
                              return;
                            }
                          }
                        }}
                        onKeyPress={({ nativeEvent }) => {
                          if (nativeEvent.key === "Tab") {
                            nativeEvent.preventDefault(); // evita el tabulador nativo
                          }
                        }}
                        onSubmitEditing={() => {
                          if (numero.length === 2) {
                            if (reventar) {
                              const montoNum = parseInt(monto, 10);
                              const montoReventadoNum = parseInt(
                                montoReventado,
                                10,
                              );

                              if (
                                isNaN(montoReventadoNum) ||
                                !validateMonto(montoReventadoNum)
                              ) {
                                showSnackbar(
                                  "Debe ingresar un monto válido.",
                                  3,
                                );
                                setTimeout(() => {
                                  reventarRef.current?.focus();
                                }, 100);
                                return;
                              }

                              if (montoReventadoNum > montoNum) {
                                showSnackbar(
                                  "El monto reventado no puede ser mayor al monto original.",
                                  3,
                                );
                                setTimeout(() => {
                                  reventarRef.current?.focus();
                                }, 100);
                                return;
                              }

                              handleSubmitReventar();
                            } else {
                              if (monto !== "") submitNumero();
                            }
                          } else {
                            showSnackbar(
                              "Debe ingresar un número de 2 dígitos.",
                              3,
                            );
                          }
                        }}
                      />
                    </View>
                    {useReventado && reventar && (
                      <View
                        style={[
                          styles.row,
                          !isWeb && { marginBottom: 0, marginTop: 10 },
                        ]}
                      >
                        <TouchableOpacity
                          style={styles.iconButton}
                          onPress={() => {
                            if (isMontoRevLocked) {
                              setIsMontoRevLocked(false);
                              setMontoReventado("");
                              console.log("focusing monto rev onpress");
                              setShouldFocusMontoRev(true);
                            } else {
                              const montoNum = parseInt(monto, 10);
                              const montoReventadoNum = parseInt(
                                montoReventado,
                                10,
                              );

                              if (
                                !isNaN(montoReventadoNum) &&
                                validateMonto(montoReventadoNum)
                              ) {
                                if (montoReventadoNum > montoNum) {
                                  showSnackbar(
                                    "El monto reventado no puede ser mayor al monto original.",
                                    3,
                                  );
                                  setTimeout(() => {
                                    montoRevRef.current?.focus();
                                  }, 200);
                                  return;
                                }

                                setIsMontoRevLocked(true);
                                numeroRef.current?.focus(); // Volver a poner el enfoque en el numero
                              } else {
                                showSnackbar(
                                  "Debe ingresar un monto reventado válido.",
                                  3,
                                );
                                montoRevRef?.current?.focus();
                              }
                            }
                          }}
                        >
                          <MaterialIcons
                            name={isMontoRevLocked ? "lock" : "lock-open"}
                            size={20}
                            color="gray"
                          />
                        </TouchableOpacity>

                        <TextInput
                          ref={montoRevRef}
                          placeholder="Reventar"
                          placeholderTextColor="#94A3B8"
                          style={[
                            styles.inputSmall,
                            { marginLeft: 8 },
                            isMontoRevLocked && styles.inputSmallLocked,
                          ]}
                          value={montoReventado}
                          onChangeText={(text) => {
                            if (!isWeb && !isHeaderCollapsed) {
                              setIsHeaderCollapsed(true);
                            }
                            // Permitir solo un "-" al inicio y dígitos
                            const sanitized = text.replace(/[^0-9-]/g, "");
                            const cleaned = sanitized.startsWith("-")
                              ? "-" + sanitized.slice(1).replace(/-/g, "")
                              : sanitized.replace(/-/g, "");
                            setMontoReventado(cleaned);
                          }}
                          keyboardType="number-pad"
                          returnKeyType="done"
                          editable={!isMontoRevLocked}
                          blurOnSubmit={false}
                          onKeyPress={({ nativeEvent }) => {
                            if (nativeEvent.key === "Tab") {
                              nativeEvent.preventDefault(); // evita el tabulador nativo
                            }
                          }}
                          onSubmitEditing={() => {
                            const montoNum = parseInt(monto, 10);
                            const montoReventadoNum = parseInt(
                              montoReventado,
                              10,
                            );

                            if (
                              isNaN(montoReventadoNum) ||
                              !validateMonto(montoReventadoNum)
                            ) {
                              showSnackbar("Debe ingresar un monto válido.", 3);
                              setTimeout(() => {
                                reventarRef.current?.focus();
                              }, 100);
                              return;
                            }

                            if (montoReventadoNum > montoNum) {
                              showSnackbar(
                                "El monto reventado no puede ser mayor al monto original.",
                                3,
                              );
                              setTimeout(() => {
                                reventarRef.current?.focus();
                              }, 100);
                              return;
                            }
                            if (isNaN(numero) || numero.length !== 2) {
                              numeroRef.current?.focus();
                              return;
                            }

                            handleSubmitReventar();
                          }}
                          onFocus={() => {
                            if (!isWeb) {
                              setIsHeaderCollapsed(true);
                            }
                            const montoNum = parseInt(monto, 10);
                            if (
                              !monto ||
                              monto.trim() === "" ||
                              isNaN(montoNum) ||
                              !validateMonto(montoNum)
                            ) {
                              montoRef.current?.focus();
                              showSnackbar("Debe ingresar un monto válido.", 3);
                              return;
                            }
                          }}
                        />
                        <View
                          style={[
                            styles.inputSmallInvisible,
                            { marginLeft: 8 },
                          ]}
                        />
                      </View>
                    )}

                    {/* Chips de Categorías Rápidas (Solo en Web / Pantallas Grandes) */}
                    {isWeb && (
                      <View style={styles.quickChipsRow}>
                        <TouchableOpacity
                          style={styles.quickChip}
                          onPress={() => {
                            openDialogCategorias();
                          }}
                        >
                          <Text style={styles.quickChipIcon}></Text>
                          <Text style={styles.quickChipText}>
                            Categorías Precargadas
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
                {/* </ScrollView> */}
              </View>

              {/* Lista / Tabla de Jugadas con Header Fijo */}
              <View style={styles.listContainer}>
                {/* Meta Barra */}
                <View style={styles.tableMetaBar}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Text style={styles.tableMetaTitle}>
                      JUGADAS DEL TICKET
                    </Text>
                    <View style={styles.tableCountBadge}>
                      <Text style={styles.tableCountText}>
                        {items.length}{" "}
                        {items.length === 1 ? "jugada" : "jugadas"}
                      </Text>
                    </View>
                  </View>
                  {items.length > 0 && tiempoSeleccionado == null && (
                    <TouchableOpacity
                      onPress={() => setConfirmVaciarVisible(true)}
                    >
                      <Text style={styles.vaciarText}>Vaciar</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Tabla con Sticky / Fixed Header */}
                <View style={styles.tableCard}>
                  {/* Header Fijo */}
                  <View
                    style={[
                      styles.tableHeaderRow,
                      {
                        backgroundColor: theme?.secondary || "#F8FAFC",
                        borderBottomColor: theme?.isDarkSecondary
                          ? "rgba(255, 255, 255, 0.12)"
                          : "#E2E8F0",
                      },
                    ]}
                  >
                    <View style={styles.colNumero}>
                      <Text
                        style={[
                          styles.tableHeaderText,
                          {
                            color: theme?.isDarkSecondary
                              ? "#ffffff"
                              : "#334155",
                          },
                        ]}
                      >
                        Nº
                      </Text>
                    </View>
                    <View style={styles.colNormal}>
                      <Text
                        style={[
                          styles.tableHeaderText,
                          {
                            color: theme?.isDarkSecondary
                              ? "#ffffff"
                              : "#334155",
                          },
                        ]}
                      >
                        NORMAL
                      </Text>
                    </View>
                    {useReventado && (
                      <View style={styles.colReventado}>
                        <Text
                          style={[
                            styles.tableHeaderText,
                            {
                              color: theme?.isDarkSecondary
                                ? "#ffffff"
                                : "#334155",
                            },
                          ]}
                        >
                          REVENTADO
                        </Text>
                      </View>
                    )}
                    <View style={styles.colSubtotal}>
                      <Text
                        style={[
                          styles.tableHeaderText,
                          {
                            color: theme?.isDarkSecondary
                              ? "#ffffff"
                              : "#334155",
                          },
                        ]}
                      >
                        SUBTOTAL
                      </Text>
                    </View>
                    <View style={styles.colActions}>
                      <Text style={styles.tableHeaderText}></Text>
                    </View>
                  </View>

                  {/* Filas con Scroll */}
                  <FlatList
                    data={items}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.key}
                    style={{ flex: 1 }}
                    nestedScrollEnabled={true}
                    showsVerticalScrollIndicator={true}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={
                      items.length === 0
                        ? { flexGrow: 1 }
                        : { flexGrow: 1, paddingBottom: 8 }
                    }
                    ListEmptyComponent={
                      <View style={styles.emptyTableContainer}>
                        <MaterialIcons
                          name="receipt-long"
                          size={38}
                          color="#CBD5E1"
                        />
                        <Text style={styles.emptyTableTitle}>
                          Sin jugadas agregadas
                        </Text>
                        <Text style={styles.emptyTableSubtitle}>
                          Digita el monto y número para agregar a este ticket
                        </Text>
                      </View>
                    }
                  />
                </View>
              </View>
            </View>
            {/* Total */}
            <View style={styles.totalBar}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                }}
              >
                {/* IZQUIERDA → ICONOS */}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  {mostrarCampos && (
                    <>
                      <Pressable
                        onPress={handleMuestraRestringidosDisponibles}
                        onHoverIn={() =>
                          Platform.OS === "web" && setHovered(true)
                        }
                        onHoverOut={() =>
                          Platform.OS === "web" && setHovered(false)
                        }
                        style={styles.iconButtonRestringidos}
                      >
                        <MaterialIcons
                          name="warning"
                          size={24}
                          color={theme?.primary || "#4CAF50"}
                        />
                      </Pressable>

                      <Pressable
                        onPress={handleMuestraDesgloseVenta}
                        onHoverIn={() =>
                          Platform.OS === "web" && setTotalHovered(true)
                        }
                        onHoverOut={() =>
                          Platform.OS === "web" && setTotalHovered(false)
                        }
                        style={styles.iconButtonRestringidos}
                      >
                        <MaterialIcons
                          name="price-change"
                          size={24}
                          color={theme?.primary || "#4CAF50"}
                        />
                      </Pressable>

                      {/* TOOLTIP WARNING */}
                      {hovered && (
                        <View
                          style={[
                            styles.tooltip,
                            { backgroundColor: theme.primary },
                          ]}
                          pointerEvents="none"
                        >
                          <Text style={styles.tooltipText}>
                            Ver números restringidos
                          </Text>
                        </View>
                      )}

                      {/* TOOLTIP TOTAL */}
                      {totalHovered && (
                        <View
                          style={[
                            styles.tooltip,
                            { backgroundColor: theme.primary },
                          ]}
                          pointerEvents="none"
                        >
                          <Text style={styles.tooltipText}>
                            Ver desglose total
                          </Text>
                        </View>
                      )}

                      <RestringidosModal
                        visible={restringidosModalVisible}
                        onClose={() => setRestringidosModalVisible(false)}
                        onSelect={() => {}}
                        data={restringidosDisponibles}
                        useReventado={mSorteo.useReventado}
                      />
                    </>
                  )}
                </View>

                {/* DERECHA → TOTAL */}
                <View style={styles.totalTextGroup}>
                  <Text style={styles.totalLabel}>TOTAL:</Text>
                  <Text style={[styles.totalValue, { color: theme.primary }]}>
                    ₡
                    {total?.toLocaleString
                      ? total.toLocaleString()
                      : total?.toFixed(0)}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </>
      </View>
      <Portal>
        {/* Diálogo print */}
        <PrintTicketModal
          visible={dialogPrintVisible}
          onClose={() => {
            setDialogPrintVisible(false);
            setWebviewHeight(100);
            setIframeHeight(100);
            setShouldFocusMonto(true);
            limpiarDespuesDeImprimir();
          }}
          onShare={() => {
            setLoaded(true);
            setGenerateImage(true);
          }}
          onPrint={() => {
            handlePrintBt();
          }}
          title="TICKET DE VENTA"
        >
          {dialogPrintVisible && html && (
            <>
              <View
                style={{
                  maxHeight: height * 0.6, // Límite del 80% altura real
                  width: "100%",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <ScrollView
                  style={{
                    width: "100%",
                    backgroundColor: "white",
                    // borderWidth: 1,
                    // borderColor: "#ccc",
                  }}
                  contentContainerStyle={{
                    alignItems: "center",
                    paddingVertical: 8,
                  }}
                >
                  <View
                    ref={ticketRef}
                    collapsable={false}
                    style={{
                      width: 225,
                      borderWidth: 1,
                      borderColor: "#ccc",
                      overflow: "hidden", // 👈 evitar scroll innecesario
                    }}
                  >
                    {Platform.OS === "web" ? (
                      <iframe
                        ref={iframeRef}
                        srcDoc={`
                      <!DOCTYPE html>
                      <html>
                        <head>
                          <meta name="viewport", initial-scale=1.0">
                          <style>
                          html { margin: 0; padding: 0; overflow: hidden; box-sizing: border-box; width: 100%; height: auto; }
                            body { width:59mm; margin-left: 0px; padding: 0px; box-sizing: border-box; }
                            .wrapper {
                              // margin-left: 5px;
                              //justify-content: "center"
                              //width: 60mm;
                              }
                          </style>
                          <script>
                            function sendHeight() {
                              const height = document.documentElement.scrollHeight;
                              window.parent.postMessage({ type: "htmlHeight", height }, "*");
                            }
                    
                            window.addEventListener("load", () => {
                              sendHeight();
                              // Retry a couple of times in case fonts/layouts shift content
                              setTimeout(sendHeight, 100);
                              setTimeout(sendHeight, 300);                              

                            });
                    
                            // Optional: observe height changes dynamically
                             window.addEventListener("DOMContentLoaded", () => {
                              const body = document.body;
                              if (body) {
                                const observer = new ResizeObserver(sendHeight);
                                observer.observe(body);
                              }
                            });


                          </script>
                        </head>
                        <body>
                          <div class="wrapper">
                            ${html}
                          </div>
                         </body>
                      </html>
                    `}
                        style={{
                          width: "100%",
                          //width: 240,
                          height: iframeHeight,
                          border: "none",
                          display: "block",
                        }}
                        sandbox="allow-scripts allow-same-origin allow-modals"
                      />
                    ) : (
                      <>
                        <WebView
                          originWhitelist={["*"]}
                          source={{ html }}
                          scalesPageToFit={false}
                          onMessage={(event) => {
                            const height = parseInt(event.nativeEvent.data, 10);
                            setWebviewHeight(height);
                          }}
                          injectedJavaScript={`
                     const meta = document.createElement('meta');
                     meta.setAttribute('name', 'viewport');
                     meta.setAttribute('content', 'width=245, initial-scale=1, maximum-scale=1, user-scalable=no');
                     document.head.appendChild(meta);
                     document.body.style.margin = '0';
                     document.body.style.overflow = 'auto';
                     document.documentElement.style.overflow = 'auto';
 
                     setTimeout(() => {
                       const height = document.body.scrollHeight;
                       window.ReactNativeWebView.postMessage(height.toString());
                     }, 200);
                     true;
                   `}
                          style={{
                            width: "100%",
                            height: webviewHeight || 100,
                            backgroundColor: "white",
                            //marginLeft: 8,
                          }}
                        />

                        {/* WebView oculto para generar imagen */}
                        {generateImage && (
                          <WebView
                            originWhitelist={["*"]}
                            renderToHardwareTextureAndroid={true}
                            source={{
                              html: `
                            <!DOCTYPE html>
                            <html>
                              <head>
                                <meta name="viewport" content="width=60mm, initial-scale=1.0">
                                <style>
                                  body { margin: 0; padding: 0px; opacity: 0; background: transparent; box-sizing: border-box; }
                                 .wrapper {
                                    //margin-left: 30px;
                                    //width: 56mm;
                                    }
                                  </style>
                                <script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>
                              </head>
                              <body>
                                <div class="wrapper">
                                <div id="ticket">${html}</div>
                                 </div>
                                <script>
                                  window.onload = () => {
                                    console.log("ONLOAD fired");

                                    setTimeout(() => {
                                        const el = document.getElementById("ticket");
                                        if (!el) {
                                          console.log("No ticket element found");
                                          return;
                                        }

                                      html2canvas(el, {
                                        scale: 2,
                                        backgroundColor: "#ffffff"
                                      }).then(canvas => {
                                        console.log("Canvas generated");
                                        const base64 = canvas.toDataURL("image/png");
                                        window.ReactNativeWebView.postMessage(base64);
                                      });
                                    }, 500);
                                  };
                                </script>
                              </body>
                            </html>
                          `,
                            }}
                            javaScriptEnabled
                            onMessage={async (event) => {
                              //setImageToShare(event.nativeEvent.data);

                              const base64Image = event.nativeEvent.data;
                              const path =
                                FileSystem.documentDirectory +
                                `ticket_${Date.now()}.png`;

                              await FileSystem.writeAsStringAsync(
                                path,
                                base64Image.replace(
                                  "data:image/png;base64,",
                                  "",
                                ),
                                { encoding: FileSystem.EncodingType.Base64 },
                              );

                              const canShare = await Sharing.isAvailableAsync();
                              if (canShare) {
                                await Sharing.shareAsync(path, {
                                  mimeType: "image/png",
                                  dialogTitle: "Compartir ticket",
                                });
                                //setRefreshHeader(true);
                              }

                              setGenerateImage(false);
                              setDialogPrintVisible(false);
                              limpiarDespuesDeImprimir();
                            }}
                            style={{
                              width: "100%",
                              height: "100%",
                              opacity: 1,
                              top: -9999,
                              left: -9999,
                              backgroundColor: "transparent",
                              position: "absolute",
                              pointerEvents: "none",
                            }}
                          />
                        )}
                      </>
                    )}
                  </View>
                </ScrollView>
              </View>
            </>
          )}
        </PrintTicketModal>

        {/* Diálogo Tiempos Vendidos */}
        <TiemposVendidosModal
          visible={dialogTicketsVisible}
          onClose={closeDialogTickets}
          tiemposAnteriores={tiemposAnteriores}
          tiempoSeleccionado={tiempoSeleccionado}
          onSelect={(item) => cargarTiempoSeleccionado(item)}
        />

        {/* Modal de Categorías Predeterminadas (Móvil Top Sheet / Web Diálogo) */}
        <CategoriasPredeterminadasModal
          visible={dialogVisible}
          onClose={closeDialogCategorias}
          categoriaDialogVisible={categoriaDialogVisible}
          onOpenCategoriaSelector={() => {
            if (galloTourStepRef.current === 3) {
              handleGalloStep3To4();
            } else {
              openCategoriaSelector();
            }
          }}
          onCloseCategoriaSelector={closeCategoriaSelector}
          categoriaSeleccionada={categoriaSeleccionada}
          onSelectCategoria={seleccionarCategoria}
          categoriasMonto={categoriasMonto}
          setCategoriasMonto={setCategoriasMonto}
          categoriasMontoReventado={categoriasMontoReventado}
          setCategoriasMontoReventado={setCategoriasMontoReventado}
          reventar={reventar}
          handleReventarChange={handleReventarChange}
          useReventado={mSorteo.useReventado}
          sorteoId={mSorteo.id}
          categoriasTerminaEn={categoriasTerminaEn}
          setCategoriasTerminaEn={setCategoriasTerminaEn}
          categoriasInicianCon={categoriasInicianCon}
          setCategoriasInicianCon={setCategoriasInicianCon}
          categoriasDesde={categoriasDesde}
          setCategoriasDesde={setCategoriasDesde}
          categoriasHasta={categoriasHasta}
          setCategoriasHasta={setCategoriasHasta}
          categoriasExtraerTexto={categoriasExtraerTexto}
          setCategoriasExtraerTexto={setCategoriasExtraerTexto}
          onConfirm={OKDialogCategorias}
          categoriaDropdownRef={categoriaDropdownRef}
          galloTapadoOptionRef={galloTapadoOptionRef}
        />
        {/* Diálogo / Modal para precargar tiempo */}
        <PreCargarModal
          visible={dialogPrecargarVisible}
          onClose={closeDialogPreCarga}
          codigo={codigo}
          setCodigo={setCodigo}
          sorteoNombre={sorteoNombre}
          onOpenSorteoSelector={() => {
            setposisionSorteoModalAlaIzquierda(false);
            setModalVisible(true);
          }}
          onConfirm={(cod) => {
            if (cod && cod.trim() !== "") {
              handlePreCargaTiempo(cod);
            } else {
              showSnackbar("Debe llenar el campo código.", 3);
            }
          }}
          onOpenScanner={handleOpenScanner}
        />

        {Platform.OS !== "web" && (
          <Modal
            visible={modalCameraVisible}
            animationType="slide"
            onRequestClose={() => setModalCameraVisible(false)}
          >
            <View style={{ flex: 1 }}>
              {permission === null ? (
                <Text>Solicitando permiso para acceder a la cámara...</Text>
              ) : !permission.granted ? (
                <Text>No se tiene acceso a la cámara.</Text>
              ) : (
                <>
                  {/* 🎯 Marco de enfoque */}
                  <View
                    style={{
                      position: "absolute",
                      top: "30%",
                      left: "15%",
                      width: "70%",
                      height: "30%",
                      borderWidth: 2,
                      borderColor: "#00FF00",
                      borderRadius: 8,
                      zIndex: 10,
                    }}
                  />
                  <CameraView
                    ref={cameraRef}
                    style={{ flex: 1 }}
                    onBarcodeScanned={
                      scanned ? undefined : handleBarCodeScanned
                    }
                    barCodeScannerSettings={{
                      barCodeTypes: [
                        "code128",
                        "ean13",
                        "ean8",
                        "qr",
                        "upc_a",
                        "upc_e",
                      ],
                    }}
                  />
                  <TouchableOpacity
                    onPress={() => setModalCameraVisible(false)}
                    style={{
                      position: "absolute",
                      top: 40,
                      right: 20,
                      backgroundColor: "rgba(0,0,0,0.6)",
                      padding: 10,
                      borderRadius: 8,
                      zIndex: 10,
                    }}
                  >
                    <Text style={{ color: "red", fontSize: 16 }}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </Modal>
        )}

        {/* Diálogo Restringido */}
        <RestringidoAvisoModal
          visible={
            dialogRestringidoVisible &&
            !ejecutadoPorRestringidoDialogRef.current
          }
          onClose={() => {
            closeDialogRestringido();
            resolverDialogRef.current?.();
          }}
          numero={dialogNumeroRestringido}
          montoDisponible={dialogMontoRestringidoDisponible}
          abiertoPorReventado={abiertoPorReventado}
        />

        {/* Dialog de confirmación solo en web */}
        {/* Dialog de confirmación solo en web */}
        {/* {Platform.OS === "web" && confirmVisible && ( */}
        {/* Modal de confirmación eliminación de número (Bottom Sheet) */}
        <ConfirmModal
          visible={confirmVisible}
          onClose={() => setConfirmVisible(false)}
          title="CONFIRMAR ELIMINACIÓN"
          message={`¿Eliminar el número ${itemAEliminar?.numero}?`}
          confirmText="ELIMINAR"
          onConfirm={() => eliminarItem(itemAEliminar)}
          position="bottom"
          icon="delete"
        />

        {/* Modal de confirmación Vaciar venta (Top Sheet) */}
        <ConfirmModal
          visible={confirmVaciarVisible}
          onClose={() => setConfirmVaciarVisible(false)}
          title="CONFIRMAR ELIMINACIÓN"
          message="¿Eliminar todos los números?"
          confirmText="VACIAR"
          onConfirm={() => {
            setItems([]);
            itemsQueueRef.current = [];
            galloTapadoKeysRef.current.clear();
            setConfirmVaciarVisible(false);
          }}
          position="top"
          icon="delete-outline"
        />

        {/* Modal de Desglose de Venta (Bottom Sheet / Web Dialog) */}
        <DesgloseVentaModal
          visible={dialogDesgloseVentaVisible}
          onClose={closeDialogDesgloseVenta}
          useReventado={useReventado}
          ventaTotalNormalFloat={ventaTotalNormalFloat}
          ventaTotalReventadosFloat={ventaTotalReventadosFloat}
          ventaTotalTotalFloat={ventaTotalTotalFloat}
        />

        <SorteoSelectorModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          onSelect={(sorteo) => {
            Object.assign(mSorteo, sorteo); // ✅ Copia las propiedades sin reemplazar el objeto

            setSorteoId(mSorteo.id);
            setSorteoNombre(mSorteo.name);
            setUseReventado(mSorteo.useReventado);
            setReventar(false);
            setMontoReventado("");
            setTiempo((prev) => ({
              ...prev,
              drawCategoryId: sorteo.id,
            }));
            if (isWeb) {
              setTimeout(() => {
                montoRef?.current?.focus();
              }, 500);
            }

            if (isStepPending("gallo_tapado_tour")) {
              setTimeout(() => {
                updateGalloTourStep(1);
              }, 450);
            }
          }}
          leftPosition={posisionSorteoModalAlaIzquierda}
          selectedDate={fecha}
        />
      </Portal>

      {/* Showcase Multi-Step: Paso 1 - Menú de opciones (Tres puntos) */}
      <ShowcaseSpotlight
        visible={galloTourStep === 1}
        targetRef={menuHeaderRef}
        usePortal={true}
        step={1}
        totalSteps={4}
        theme={theme}
        badgeText="GALLO TAPADO"
        title="Menú de Opciones"
        description="Toca el menú de opciones en la esquina superior para acceder a 'Categorías Predeterminadas'."
        primaryButtonText="Siguiente"
        onPrimaryAction={handleGalloStep1To2}
        onTargetPress={handleGalloStep1To2}
        onDismiss={handleDismissGalloTour}
      />

      {/* Showcase Multi-Step: Paso 2 - Categorías Predeterminadas en el Menú */}
      <ShowcaseSpotlight
        visible={galloTourStep === 2 && menuVisibleHeader}
        targetRef={menuCategoriasItemRef}
        usePortal={true}
        step={2}
        totalSteps={4}
        theme={theme}
        badgeText="GALLO TAPADO"
        title="Categorías Predeterminadas"
        description="Selecciona 'Categorías Predeterminadas' para abrir la ventana de configuración de jugadas especiales."
        primaryButtonText="Siguiente"
        onPrimaryAction={handleGalloStep2To3}
        onTargetPress={handleGalloStep2To3}
        onDismiss={() => {
          closeMenuHeader();
          handleDismissGalloTour();
        }}
      />

      {/* Showcase Multi-Step: Paso 3 - Dropdown Selecciona categoría */}
      <ShowcaseSpotlight
        visible={galloTourStep === 3 && dialogVisible}
        targetRef={categoriaDropdownRef}
        usePortal={true}
        step={3}
        totalSteps={4}
        theme={theme}
        badgeText="GALLO TAPADO"
        title="Selecciona Categoría"
        description="Toca el selector 'Selecciona categoría' para desplegar la lista de opciones disponibles."
        primaryButtonText="Siguiente"
        onPrimaryAction={handleGalloStep3To4}
        onTargetPress={handleGalloStep3To4}
        onDismiss={handleDismissGalloTour}
      />

      {/* Showcase Multi-Step: Paso 4 - Novedad: Gallo Tapado */}
      <ShowcaseSpotlight
        visible={galloTourStep === 4 && categoriaDialogVisible}
        targetRef={galloTapadoOptionRef}
        usePortal={true}
        step={4}
        totalSteps={4}
        theme={theme}
        badgeText="NOVEDAD: GALLO TAPADO"
        title="¡Nueva opción: Gallo Tapado!"
        description="Esta nueva opción selecciona automáticamente un número sorpresa."
        primaryButtonText="¡Entendido!"
        secondaryButtonText="Seleccionar"
        onPrimaryAction={() => handleFinishGalloTour(false)}
        onSecondaryAction={() => handleFinishGalloTour(true)}
        onTargetPress={() => handleFinishGalloTour(true)}
        onDismiss={handleDismissGalloTour}
      />
    </Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    paddingRight: 14,
    paddingLeft: 14,
    paddingBottom: 12,
    justifyContent: "flex-start",
  },
  labelLeft: {
    padding: 8,
    marginBottom: 10,
    fontWeight: "bold",
    minWidth: 140,
    marginTop: 0,
    textAlign: "left",
    width: 140,
  },
  labelRight: {
    padding: 8,
    marginBottom: 10,
    fontWeight: "bold",
    minWidth: 140,
    marginTop: 0,
    textAlign: "right",
    width: 140,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    paddingBottom: 10,
    marginBottom: 10,
  },
  headerIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  icon: {
    paddingHorizontal: 4,
  },
  title: { fontSize: 20, fontWeight: "bold" },
  dropdown: {
    position: "absolute",
    right: 16,
    top: 50,
    backgroundColor: "#fff",
    elevation: 5,
    borderRadius: 4,
  },
  menuItem: {
    padding: 12,
    fontSize: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  formAndListContainer: {
    flexDirection: "column",
    marginTop: 10,
    flex: 1,
    minHeight: 0,
  },
  webLayout: {
    flexDirection: "row",
    gap: 16,
    marginTop: 12,
  },
  formContainer: {
    marginBottom: 8,
  },
  webFormContainer: {
    width: 380,
    minWidth: 360,
    marginBottom: 0,
  },
  formCard: {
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
  formCardSummary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  summaryContentRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
    overflow: "hidden",
  },
  summarySorteoText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
    flexShrink: 0,
    maxWidth: "38%",
  },
  summaryDot: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
    marginHorizontal: 6,
  },
  summaryDateText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    flexShrink: 0,
  },
  summaryClientWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    minWidth: 0,
  },
  summaryClientText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
    flexShrink: 1,
  },
  summaryClientPlaceholder: {
    color: "#94A3B8",
    fontWeight: "500",
  },
  summaryEditBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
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
  selectorDropdown: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
  },
  selectorLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  selectorValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  datePickerWrapper: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    minHeight: 40,
    height: 40,
    justifyContent: "center",
  },
  clientInput: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 13,
    color: "#0F172A",
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  formRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  itemRowGeneral: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },

  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,

    borderColor: "#eee",
    minWidth: 0,
  },
  itemRowRev: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderColor: "#eee",
  },
  itemLeft: {
    fontWeight: "bold",
    fontSize: 16,
    marginLeft: 70,
    flexShrink: 1,
    minWidth: 90,
    maxWidth: 90,
  },
  itemRight: {
    fontWeight: "bold",
    fontSize: 16,
    marginRight: 70,
    flexShrink: 1,
    minWidth: 40,
    maxWidth: 800,
    textAlign: "center",
  },
  input: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40,
    fontSize: 13,
    color: "#0F172A",
    marginBottom: 10,
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  dialogSelectorField: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderColor: "#ccc",
    padding: 8,
    minHeight: 40,
  },
  inputSmall: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    height: 40,
    minHeight: 40, // importante para móviles
    fontSize: 13,
    color: "#0F172A",
    ...(Platform.OS === "web" && { outlineStyle: "none" }),
  },
  inputSmallLocked: {
    backgroundColor: "#F1F5F9",
    color: "#64748B",
  },
  inputSmallSorteo: {
    flex: 1,
    borderBottomWidth: 1,
    borderColor: "#ccc",
    padding: 8,
    minHeight: 40, // importante para móviles
    minWidth: 80,
  },
  inputSmallInvisible: {
    flex: 1,
    padding: 8,
  },
  iconButtonInvisible: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 0,
  },
  switchRowContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 12,
  },
  switchRow: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
    paddingRight: 8,
  },
  switchRowRev: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
    paddingLeft: 8,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    flex: 1,
  },
  inputsRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  montoCol: {
    flex: 1.2,
  },
  numeroCol: {
    flex: 1,
  },
  inputFieldLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  montoInputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingLeft: 4,
    paddingRight: 8,
    height: 44,
  },
  lockButton: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  lockButtonActive: {
    backgroundColor: "#E2E8F0",
  },
  montoTextInput: {
    flex: 1,
    textAlign: "right",
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  numeroInputBox: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    height: 44,
    justifyContent: "center",
  },
  numeroTextInput: {
    textAlign: "center",
    fontSize: 17,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: 2,
    paddingVertical: 6,
  },
  reventadoRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  reventadoRowLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#1B8755",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  reventadoInputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#86EFAC",
    borderRadius: 8,
    paddingLeft: 4,
    paddingRight: 8,
    height: 42,
  },
  reventadoTextInput: {
    flex: 1,
    textAlign: "right",
    fontSize: 14,
    fontWeight: "700",
    color: "#166534",
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  quickChipsRow: {
    width: "100%",
    marginTop: 12,
  },
  quickChip: {
    width: "100%",
    height: 40,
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
    fontSize: 16,
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },
  listContainer: {
    flex: 1,
    minHeight: 0,
  },
  tableMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  tableMetaTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
  },
  tableCountBadge: {
    backgroundColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tableCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },
  vaciarText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#EF4444",
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  tableCard: {
    flex: 1,
    minHeight: 0,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingVertical: 6,
    paddingHorizontal: 6,
    minHeight: 46,
    backgroundColor: "#ffffff",
  },
  tableRowAlt: {
    backgroundColor: "#FAFAFA",
  },
  colNumero: {
    width: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  colNormal: {
    flex: 1,
    alignItems: "flex-end",
    paddingRight: 6,
  },
  colReventado: {
    flex: 1.1,
    alignItems: "flex-end",
    paddingRight: 6,
  },
  colSubtotal: {
    flex: 1.1,
    alignItems: "flex-end",
    paddingRight: 4,
  },
  colActions: {
    width: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  numeroBadge: {
    width: 32,
    height: 30,
    borderRadius: 7,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
    elevation: 1,
  },
  numeroBadgeGallo: {
    backgroundColor: "#D97706",
  },
  numeroBadgeText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
    textAlign: "center",
  },
  cellNormalText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  pillReventado: {
    backgroundColor: "#E6F4EA",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  pillReventadoText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1B8755",
  },
  cellEmptyText: {
    fontSize: 13,
    color: "#94A3B8",
    fontWeight: "500",
  },
  cellSubtotalText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  deleteButton: {
    padding: 4,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
    borderRadius: 4,
  },
  emptyTableContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTableTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 8,
  },
  emptyTableSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
    textAlign: "center",
  },
  textWrapper: {
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 0,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  iconButtonRestringidos: {
    width: 27,
    height: 27,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 0,
    borderRadius: 8,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  montoContainer: {
    flexDirection: "column",
    justifyContent: "space-between",
    height: 80,
    flex: 1,
  },
  item: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  itemTitle: { fontWeight: "bold" },
  itemSubtitle: { color: "#666" },
  totalBar: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 2,
  },
  totalTextGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: "#334155",
  },
  totalText: {
    fontWeight: "bold",
    fontSize: 20,
    minWidth: 0,
  },
  totalValue: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  dialogWebContainer: {
    position: Platform.OS === "web" ? "fixed" : "absolute",
    top: 0,
    right: 0,
    height: Platform.OS === "web" ? "100vh" : "100%",
    width: 400,
    backgroundColor: "white",
    padding: 20,
    zIndex: 1000,
    ...(Platform.OS === "web"
      ? {
          boxShadow: "0 0 10px rgba(0,0,0,0.3)",
          overflowY: "auto",
        }
      : {}),
  },
  tooltip: {
    position: "absolute",
    top: -24,
    left: 0,
    minWidth: 160,
    backgroundColor: "#4CAF50",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    zIndex: 10,
    alignItems: "center",
  },
  tooltipText: {
    color: "white",
    fontSize: 12,
    flexWrap: "wrap",
  },
  reventarHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 10,
  },
  line: {
    height: 2,
    backgroundColor: "#999",
    marginLeft: 1,
    marginRight: 1,
    marginTop: 1,
    marginBottom: 1,
  },
  reventarTitle: {
    marginHorizontal: 14,
    color: "#999",
  },
  rightRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8, // o marginLeft
  },

  deleteIcon: {
    paddingLeft: 6,
    paddingRight: 4,
    paddingVertical: 2,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
});
