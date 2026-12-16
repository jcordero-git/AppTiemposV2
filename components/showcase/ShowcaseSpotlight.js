// components/showcase/ShowcaseSpotlight.js
/* global setTimeout, clearTimeout, document */
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Animated,
  Platform,
  useWindowDimensions,
  Modal,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useThemedStyles } from "../../context/ThemeContext";

let ReactDOM = null;
if (Platform.OS === "web") {
  try {
    ReactDOM = require("react-dom");
  } catch (_e) {
    ReactDOM = null;
  }
}

/**
 * Componente interactivo y guiado de Showcase tipo Spotlight.
 * Funciona de manera idéntica en Web y Móvil (Android / iOS).
 *
 * Props:
 * - visible: boolean
 * - targetRef: React.RefObject del elemento a enfocar
 * - containerRef: React.RefObject del contenedor principal (ej. Drawer)
 * - usePortal: boolean (montar en Portal para cubrir la pantalla completa incluyendo headers)
 * - title: string
 * - description: string
 * - badgeText: string (opcional, ej. "NOVEDAD")
 * - step: number (opcional, ej. 1)
 * - totalSteps: number (opcional, ej. 1)
 * - primaryButtonText: string (default: "¡Entendido!")
 * - secondaryButtonText: string (opcional, ej. "Abrir Cuenta")
 * - onPrimaryAction: () => void
 * - onSecondaryAction: () => void
 * - onTargetPress: () => void
 * - onDismiss: () => void
 * - theme: objeto del tema actual (primary, secondary, isDarkSecondary)
 * - padding: number (espacio adicional alrededor del botón, default: 6)
 */
