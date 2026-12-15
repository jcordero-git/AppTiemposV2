# Reglas del Proyecto AppTiemposV2

## Showcase y Tour Guiado (`TourContext` / `ShowcaseSpotlight`)

Cada vez que se agregue un nuevo showcase en cualquier pantalla de la aplicación:

1. **Registrar el nuevo paso en `REGISTERED_STEPS`** dentro de `context/TourContext.js` con un identificador único (ej. `"historial_v2_premios_button"`).
2. **Reactivación automática del check "Activar Tour":** El `TourContext` debe detectar automáticamente cualquier paso nuevo presente en `REGISTERED_STEPS` que no exista todavía en `knownSteps` ni en `completedSteps` del usuario, y activar automáticamente `isTourActive = true` al iniciar la app tras la actualización. De esta forma, el usuario verá el nuevo showcase automáticamente la próxima vez que entre a esa pantalla sin tener que activar el check de tutorial manualmente en Configuración.
3. **No repetir showcases ya vistos:** Al reactivar el tour por un nuevo showcase, se debe preservar intacto `completedSteps` para que **únicamente** se muestre el nuevo showcase pendiente y nunca vuelvan a mostrarse los showcases que el usuario ya completó o descartó anteriormente.
4. **Visibilidad del objetivo antes de mostrar el spotlight:** Si el elemento objetivo del showcase se encuentra dentro de una lista desplazable (`FlatList` / `ScrollView`), se debe desplazar primero el elemento dentro del área visible de la pantalla antes de activar `visible={true}` en `ShowcaseSpotlight`.
