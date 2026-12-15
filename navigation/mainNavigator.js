// src/navigation/MainNavigator.js
import React, { useContext } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { ActivityIndicator, View } from "react-native";

import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import LoginScreen from "../screens/LoginScreen";
import ResetPasswordScreen from "../screens/ResetPasswordScreen";
import DrawerNavigator from "../screens/DrawerNavigator";
import SorteoDetalleScreen from "../screens/SorteoDetalleScreen";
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
  const context = useContext(AuthContext);
  const { theme } = useTheme();

  const { userData, loading } = useContext(AuthContext);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <Stack.Navigator
        initialRouteName={userData ? "Home" : "Login"}
        screenOptions={{
          headerStyle: { backgroundColor: theme.primary },
          headerTintColor: "#fff",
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
              name="SorteoDetalle"
              component={SorteoDetalleScreen}
              options={{ title: "Detalle del Sorteo" }}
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
          options={{ title: "Restablecer Contraseña" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