export default function ShowcaseSpotlight({
  visible,
  targetRef,
  containerRef,
  usePortal = false,
  title = "Nuevo botón",
  description = "Explicación de la función de este botón.",
  badgeText = "NOVEDAD",
  step = 1,
  totalSteps = 1,
  primaryButtonText = "¡Entendido!",
  secondaryButtonText,
  onPrimaryAction,
  onSecondaryAction,
  onTargetPress,
  onDismiss,
  theme,
  padding = 6,
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const styles = useThemedStyles(baseStyles);

  const [containerLayout, setContainerLayout] = useState({
    width: windowWidth,
    height: windowHeight,
  });
  const [spotlightRect, setSpotlightRect] = useState(null);

  const overlayRef = useRef(null);

  // Animaciones
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const haloOpacityAnim = useRef(new Animated.Value(0.7)).current;
  const cardTranslateY = useRef(new Animated.Value(10)).current;

  // Medición precisa del elemento objetivo
  const measureTarget = useCallback(() => {
    if (!targetRef?.current) return;

    // Entorno Web
    if (Platform.OS === "web") {
      const targetEl = targetRef.current?._node || targetRef.current;
      const containerEl = containerRef?.current?._node || containerRef?.current;
      const overlayEl = overlayRef.current?._node || overlayRef.current;

      if (targetEl?.getBoundingClientRect) {
        const targetRect = targetEl.getBoundingClientRect();

        let offsetX = 0;
        let offsetY = 0;

        if (containerEl?.getBoundingClientRect) {
          const containerRect = containerEl.getBoundingClientRect();
          offsetX = containerRect.left;
          offsetY = containerRect.top;
        } else if (overlayEl?.getBoundingClientRect) {
          const overlayRect = overlayEl.getBoundingClientRect();
          offsetX = overlayRect.left;
          offsetY = overlayRect.top;
        }

        if (targetRect.width > 0 && targetRect.height > 0) {
          setSpotlightRect({
            x: targetRect.left - offsetX,
            y: targetRect.top - offsetY,
            width: targetRect.width,
            height: targetRect.height,
          });
        }
        return;
      }
    }

    // Entorno Nativo (Android / iOS)
    try {
      if (containerRef?.current && targetRef.current.measureLayout) {
        targetRef.current.measureLayout(
          containerRef.current,
          (x, y, width, height) => {
            if (width > 0 && height > 0) {
              setSpotlightRect({ x, y, width, height });
            }
          },
          () => {
            fallbackMeasure();
          },
        );
        return;
      }
    } catch (_e) {
      fallbackMeasure();
      return;
    }

    fallbackMeasure();

    function fallbackMeasure() {
      if (targetRef.current?.measureInWindow) {
        targetRef.current.measureInWindow((tX, tY, tW, tH) => {
          if (tW > 0 && tH > 0) {
            if (overlayRef.current?.measureInWindow && !containerRef?.current) {
              overlayRef.current.measureInWindow((oX, oY) => {
                setSpotlightRect({
                  x: tX - oX,
                  y: tY - oY,
                  width: tW,
                  height: tH,
                });
              });
            } else {
              setSpotlightRect({ x: tX, y: tY, width: tW, height: tH });
            }
          }
        });
      }
    }
  }, [targetRef, containerRef]);

  // Manejar medición en múltiples fases para garantizar sincronización en render
  useEffect(() => {
    if (!visible) {
      setSpotlightRect(null);
      return;
    }

    measureTarget();

    const t1 = setTimeout(measureTarget, 80);
    const t2 = setTimeout(measureTarget, 200);
    const t3 = setTimeout(measureTarget, 400);
    const t4 = setTimeout(measureTarget, 650);

    let handleResizeOrScroll;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      handleResizeOrScroll = () => {
        measureTarget();
      };
      window.addEventListener("resize", handleResizeOrScroll);
      window.addEventListener("scroll", handleResizeOrScroll, true);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      if (handleResizeOrScroll && typeof window !== "undefined") {
        window.removeEventListener("resize", handleResizeOrScroll);
        window.removeEventListener("scroll", handleResizeOrScroll, true);
      }
    };
  }, [visible, measureTarget, windowWidth, windowHeight]);

  // Animación de entrada y salida
  useEffect(() => {
    if (visible && spotlightRect) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(cardTranslateY, {
          toValue: 0,
          duration: 250,
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start();
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    }
  }, [visible, spotlightRect, fadeAnim, cardTranslateY]);

  // Animación de pulso continuo sobre el foco / spotlight
  useEffect(() => {
    if (!visible) return;

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 900,
            useNativeDriver: Platform.OS !== "web",
          }),
          Animated.timing(haloOpacityAnim, {
            toValue: 0.2,
            duration: 900,
            useNativeDriver: Platform.OS !== "web",
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1.0,
            duration: 900,
            useNativeDriver: Platform.OS !== "web",
          }),
          Animated.timing(haloOpacityAnim, {
            toValue: 0.8,
            duration: 900,
            useNativeDriver: Platform.OS !== "web",
          }),
        ]),
      ]),
    );

    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [visible, pulseAnim, haloOpacityAnim]);

  const handleBlockPress = useCallback((e) => {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
  }, []);

  if (!visible) return null;

  const effectiveContainerWidth = containerLayout.width || windowWidth;
  const effectiveContainerHeight = containerLayout.height || windowHeight;

  // Coordenadas del foco
  const targetX = spotlightRect ? spotlightRect.x : 0;
  const targetY = spotlightRect ? spotlightRect.y : 0;
  const targetW = spotlightRect ? spotlightRect.width : 0;
  const targetH = spotlightRect ? spotlightRect.height : 0;

  const sX = Math.max(0, targetX - padding);
  const sY = Math.max(0, targetY - padding);
  const sW = targetW + padding * 2;
  const sH = targetH + padding * 2;
  const sRight = sX + sW;
  const sBottom = sY + sH;

  const isDarkMode = Boolean(theme?.isDarkMode);
  const isThemeBlack = theme?.key === "negro" || theme?.primary === "#121212";
  const spotlightColor = isDarkMode
    ? "#A1A1AA"
    : isThemeBlack
      ? "#121212"
      : theme?.primary || "#1B8755";
  const accentColor = isDarkMode
    ? "#E4E4E7"
    : isThemeBlack
      ? "#121212"
      : theme?.primary || "#1B8755";
  const primaryBtnBg = isDarkMode ? "#2B2B34" : accentColor;
  const overlayColor = isDarkMode
    ? "rgba(0, 0, 0, 0.8)"
    : "rgba(15, 23, 42, 0.78)";

  const targetCenterX = sX + sW / 2;
  const isWideContainer = effectiveContainerWidth > 340;
  const isRightSide =
    isWideContainer && targetCenterX > effectiveContainerWidth / 2;

  // Si el objetivo está en la mitad inferior, la tarjeta se ubica arriba
  const isLowerHalf = sY > effectiveContainerHeight / 2;

  // Cálculo horizontal de la tarjeta
  const cardHorizontalStyle = !isWideContainer
    ? { left: 8, right: 8 }
    : isRightSide
      ? {
          right: Math.max(
            12,
            Math.min(24, effectiveContainerWidth - sRight - 6),
          ),
          width: Math.min(320, effectiveContainerWidth - 24),
        }
      : {
          left: Math.max(12, Math.min(24, sX - 6)),
          width: Math.min(320, effectiveContainerWidth - 24),
        };

  // Posición de la flecha (triángulo)
  const arrowHorizontalStyle = !isWideContainer
    ? {
        left: Math.min(
          Math.max(sX + sW / 2 - 16, 20),
          effectiveContainerWidth - 40,
        ),
      }
    : isRightSide
      ? {
          right: Math.min(
            Math.max(effectiveContainerWidth - targetCenterX - 28, 16),
            280,
          ),
        }
      : {
          left: Math.min(Math.max(targetCenterX - 28, 16), 280),
        };

  const content = (
    <Animated.View
      ref={overlayRef}
      style={[
        StyleSheet.absoluteFillObject,
        styles.overlayContainer,
        usePortal &&
          Platform.OS === "web" && {
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: "100vw",
            height: "100vh",
            zIndex: 100000000,
          },
        { opacity: fadeAnim },
      ]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setContainerLayout({ width, height });
        measureTarget();
      }}
      pointerEvents="box-none"
    >
      {!spotlightRect ? (
        <Pressable
          style={[
            StyleSheet.absoluteFillObject,
            { backgroundColor: overlayColor },
          ]}
          onPress={handleBlockPress}
        />
      ) : (
        <>
          {/* Piezas del Overlay que rodean el foco con efecto spotlight */}
          {/* Superior */}
          <Pressable
            style={[
              styles.backdropPiece,
              {
                top: 0,
                left: 0,
                right: 0,
                height: sY,
                backgroundColor: overlayColor,
              },
            ]}
            onPress={handleBlockPress}
          />

          {/* Inferior */}
          <Pressable
            style={[
              styles.backdropPiece,
              {
                top: sBottom,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: overlayColor,
              },
            ]}
            onPress={handleBlockPress}
          />

          {/* Izquierda */}
          <Pressable
            style={[
              styles.backdropPiece,
              {
                top: sY,
                left: 0,
                width: sX,
                height: sH,
                backgroundColor: overlayColor,
              },
            ]}
            onPress={handleBlockPress}
          />

          {/* Derecha */}
          <Pressable
            style={[
              styles.backdropPiece,
              {
                top: sY,
                left: sRight,
                right: 0,
                height: sH,
                backgroundColor: overlayColor,
              },
            ]}
            onPress={handleBlockPress}
          />

          {/* Marco y halo pulsante del Spotlight */}
          <Animated.View
            style={[
              styles.pulsingHalo,
              {
                top: sY - 4,
                left: sX - 4,
                width: sW + 8,
                height: sH + 8,
                borderColor: isThemeBlack
                  ? "rgba(255, 255, 255, 0.55)"
                  : spotlightColor,
                transform: [{ scale: pulseAnim }],
                opacity: haloOpacityAnim,
              },
            ]}
            pointerEvents="none"
          />

          <View
            style={[
              styles.spotlightRing,
              {
                top: sY,
                left: sX,
                width: sW,
                height: sH,
                borderColor: spotlightColor,
                shadowColor: isThemeBlack ? "#ffffff" : "#000000",
                shadowOpacity: isThemeBlack ? 0.35 : 0.3,
              },
            ]}
            pointerEvents="none"
          />

          {/* Área táctil interactiva sobre el botón destacado */}
          <TouchableOpacity
            style={[
              styles.targetTouchableArea,
              {
                top: sY,
                left: sX,
                width: sW,
                height: sH,
              },
            ]}
            activeOpacity={0.8}
            onPress={onTargetPress || onSecondaryAction || onPrimaryAction}
          />

          {/* Tarjeta Guiada e Interactiva del Showcase (Clara y con alto contraste) */}
          <Animated.View
            pointerEvents="auto"
            style={[
              styles.tooltipCard,
              {
                transform: [{ translateY: cardTranslateY }],
              },
              cardHorizontalStyle,
              isLowerHalf
                ? {
                    bottom: Math.max(12, effectiveContainerHeight - sY + 14),
                  }
                : {
                    top: Math.max(
                      12,
                      Math.min(sBottom + 14, effectiveContainerHeight - 210),
                    ),
                  },
            ]}
          >
            {/* Indicador de flecha triangular apuntando al foco */}
            {isLowerHalf ? (
              <View style={[styles.arrowDown, arrowHorizontalStyle]} />
            ) : (
              <View style={[styles.arrowUp, arrowHorizontalStyle]} />
            )}

            {/* Cabecera de la Tarjeta */}
            <View style={styles.cardHeader}>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: isDarkMode
                        ? "rgba(255, 255, 255, 0.08)"
                        : isThemeBlack
                          ? "rgba(18, 18, 18, 0.08)"
                          : accentColor + "18",
                      borderColor: isDarkMode
                        ? "rgba(255, 255, 255, 0.2)"
                        : isThemeBlack
                          ? "rgba(18, 18, 18, 0.25)"
                          : accentColor + "40",
                    },
                  ]}
                >
                  <MaterialIcons
                    name="auto-awesome"
                    size={13}
                    color={accentColor}
                    style={{ marginRight: 4 }}
                  />
                  <Text style={[styles.badgeText, { color: accentColor }]}>
                    {badgeText}
                  </Text>
                </View>

                {totalSteps > 1 && (
                  <Text style={styles.stepCounter}>
                    Paso {step} de {totalSteps}
                  </Text>
                )}
              </View>

              <TouchableOpacity
                onPress={onDismiss}
                style={styles.closeButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name="close"
                  size={18}
                  color={isDarkMode ? "#A1A1AA" : "#64748b"}
                />
              </TouchableOpacity>
            </View>

            {/* Título y descripción con alto contraste */}
            <Text style={styles.title}>{title}</Text>

            <Text style={styles.description}>{description}</Text>

            {/* Botones de acción interactiva */}
            <View style={styles.actionsRow}>
              {secondaryButtonText && (
                <TouchableOpacity
                  style={[
                    styles.secondaryButton,
                    {
                      borderColor: accentColor,
                    },
                  ]}
                  onPress={onSecondaryAction}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[styles.secondaryButtonText, { color: accentColor }]}
                  >
                    {secondaryButtonText}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: primaryBtnBg }]}
                onPress={onPrimaryAction}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryButtonText}>
                  {primaryButtonText}
                </Text>
                <MaterialIcons
                  name="check"
                  size={14}
                  color="#ffffff"
                  style={{ marginLeft: 4 }}
                />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </>
      )}
    </Animated.View>
  );

  if (usePortal) {
    if (
      Platform.OS === "web" &&
      ReactDOM &&
      typeof document !== "undefined" &&
      document.body
    ) {
      return ReactDOM.createPortal(content, document.body);
    }
    return (
      <Modal
        visible={visible}
        transparent={true}
        animationType="none"
        statusBarTranslucent={true}
        onRequestClose={onDismiss}
      >
        {content}
      </Modal>
    );
  }

  return content;
}

