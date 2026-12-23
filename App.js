import React, { useEffect } from "react";
import { StatusBar, Platform, BackHandler } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider as PaperProvider } from "react-native-paper";
import { useOrientationLock } from "./components/useOrientationLock";
import "./utils/disableBackHandler";

import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { TourProvider } from "./context/TourContext";
import { SnackbarProvider } from "./context/SnackbarContext"; // Ajusta el path
import { KeypadProvider } from "./context/KeypadContext";
import { V2CatalogProvider } from "./context/V2CatalogContext";
import { TicketV2Provider } from "./models/v2/mTicketV2Context";
import { ScreenCaptureProvider } from "./context/ScreenCaptureContext";

import MainNavigator from "./navigation/mainNavigator";

function ThemedAppShell() {
  const { theme, paperTheme } = useTheme();

  React.useEffect(() => {
    if (Platform.OS === "android") {
      StatusBar.setBackgroundColor(theme.primary, false);
      StatusBar.setBarStyle("light-content", false);
    }
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const bg = theme.colors?.background || "#F8FAFC";
      document.documentElement.style.backgroundColor = bg;
      document.body.style.backgroundColor = bg;
      document.documentElement.style.colorScheme = theme.isDarkMode
        ? "dark"
        : "light";
    }
  }, [theme.primary, theme.isDarkMode, theme.colors?.background]);

  return (
    <>
      <StatusBar
        backgroundColor={theme.primary}
        barStyle="light-content"
        animated={false}
      />
      <TourProvider>
        <PaperProvider theme={paperTheme}>
          <SnackbarProvider>
            <KeypadProvider>
              <V2CatalogProvider>
                <TicketV2Provider>
                  <ScreenCaptureProvider>
                    <MainNavigator />
                  </ScreenCaptureProvider>
                </TicketV2Provider>
              </V2CatalogProvider>
            </KeypadProvider>
          </SnackbarProvider>
        </PaperProvider>
      </TourProvider>
    </>
  );
}

export default function App() {
  useOrientationLock();

  useEffect(() => {
    if (Platform.OS === "android") {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => true
      );
      return () => subscription.remove();
    }
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <ThemeProvider>
          <ThemedAppShell />
        </ThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
