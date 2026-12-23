// context/TourContext.js
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const TOUR_STORAGE_KEY = "@app_tiempos_tour_state_v1";

// Pasos registrados pertenecientes exclusivamente a pantallas activas
const REGISTERED_STEPS = [
  "drawer_account_button",
  "config_account_button",
  "gallo_tapado_v2_tour",
  "historial_v2_premios_button",
  "venta_v2_print_button",
  "premios_v2_print_button",
  "keypad_v2_amounts_button",
  "config_keypad_default_mode",
  "config_keypad_custom_amounts_modal",
  ...(Platform.OS === "android" ? ["config_screen_capture_bubble"] : []),
];

export const TourContext = createContext({
  isTourActive: true,
  completedSteps: {},
  loading: true,
  isStepPending: () => false,
  markStepCompleted: async () => {},
  setTourActive: async () => {},
  resetTour: async () => {},
});

export const TourProvider = ({ children }) => {
  const [isTourActive, setIsTourActiveState] = useState(true);
  const [completedSteps, setCompletedSteps] = useState({});
  const [loading, setLoading] = useState(true);

  // Cargar estado guardado de AsyncStorage
  useEffect(() => {
    let isMounted = true;
    const loadState = async () => {
      try {
        const stored = await AsyncStorage.getItem(TOUR_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          const loadedSteps = parsed.completedSteps || {};
          const knownSteps = Array.isArray(parsed.knownSteps)
            ? parsed.knownSteps
            : [];
          const hasNewUncompletedStep = REGISTERED_STEPS.some(
            (id) => !knownSteps.includes(id) && !loadedSteps[id],
          );
          // Validar únicamente contra los pasos de pantallas activas
          const allCompleted = REGISTERED_STEPS.every((id) => loadedSteps[id]);
          const activeState =
            (Boolean(parsed.isTourActive) || hasNewUncompletedStep) &&
            !allCompleted;

          if (isMounted) {
            setIsTourActiveState(activeState);
            setCompletedSteps(loadedSteps);
          }

          if (
            parsed.isTourActive !== activeState ||
            hasNewUncompletedStep ||
            knownSteps.length !== REGISTERED_STEPS.length
          ) {
            await AsyncStorage.setItem(
              TOUR_STORAGE_KEY,
              JSON.stringify({
                isTourActive: activeState,
                completedSteps: loadedSteps,
                knownSteps: REGISTERED_STEPS,
              }),
            );
          }
        } else {
          // Primera vez que se usa la app: el tour está activo
          if (isMounted) {
            setIsTourActiveState(true);
            setCompletedSteps({});
          }
          await AsyncStorage.setItem(
            TOUR_STORAGE_KEY,
            JSON.stringify({
              isTourActive: true,
              completedSteps: {},
              knownSteps: REGISTERED_STEPS,
            }),
          );
        }
      } catch (err) {
        console.error("Error al cargar estado del tour:", err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadState();
    return () => {
      isMounted = false;
    };
  }, []);

  // Guardar en AsyncStorage
  const saveState = async (active, steps) => {
    try {
      await AsyncStorage.setItem(
        TOUR_STORAGE_KEY,
        JSON.stringify({
          isTourActive: active,
          completedSteps: steps,
          knownSteps: REGISTERED_STEPS,
        }),
      );
    } catch (err) {
      console.error("Error al guardar estado del tour:", err);
    }
  };

  // Activar o desactivar tour (usado desde Configuración)
  const setTourActive = useCallback(
    async (active) => {
      setIsTourActiveState(active);
      if (active) {
        // Al reactivar el tour, se reinician todos los pasos para mostrarlos de nuevo
        setCompletedSteps({});
        await saveState(true, {});
      } else {
        await saveState(false, completedSteps);
      }
    },
    [completedSteps],
  );

  // Reiniciar el tour
  const resetTour = useCallback(async () => {
    await setTourActive(true);
  }, [setTourActive]);

  // Marcar uno o varios pasos del tour como completados
  const markStepCompleted = useCallback(
    async (stepOrList) => {
      const ids = Array.isArray(stepOrList) ? stepOrList : [stepOrList];
      const updatedSteps = { ...completedSteps };
      ids.forEach((id) => {
        if (id) updatedSteps[id] = true;
      });
      setCompletedSteps(updatedSteps);

      // Si todos los pasos de pantallas activas están completados, desactivamos el tour global
      const allCompleted = REGISTERED_STEPS.every((id) => updatedSteps[id]);
      const nextActiveState = !allCompleted;
      setIsTourActiveState(nextActiveState);
      await saveState(nextActiveState, updatedSteps);
    },
    [completedSteps],
  );

  // Verificar si un paso específico está pendiente por mostrar (solo pasos de pantallas activas)
  const isStepPending = useCallback(
    (stepId) => {
      if (loading) return false;
      if (!isTourActive) return false;
      if (!REGISTERED_STEPS.includes(stepId)) return false;
      return !completedSteps[stepId];
    },
    [loading, isTourActive, completedSteps],
  );

  return (
    <TourContext.Provider
      value={{
        isTourActive,
        completedSteps,
        loading,
        isStepPending,
        markStepCompleted,
        setTourActive,
        resetTour,
      }}
    >
      {children}
    </TourContext.Provider>
  );
};

export const useTour = () => useContext(TourContext);