const baseStyles = StyleSheet.create({
  overlayContainer: {
    zIndex: 99999,
    elevation: 99999,
  },
  backdropPiece: {
    position: "absolute",
    ...Platform.select({
      web: {
        cursor: "default",
      },
    }),
  },
  spotlightRing: {
    position: "absolute",
    borderRadius: 12,
    borderWidth: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  pulsingHalo: {
    position: "absolute",
    borderRadius: 16,
    borderWidth: 2.5,
  },
  targetTouchableArea: {
    position: "absolute",
    borderRadius: 12,
    backgroundColor: "transparent",
    ...Platform.select({
      web: {
        cursor: "pointer",
      },
    }),
  },
  tooltipCard: {
    position: "absolute",
    borderRadius: 14,
    borderWidth: 1,
    padding: 15,
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 12,
    maxWidth: 320,
    alignSelf: "center",
    ...Platform.select({
      web: {
        pointerEvents: "auto",
      },
    }),
  },
  arrowDown: {
    position: "absolute",
    bottom: -8,
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#ffffff",
  },
  arrowUp: {
    position: "absolute",
    top: -8,
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#ffffff",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  stepCounter: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  closeButton: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "#f1f5f9",
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 8,
    lineHeight: 19,
    color: "#0f172a",
  },
  description: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 5,
    color: "#334155",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
  },
  secondaryButton: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: "#f8fafc",
  },
  secondaryButtonText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 8,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 11.5,
    fontWeight: "700",
  },
});
