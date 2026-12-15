/* global setTimeout, clearTimeout */
import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  createDrawerNavigator,
  DrawerContentScrollView,
  DrawerItemList,
  getDrawerStatusFromState,
} from "@react-navigation/drawer";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Keyboard,
  useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useTour } from "../context/TourContext";
import { useKeypad } from "../context/KeypadContext";
import ShowcaseSpotlight from "../components/showcase/ShowcaseSpotlight";
import CuentaModal from "../components/CuentaModal";
import mSorteo from "../models/mSorteoSingleton.js";
import mSorteoV2 from "../models/v2/mSorteoV2Singleton";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";

import VentaScreen from "./VentaScreen";
import PremiosScreen from "./PremiosScreen";
import VentaGeneralScreen from "./VentaGeneralScreen";
import HistorialScreen from "./HistorialScreen";
import SorteosScreen from "./SorteosScreen";
import ConfiguracionScreen from "./ConfiguracionScreen";

import VentaV2Screen from "./VentaV2Screen";
import PremiosV2Screen from "./PremiosV2Screen";
import VentaGeneralV2Screen from "./VentaGeneralV2Screen";
import HistorialV2Screen from "./HistorialV2Screen";
import SorteosV2Screen from "./SorteosV2Screen";

const Drawer = createDrawerNavigator();

const getInitials = (name) => {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
};

