// src/navigation/MainNavigator.js
import React, { useContext, useMemo } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { ActivityIndicator, View } from "react-native";

import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import LoginScreen from "../screens/LoginScreen";
import ResetPasswordScreen from "../screens/ResetPasswordScreen";
import DrawerNavigator from "../screens/DrawerNavigator";
import SorteoDetalleV2Screen from "../screens/SorteoDetalleV2Screen";

export const navigationRef = createNavigationContainerRef();

export function navigateToDrawerScreen(screenName) {
  if (navigationRef.isReady()) {
    navigationRef.navigate("Home", { screen: screenName });
  }
}

const Stack = createNativeStackNavigator();

// Configuración de deep linking
const linking = {
  prefixes: ["https://app.tiempos.website", "tiempos.com.apptiemposv2://"],
  config: {
    screens: {
      ResetPassword: {
        path: "token/:token",
        parse: {
          token: (token) => `${token}`,
        },
      },
      // Si quieres soportar otras pantallas, las agregas aquí
    },
  },
};

export default function MainNavigator() {
  const { theme } = useTheme();

  const { userData, loading } = useContext(AuthContext);

  const navTheme = useMemo(() => {
    const base = theme.isDarkMode ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.text,
        border: theme.colors.border,
      },
    };
  }, [theme]);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: theme.colors.background,
        }}
      >
        <ActivityIndicator size="large" color={theme.isDarkMode ? "#F4F4F5" : theme.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking} theme={navTheme}>
      <Stack.Navigator
        initialRouteName={userData ? "Home" : "Login"}
        screenOptions={{
          headerStyle: { backgroundColor: theme.primary },
          headerTintColor: "#fff",
          contentStyle: { backgroundColor: theme.colors.background },
          statusBarColor: theme.primary,
          statusBarStyle: "light",
          statusBarAnimation: "none",
          gestureEnabled: false,
        }}
      >
        {!userData ? (
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
        ) : (
          <>
            <Stack.Screen
              name="Home"
              component={DrawerNavigator}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="SorteoDetalleV2"
              component={SorteoDetalleV2Screen}
              options={{ title: "Detalle del Sorteo" }}
            />
          </>
        )}
        <Stack.Screen
          name="ResetPassword"
          component={ResetPasswordScreen}
          options={{ title: "Restablecer Contraseña", headerShown: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
