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
import mSorteoV2 from "../models/v2/mSorteoV2Singleton";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";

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

function CustomDrawerContent({
  isPermanent = false,
  onHideDesktopDrawer,
  onOpenCuenta,
  ...drawerProps
}) {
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
      if (drawerProps.state) {
        return getDrawerStatusFromState(drawerProps.state) === "open";
      }
    } catch (_e) {
      // fallback
    }
    return false;
  }, [drawerProps.state]);

  const stepKey = "drawer_account_button";
  const isPending = isStepPending(stepKey);

  // Cerrar el teclado virtual y quitar foco activo cuando se abre el menú lateral (solo en modo deslizable)
  useEffect(() => {
    if (isDrawerOpen && !isPermanent) {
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
  }, [isDrawerOpen, isPermanent, closeKeypad]);

  useEffect(() => {
    let timer;
    if ((isDrawerOpen || isPermanent) && isPending) {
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
  }, [isDrawerOpen, isPermanent, isPending]);

  const handleFinishShowcase = () => {
    setSpotlightVisible(false);
    markStepCompleted(stepKey);
  };

  const handleOpenCuentaFromShowcase = () => {
    handleFinishShowcase();
    if (!isPermanent) {
      drawerProps.navigation.closeDrawer();
    }
    onOpenCuenta();
  };

  const sidebarBorderColor = theme.isDarkSecondary
    ? "rgba(255, 255, 255, 0.1)"
    : "rgba(15, 23, 42, 0.08)";

  return (
    <View style={{ flex: 1 }} ref={containerRef} collapsable={false}>
      {isPermanent && (
        <View
          style={[
            styles.desktopSidebarHeader,
            {
              paddingTop: Math.max(insets.top, 12),
              borderBottomColor: sidebarBorderColor,
            },
          ]}
        >
          <Text
            style={[
              styles.desktopSidebarTitle,
              { color: theme.isDarkSecondary ? "#cbd5e1" : "#475569" },
            ]}
          >
            MENÚ
          </Text>
          <TouchableOpacity
            onPress={() => onHideDesktopDrawer?.(drawerProps.navigation)}
            accessibilityRole="button"
            accessibilityLabel="Ocultar menú"
            style={[
              styles.desktopCollapseBtn,
              {
                backgroundColor: theme.isDarkSecondary
                  ? "rgba(255, 255, 255, 0.08)"
                  : "rgba(15, 23, 42, 0.06)",
              },
            ]}
            activeOpacity={0.7}
          >
            <MaterialIcons
              name="chevron-left"
              size={20}
              color={theme.isDarkSecondary ? "#e2e8f0" : "#334155"}
            />
          </TouchableOpacity>
        </View>
      )}

      <DrawerContentScrollView
        {...drawerProps}
        contentContainerStyle={{ paddingTop: 8 }}
      >
        <DrawerItemList {...drawerProps} />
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
            if (!isPermanent) {
              drawerProps.navigation.closeDrawer();
            }
            onOpenCuenta();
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
  const [isDesktopDrawerVisible, setIsDesktopDrawerVisible] = useState(true);
  const { width } = useWindowDimensions();
  const { theme, setDesktopDrawerOffset } = useTheme();
  const { logout } = useAuth();
  const isLargeScreen = width > 768;
  const isPermanentDrawer = isLargeScreen && isDesktopDrawerVisible;
  const drawerNumericWidth = 250;
  const drawerWidth = Platform.OS === "web" ? `${drawerNumericWidth}px` : drawerNumericWidth;

  useEffect(() => {
    setDesktopDrawerOffset(isPermanentDrawer ? drawerNumericWidth : 0);
    return () => setDesktopDrawerOffset(0);
  }, [isPermanentDrawer, setDesktopDrawerOffset]);

  const apkVersion =
    Constants.manifest?.version || Constants.expoConfig?.version;

  const handleToggleDesktopDrawer = (navigation) => {
    const nextVisible = !isDesktopDrawerVisible;
    setIsDesktopDrawerVisible(nextVisible);
    if (!nextVisible && navigation?.closeDrawer) {
      navigation.closeDrawer();
    }
  };

  const handleHideDesktopDrawer = (navigation) => {
    setIsDesktopDrawerVisible(false);
    if (navigation?.closeDrawer) {
      navigation.closeDrawer();
    }
  };

  const handleLogout = () => {
    setCuentaModalVisible(false);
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
            isPermanent={isPermanentDrawer}
            onHideDesktopDrawer={handleHideDesktopDrawer}
            onOpenCuenta={() => setCuentaModalVisible(true)}
          />
        )}
        screenOptions={({ navigation }) => ({
          headerStyle: {
            backgroundColor: theme.primary,
            ...(theme.isDarkMode && {
              borderBottomWidth: 1,
              borderBottomColor: theme.colors.headerBorder,
              elevation: 0,
              shadowOpacity: 0,
            }),
          },
          headerTintColor: "#fff",
          sceneStyle: {
            backgroundColor: theme.colors.background,
          },
          headerLeft: isLargeScreen
            ? ({ tintColor }) => (
                <TouchableOpacity
                  onPress={() => handleToggleDesktopDrawer(navigation)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isDesktopDrawerVisible ? "Ocultar menú" : "Mostrar menú"
                  }
                  style={styles.desktopToggleBtn}
                  activeOpacity={0.7}
                >
                  <MaterialIcons
                    name={isDesktopDrawerVisible ? "menu-open" : "menu"}
                    size={24}
                    color={tintColor || "#ffffff"}
                  />
                </TouchableOpacity>
              )
            : undefined,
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
            borderRightWidth: isPermanentDrawer ? 1 : 0,
            borderRightColor: theme.isDarkSecondary
              ? "rgba(255, 255, 255, 0.1)"
              : "rgba(15, 23, 42, 0.08)",
          },
          drawerItemStyle: {
            borderRadius: 6,
            marginHorizontal: 8,
            marginVertical: 2,
          },
          drawerType: isPermanentDrawer ? "permanent" : "slide",
          swipeEnabled: !isLargeScreen,
        })}
      >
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
  desktopToggleBtn: {
    marginLeft: 10,
    padding: 8,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  desktopSidebarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  desktopSidebarTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  desktopCollapseBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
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