function CustomDrawerContent(props) {
  const { theme } = useTheme();
  const { userData, ticketProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const { isStepPending, markStepCompleted } = useTour();
  const { closeKeypad } = useKeypad();

  const containerRef = useRef(null);
  const userButtonRef = useRef(null);
  const [spotlightVisible, setSpotlightVisible] = useState(false);

  const displayName =
    userData?.name ||
    ticketProfile?.sellerName ||
    userData?.username ||
    "Vendedor";

  const userInitials = getInitials(displayName);
  const userRole =
    userData?.role ||
    userData?.rol ||
    userData?.userType ||
    userData?.roleName ||
    "Vendedor";

  // Detectar si el drawer está abierto
  const isDrawerOpen = useMemo(() => {
    try {
      if (props.state) {
        return getDrawerStatusFromState(props.state) === "open";
      }
    } catch (_e) {
      // fallback
    }
    return false;
  }, [props.state]);

  const stepKey = "drawer_account_button";
  const isPending = isStepPending(stepKey);

  // Cerrar el teclado virtual y quitar foco activo cuando se abre el menú lateral
  useEffect(() => {
    if (isDrawerOpen) {
      if (
        Platform.OS === "web" &&
        typeof document !== "undefined" &&
        document.activeElement &&
        typeof document.activeElement.blur === "function"
      ) {
        document.activeElement.blur();
      }
      Keyboard.dismiss();
      closeKeypad();
    }
  }, [isDrawerOpen, closeKeypad]);

  useEffect(() => {
    let timer;
    if (isDrawerOpen && isPending) {
      // Esperar a que la transición de apertura del drawer finalice
      timer = setTimeout(() => {
        setSpotlightVisible(true);
      }, 350);
    } else {
      setSpotlightVisible(false);
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isDrawerOpen, isPending]);

  const handleFinishShowcase = () => {
    setSpotlightVisible(false);
    markStepCompleted(stepKey);
  };

  const handleOpenCuentaFromShowcase = () => {
    handleFinishShowcase();
    props.navigation.closeDrawer();
    props.onOpenCuenta();
  };

  return (
    <View style={{ flex: 1 }} ref={containerRef} collapsable={false}>
      <DrawerContentScrollView
        {...props}
        contentContainerStyle={{ paddingTop: 8 }}
      >
        <DrawerItemList {...props} />
      </DrawerContentScrollView>

      {/* Botón de usuario en la parte inferior */}
      <View
        style={[
          styles.footerWrapper,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <TouchableOpacity
          ref={userButtonRef}
          collapsable={false}
          style={[
            styles.userCard,
            {
              backgroundColor: theme.isDarkSecondary
                ? "rgba(255, 255, 255, 0.08)"
                : "rgba(0, 0, 0, 0.05)",
            },
          ]}
          onPress={() => {
            props.navigation.closeDrawer();
            props.onOpenCuenta();
          }}
          activeOpacity={0.7}
        >
          <View style={[styles.avatarBox, { backgroundColor: theme.primary }]}>
            <Text style={styles.avatarText}>{userInitials}</Text>
          </View>

          <View style={styles.userInfo}>
            <Text
              style={[
                styles.userName,
                { color: theme.isDarkSecondary ? "#ffffff" : "#0f172a" },
              ]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            <Text
              style={[
                styles.userRole,
                { color: theme.isDarkSecondary ? "#94a3b8" : "#64748b" },
              ]}
              numberOfLines={1}
            >
              {userRole}
            </Text>
          </View>

          <MaterialIcons
            name="more-horiz"
            size={22}
            color={theme.isDarkSecondary ? "#94a3b8" : "#64748b"}
          />
        </TouchableOpacity>
      </View>

      {/* Showcase Spotlight interactivo para el botón de cuenta */}
      <ShowcaseSpotlight
        visible={spotlightVisible}
        targetRef={userButtonRef}
        containerRef={containerRef}
        theme={theme}
        badgeText="NOVEDAD"
        title="¡Tu Cuenta y Perfil!"
        description="Aquí tienes acceso directo a tu información de usuario, rol, temas visuales y la opción para cerrar sesión de forma segura."
        primaryButtonText="¡Entendido!"
        secondaryButtonText="Abrir Cuenta"
        onPrimaryAction={handleFinishShowcase}
        onSecondaryAction={handleOpenCuentaFromShowcase}
        onTargetPress={handleOpenCuentaFromShowcase}
        onDismiss={handleFinishShowcase}
      />
    </View>
  );
}

export default function DrawerNavigator() {
  const [cuentaModalVisible, setCuentaModalVisible] = useState(false);
  const { width } = useWindowDimensions();
  const { theme } = useTheme();
  const { logout } = useAuth();
  const isWeb = width > 768;
  const drawerWidth = Platform.OS === "web" ? "250px" : 250;

  const apkVersion =
    Constants.manifest?.version || Constants.expoConfig?.version;

  const handleLogout = () => {
    setCuentaModalVisible(false);
    mSorteo.id = 0;
    mSorteoV2.reset();
    mFechaSeleccionada.resetFecha();
    logout();
  };

  return (
    <>
      <Drawer.Navigator
        initialRouteName="VentaV2"
        drawerContent={(props) => (
          <CustomDrawerContent
            {...props}
            onOpenCuenta={() => setCuentaModalVisible(true)}
          />
        )}
        screenOptions={{
          headerStyle: { backgroundColor: theme.primary },
          headerTintColor: "#fff",
          drawerActiveTintColor: theme.isDarkSecondary
            ? "#ffffff"
            : theme.primary,
          drawerInactiveTintColor: theme.isDarkSecondary
            ? "#cbd5e1"
            : "#475569",
          drawerActiveBackgroundColor: theme.isDarkSecondary
            ? "rgba(255, 255, 255, 0.12)"
            : "rgba(0, 0, 0, 0.06)",
          drawerLabelStyle: { fontSize: 16, fontWeight: "500" },
          // Color de fondo del Drawer (sidebar) usando el color secundario
          drawerStyle: {
            backgroundColor: theme.secondary,
            width: drawerWidth,
          },
          drawerItemStyle: {
            borderRadius: 6,
            marginHorizontal: 8,
            marginVertical: 2,
          },
          drawerType: "slide",
          swipeEnabled: true,
        }}
      >
        <Drawer.Screen
          name="Venta"
          component={VentaScreen}
          options={{
            drawerItemStyle: { display: "none" },
          }}
        />
        <Drawer.Screen
          name="Premios"
          component={PremiosScreen}
          options={{
            drawerItemStyle: { display: "none" },
          }}
        />
        <Drawer.Screen
          name="VentaGeneral"
          component={VentaGeneralScreen}
          options={{
            drawerItemStyle: { display: "none" },
          }}
        />
        <Drawer.Screen
          name="Historial"
          component={HistorialScreen}
          options={{
            drawerItemStyle: { display: "none" },
          }}
        />
        <Drawer.Screen
          name="SORTEOS"
          component={SorteosScreen}
          options={{
            drawerItemStyle: { display: "none" },
          }}
        />

        <Drawer.Screen
          name="VentaV2"
          component={VentaV2Screen}
          options={{ drawerLabel: "VENTA", title: "VENTA" }}
        />
        <Drawer.Screen
          name="PremiosV2"
          component={PremiosV2Screen}
          options={{ drawerLabel: "PREMIOS", title: "PREMIOS" }}
        />
        <Drawer.Screen
          name="VentaGeneralV2"
          component={VentaGeneralV2Screen}
          options={{ drawerLabel: "VENTA GENERAL", title: "VENTA GENERAL" }}
        />
        <Drawer.Screen
          name="HistorialV2"
          component={HistorialV2Screen}
          options={{ drawerLabel: "HISTORIAL", title: "HISTORIAL" }}
        />
        <Drawer.Screen
          name="SorteosV2"
          component={SorteosV2Screen}
          options={{ drawerLabel: "SORTEOS", title: "SORTEOS" }}
        />

        <Drawer.Screen
          name="Configuracion"
          component={ConfiguracionScreen}
          options={{ drawerLabel: "CONFIGURACIÓN" }}
        />
      </Drawer.Navigator>

      <CuentaModal
        visible={cuentaModalVisible}
        onClose={() => setCuentaModalVisible(false)}
        onLogout={handleLogout}
        apkVersion={apkVersion}
      />
    </>
  );
}

const styles = StyleSheet.create({
  footerWrapper: {
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    justifyContent: "space-between",
  },
  avatarBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  userInfo: {
    flex: 1,
    justifyContent: "center",
  },
  userName: {
    fontSize: 13,
    fontWeight: "600",
  },
  userRole: {
    fontSize: 11,
    marginTop: 1,
  },
});
