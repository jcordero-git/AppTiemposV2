import React, { useEffect } from "react";
import { StatusBar, Platform, BackHandler } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider as PaperProvider } from "react-native-paper";
import { useOrientationLock } from "./components/useOrientationLock";
import "./utils/disableBackHandler";

import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { TourProvider } from "./context/TourContext";
import { TiempoProvider } from "./models/mTiempoContext";
import { SnackbarProvider } from "./context/SnackbarContext"; // Ajusta el path
import { KeypadProvider } from "./context/KeypadContext";
import { V2CatalogProvider } from "./context/V2CatalogContext";
import { TicketV2Provider } from "./models/v2/mTicketV2Context";

import MainNavigator from "./navigation/mainNavigator";

function ThemedStatusBar() {
  const { theme } = useTheme();

  React.useEffect(() => {
    if (Platform.OS === "android") {
      StatusBar.setBackgroundColor(theme.primary, false);
      StatusBar.setBarStyle("light-content", false);
    }
  }, [theme.primary]);

  return (
    <StatusBar
      backgroundColor={theme.primary}
      barStyle="light-content"
      animated={false}
    />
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
          <ThemedStatusBar />
          <TourProvider>
            <TiempoProvider>
              <PaperProvider>
                <SnackbarProvider>
                  <KeypadProvider>
                    <V2CatalogProvider>
                      <TicketV2Provider>
                        <MainNavigator />
                      </TicketV2Provider>
                    </V2CatalogProvider>
                  </KeypadProvider>
                </SnackbarProvider>
              </PaperProvider>
            </TiempoProvider>
          </TourProvider>
        </ThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
