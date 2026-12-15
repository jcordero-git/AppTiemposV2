/* global setTimeout, clearTimeout */
// context/SnackbarContext.js
import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { Snackbar } from "react-native-paper";
import ConfirmModal from "../components/ConfirmModal";

const SnackbarContext = createContext();

export const useSnackbar = () => useContext(SnackbarContext);

const typeColors = {
  1: "#4CAF50", // Success - verde
  2: "#FFC107", // Warning - amarillo
  3: "#F44336", // Error - rojo
};

export const SnackbarProvider = ({ children }) => {
  const [queue, setQueue] = useState([]);
  const [current, setCurrent] = useState(null);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({
    title: "CONFIRMAR ELIMINACIÓN",
    message: "",
    confirmText: "ELIMINAR",
    cancelText: "CANCELAR",
    confirmColor: "#DC2626",
    icon: "delete",
    position: "top",
    onConfirm: null,
  });

  const showSnackbar = useCallback((msg, type = 1, duration = 2000) => {
    setQueue((q) => [...q, { msg, type, duration }]);
  }, []);

  // Maneja el siguiente snackbar si no hay visible y hay en cola
  useEffect(() => {
    if (!visible && !current && queue.length > 0) {
      const next = queue[0];
      const durationMs = Number(next.duration) > 0 ? Number(next.duration) : 2000;
      setCurrent(next);
      setQueue((q) => q.slice(1));
      setVisible(true);

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setVisible(false);
        setCurrent(null);
      }, durationMs);
    }
  }, [queue, visible, current]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showConfirm = useCallback(
    ({
      title = "CONFIRMAR ELIMINACIÓN",
      message = "¿Desea continuar?",
      confirmText = "ELIMINAR",
      cancelText = "CERRAR",
      confirmColor = "#DC2626",
      icon = "delete",
      position = "top",
      onConfirm,
    }) => {
      setConfirmConfig({
        title,
        message,
        confirmText,
        cancelText,
        confirmColor,
        icon,
        position,
        onConfirm,
      });
      setConfirmVisible(true);
    },
    [],
  );

  const handleConfirmAction = () => {
    setConfirmVisible(false);
    if (confirmConfig.onConfirm) {
      confirmConfig.onConfirm();
    }
  };

  const handleCancelAction = () => {
    setConfirmVisible(false);
  };

  const contextValue = useMemo(
    () => ({ showSnackbar, showConfirm }),
    [showSnackbar, showConfirm],
  );

  return (
    <SnackbarContext.Provider value={contextValue}>
      {children}
      <Snackbar
        visible={visible}
        onDismiss={() => {
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          setVisible(false);
          setCurrent(null);
        }}
        duration={ (current?.duration || 2000) + 500 }
        wrapperStyle={{ zIndex: 9999999, elevation: 999999 }}
        style={{ backgroundColor: typeColors[current?.type] || typeColors[1] }}
      >
        {current?.msg}
      </Snackbar>

      <ConfirmModal
        visible={confirmVisible}
        onClose={handleCancelAction}
        onConfirm={handleConfirmAction}
        title={confirmConfig.title}
        message={confirmConfig.message}
        confirmText={confirmConfig.confirmText}
        cancelText={confirmConfig.cancelText}
        confirmColor={confirmConfig.confirmColor}
        icon={confirmConfig.icon}
        position={confirmConfig.position}
      />
    </SnackbarContext.Provider>
  );
};
