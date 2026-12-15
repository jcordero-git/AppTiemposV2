import { BackHandler, Platform } from "react-native";

if (Platform.OS === "android") {
  const originalAddEventListener = BackHandler.addEventListener;

  // Registrar un manejador permanente que siempre retorna true.
  // Al retornar true, React Native marca el evento como consumido y evita cualquier
  // acción por defecto del sistema operativo (como minimizar, salir de la app o regresar de pantalla).
  const blockHardwareBackPress = () => true;
  originalAddEventListener.call(
    BackHandler,
    "hardwareBackPress",
    blockHardwareBackPress
  );

  // Sobrescribir addEventListener para 'hardwareBackPress' de modo que ningún
  // componente o librería (como React Navigation useBackButton o Drawer addCancelListener)
  // pueda registrar listeners secundarios que ejecuten acciones de navegación hacia atrás.
  BackHandler.addEventListener = function (eventName, handler) {
    if (eventName === "hardwareBackPress") {
      return {
        remove: () => {},
      };
    }
    return originalAddEventListener.apply(this, arguments);
  };

  // Prevenir que cualquier llamada interna intente forzar la salida de la aplicación
  BackHandler.exitApp = () => {};
}
