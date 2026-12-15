import React, { useState, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Platform,
  Animated,
  Easing,
  StatusBar,
  Switch,
  ScrollView,
} from "react-native";
import { Dialog, Button } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";

const CATEGORIAS_LISTA = [
  { id: "Parejitas", label: "Parejitas", desc: "Números dobles (00, 11, 22...)" },
  { id: "Terminan en...", label: "Terminan en...", desc: "Filtra por dígito final" },
  { id: "Inician con...", label: "Inician con...", desc: "Filtra por dígito inicial" },
  { id: "Desde / Hasta", label: "Desde / Hasta", desc: "Rango numérico específico" },
  { id: "Extraer de Texto", label: "Extraer de Texto", desc: "Parsea jugadas desde texto" },
  { id: "Gallo Tapado", label: "Gallo Tapado", desc: "Números aleatorios sorpresa", requiresSorteo: true },
];

export default function CategoriasPredeterminadasModal({
  visible,
  onClose,
  categoriaDialogVisible,
  onOpenCategoriaSelector,
  onCloseCategoriaSelector,
  categoriaSeleccionada,
  onSelectCategoria,
  categoriasMonto,
  setCategoriasMonto,
  categoriasMontoReventado,
  setCategoriasMontoReventado,
  reventar,
  handleReventarChange,
  useReventado = false,
  sorteoId = 0,
  categoriasTerminaEn,
  setCategoriasTerminaEn,
  categoriasInicianCon,
  setCategoriasInicianCon,
  categoriasDesde,
  setCategoriasDesde,
  categoriasHasta,
  setCategoriasHasta,
  categoriasExtraerTexto,
  setCategoriasExtraerTexto,
  onConfirm,
  categoriaDropdownRef,
  galloTapadoOptionRef,
}) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const iconBgColor = `${primaryColor}18`;

  const { width, height } = useWindowDimensions();
  const isWeb = width > 710;

  // Estados de foco para inputs
  const [isMontoFocused, setIsMontoFocused] = useState(false);
  const [isRevFocused, setIsRevFocused] = useState(false);
  const [isTerminaFocused, setIsTerminaFocused] = useState(false);
  const [isIniciaFocused, setIsIniciaFocused] = useState(false);
  const [isDesdeFocused, setIsDesdeFocused] = useState(false);
  const [isHastaFocused, setIsHastaFocused] = useState(false);
  const [isTextoFocused, setIsTextoFocused] = useState(false);

  // Animaciones para versión Top Sheet móvil del diálogo principal
  const [showMainModal, setShowMainModal] = useState(visible);
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-340)).current;

  // Animaciones para selector de categorías en móvil
  const [showSelectorModal, setShowSelectorModal] = useState(categoriaDialogVisible);
  const selectorBackdropAnim = useRef(new Animated.Value(0)).current;
  const selectorSlideAnim = useRef(new Animated.Value(-340)).current;

  // Efecto Diálogo Principal
  useEffect(() => {
    if (visible) {
      setShowMainModal(true);
      if (!isWeb) {
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        slideAnim.setValue(-340);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showMainModal && !isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowMainModal(false);
      });
    } else {
      setShowMainModal(false);
    }
  }, [visible, isWeb]);

  // Efecto Selector de Categorías
  useEffect(() => {
    if (categoriaDialogVisible) {
      setShowSelectorModal(true);
      if (!isWeb) {
        Animated.timing(selectorBackdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }).start();

        selectorSlideAnim.setValue(-340);
        Animated.timing(selectorSlideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start();
      }
    } else if (showSelectorModal && !isWeb) {
      Animated.parallel([
        Animated.timing(selectorSlideAnim, {
          toValue: -360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(selectorBackdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowSelectorModal(false);
      });
    } else {
      setShowSelectorModal(false);
    }
  }, [categoriaDialogVisible, isWeb]);

  const handleCloseMain = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowMainModal(false);
        if (onClose) onClose();
      });
    } else {
      if (onClose) onClose();
    }
  };

  const handleCloseSelector = () => {
    if (!isWeb) {
      Animated.parallel([
        Animated.timing(selectorSlideAnim, {
          toValue: -360,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(selectorBackdropAnim, {
          toValue: 0,
          duration: 180,
          delay: 40,
          easing: Easing.in(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start(() => {
        setShowSelectorModal(false);
        if (onCloseCategoriaSelector) onCloseCategoriaSelector();
      });
    } else {
      if (onCloseCategoriaSelector) onCloseCategoriaSelector();
    }
  };

  // Render Formulario de Campos Específicos
  const renderFormFields = () => {
    return (
      <View style={styles.formContainer}>
        {/* Dropdown Selector de Categoría */}
        <Pressable
          ref={categoriaDropdownRef}
          collapsable={false}
          style={styles.selectorField}
          onPress={onOpenCategoriaSelector}
        >
          <View style={styles.selectorLeft}>
            <MaterialIcons name="category" size={18} color={primaryColor} />
            <Text
              style={[
                styles.selectorText,
                categoriaSeleccionada
                  ? styles.selectorTextActive
                  : styles.selectorTextPlaceholder,
              ]}
              numberOfLines={1}
            >
              {categoriaSeleccionada || "Selecciona categoría"}
            </Text>
          </View>
          <MaterialIcons name="keyboard-arrow-down" size={20} color="#64748B" />
        </Pressable>

        {/* Monto y Reventar si no es Extraer de Texto */}
        {categoriaSeleccionada !== "Extraer de Texto" && (
          <>
            <View
              style={[
                styles.inputContainer,
                isMontoFocused && { borderColor: primaryColor },
              ]}
            >
              <TextInput
                placeholder="Monto"
                placeholderTextColor="#94A3B8"
                value={categoriasMonto}
                onChangeText={setCategoriasMonto}
                keyboardType="number-pad"
                onFocus={() => setIsMontoFocused(true)}
                onBlur={() => setIsMontoFocused(false)}
                style={styles.standardInput}
              />
              {!!categoriasMonto && (
                <TouchableOpacity
                  onPress={() => setCategoriasMonto("")}
                  style={styles.clearButton}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="cancel" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            {useReventado && (
              <View style={styles.reventarCard}>
                <View style={styles.reventarHeader}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MaterialIcons name="stars" size={18} color={reventar ? primaryColor : "#94A3B8"} />
                    <Text style={styles.reventarTitle}>Reventar</Text>
                  </View>
                  <Switch
                    value={reventar}
                    trackColor={{ false: "#CBD5E1", true: primaryColor }}
                    thumbColor="#FFFFFF"
                    onValueChange={() => {
                      if (handleReventarChange) handleReventarChange();
                      if (setCategoriasMontoReventado) setCategoriasMontoReventado("");
                    }}
                  />
                </View>

                {reventar && (
                  <View
                    style={[
                      styles.inputContainer,
                      { marginTop: 8 },
                      isRevFocused && { borderColor: primaryColor },
                    ]}
                  >
                    <TextInput
                      placeholder="Monto Reventado"
                      placeholderTextColor="#94A3B8"
                      value={categoriasMontoReventado}
                      onChangeText={setCategoriasMontoReventado}
                      keyboardType="number-pad"
                      onFocus={() => setIsRevFocused(true)}
                      onBlur={() => setIsRevFocused(false)}
                      style={styles.standardInput}
                    />
                    {!!categoriasMontoReventado && (
                      <TouchableOpacity
                        onPress={() => setCategoriasMontoReventado("")}
                        style={styles.clearButton}
                        activeOpacity={0.7}
                      >
                        <MaterialIcons name="cancel" size={18} color="#94A3B8" />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            )}
          </>
        )}

        {/* Específico: Terminan en... */}
        {categoriaSeleccionada === "Terminan en..." && (
          <View
            style={[
              styles.inputContainer,
              isTerminaFocused && { borderColor: primaryColor },
            ]}
          >
            <TextInput
              placeholder="Número que termina en (0-9)"
              placeholderTextColor="#94A3B8"
              value={categoriasTerminaEn}
              onChangeText={(text) => setCategoriasTerminaEn(text)}
              keyboardType="number-pad"
              maxLength={1}
              onFocus={() => setIsTerminaFocused(true)}
              onBlur={() => setIsTerminaFocused(false)}
              style={[styles.standardInput, { textAlign: "center" }]}
            />
          </View>
        )}

        {/* Específico: Inician con... */}
        {categoriaSeleccionada === "Inician con..." && (
          <View
            style={[
              styles.inputContainer,
              isIniciaFocused && { borderColor: primaryColor },
            ]}
          >
            <TextInput
              placeholder="Número que inicia con (0-9)"
              placeholderTextColor="#94A3B8"
              value={categoriasInicianCon}
              onChangeText={(text) => setCategoriasInicianCon(text)}
              keyboardType="number-pad"
              maxLength={1}
              onFocus={() => setIsIniciaFocused(true)}
              onBlur={() => setIsIniciaFocused(false)}
              style={[styles.standardInput, { textAlign: "center" }]}
            />
          </View>
        )}

        {/* Específico: Desde / Hasta */}
        {categoriaSeleccionada === "Desde / Hasta" && (
          <View style={styles.rangeRow}>
            <View
              style={[
                styles.inputContainer,
                { flex: 1 },
                isDesdeFocused && { borderColor: primaryColor },
              ]}
            >
              <TextInput
                placeholder="Desde"
                placeholderTextColor="#94A3B8"
                value={categoriasDesde}
                onChangeText={(text) => setCategoriasDesde(text)}
                keyboardType="number-pad"
                maxLength={2}
                onFocus={() => setIsDesdeFocused(true)}
                onBlur={() => setIsDesdeFocused(false)}
                style={[styles.standardInput, { textAlign: "center" }]}
              />
            </View>

            <MaterialIcons
              name="arrow-forward"
              size={18}
              color="#94A3B8"
              style={{ marginHorizontal: 8 }}
            />

            <View
              style={[
                styles.inputContainer,
                { flex: 1 },
                isHastaFocused && { borderColor: primaryColor },
              ]}
            >
              <TextInput
                placeholder="Hasta"
                placeholderTextColor="#94A3B8"
                value={categoriasHasta}
                onChangeText={(text) => setCategoriasHasta(text)}
                keyboardType="number-pad"
                maxLength={2}
                onFocus={() => setIsHastaFocused(true)}
                onBlur={() => setIsHastaFocused(false)}
                style={[styles.standardInput, { textAlign: "center" }]}
              />
            </View>
          </View>
        )}

        {/* Específico: Extraer de Texto */}
        {categoriaSeleccionada === "Extraer de Texto" && (
          <View
            style={[
              styles.textAreaContainer,
              isTextoFocused && { borderColor: primaryColor },
            ]}
          >
            <TextInput
              placeholder="Pega aquí el mensaje con números y montos..."
              placeholderTextColor="#94A3B8"
              value={categoriasExtraerTexto}
              onChangeText={setCategoriasExtraerTexto}
              multiline={true}
              numberOfLines={4}
              onFocus={() => setIsTextoFocused(true)}
              onBlur={() => setIsTextoFocused(false)}
              style={styles.textAreaInput}
            />
          </View>
        )}
      </View>
    );
  };

  // Render Modal Selector de Categorías (Opciones)
  const renderSelectorOptions = () => {
    return (
      <View style={{ gap: 8, paddingVertical: 4 }}>
        {CATEGORIAS_LISTA.map((item) => {
          if (item.requiresSorteo && sorteoId === 0) return null;
          const isSelected = categoriaSeleccionada === item.id;
          const isGallo = item.id === "Gallo Tapado";

          const optionItem = (
            <Pressable
              key={item.id}
              style={[
                styles.categoriaOptionItem,
                isSelected && {
                  borderColor: primaryColor,
                  backgroundColor: `${primaryColor}10`,
                },
              ]}
              onPress={() => onSelectCategoria(item.id)}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.categoriaOptionTitle,
                    isSelected && { color: primaryColor, fontWeight: "800" },
                  ]}
                >
                  {item.label}
                </Text>
                <Text style={styles.categoriaOptionDesc}>{item.desc}</Text>
              </View>

              {isSelected && (
                <MaterialIcons name="check-circle" size={20} color={primaryColor} />
              )}
            </Pressable>
          );

          if (isGallo) {
            return (
              <View key={item.id} ref={galloTapadoOptionRef} collapsable={false}>
                {optionItem}
              </View>
            );
          }

          return optionItem;
        })}
      </View>
    );
  };

  // ==========================================
  // RENDER PANTALLAS GRANDES / WEB (Diálogos nativos)
  // ==========================================
  if (isWeb) {
    return (
      <>
        {/* Modal Principal en Escritorio */}
        <Modal
          visible={visible}
          transparent
          animationType="fade"
          onRequestClose={onClose}
        >
          <Dialog
            visible={visible}
            onDismiss={onClose}
            style={[
              styles.dialogWebBase,
              {
                position: "absolute",
                right: 0,
                top: 74,
                width: 420,
                maxHeight: height * 0.85,
                elevation: 6,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.3,
                shadowRadius: 4,
                zIndex: 99999,
              },
            ]}
          >
            <Dialog.Content>
              {/* Header Escritorio */}
              <View style={styles.webHeaderRow}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor: iconBgColor,
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                    },
                  ]}
                >
                  <MaterialIcons name="category" size={22} color={primaryColor} />
                </View>
                <Text style={styles.webTitle}>CATEGORÍAS PREDETERMINADAS</Text>
              </View>

              {/* Formulario con componentes V2 estandarizados */}
              {renderFormFields()}
            </Dialog.Content>

            <Dialog.Actions>
              <Button
                textColor="red"
                style={styles.webCancelBtn}
                onPress={onClose}
              >
                CANCELAR
              </Button>
              <Button
                textColor={primaryColor}
                style={styles.webOkBtn}
                onPress={onConfirm}
              >
                OK
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Modal>

        {/* Diálogo Selector de Categorías en Escritorio */}
        <Modal
          visible={categoriaDialogVisible}
          transparent
          animationType="fade"
          onRequestClose={onCloseCategoriaSelector}
        >
          <Dialog
            visible={categoriaDialogVisible}
            onDismiss={onCloseCategoriaSelector}
            style={[
              styles.dialogWebBase,
              {
                position: "absolute",
                right: 0,
                top: 74,
                width: 420,
                maxHeight: height * 0.85,
                elevation: 6,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.3,
                shadowRadius: 4,
                zIndex: 99999,
              },
            ]}
          >
            <Dialog.Content>
              <View style={styles.webHeaderRow}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor: iconBgColor,
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                    },
                  ]}
                >
                  <MaterialIcons name="category" size={22} color={primaryColor} />
                </View>
                <Text style={styles.webTitle}>CATEGORÍAS</Text>
              </View>

              <ScrollView
                style={{ maxHeight: height * 0.75 }}
                contentContainerStyle={{ flexGrow: 0 }}
                showsVerticalScrollIndicator={false}
              >
                {renderSelectorOptions()}
              </ScrollView>
            </Dialog.Content>

            <Dialog.Actions>
              <Button
                textColor="red"
                style={styles.webCancelBtn}
                onPress={onCloseCategoriaSelector}
              >
                CERRAR
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Modal>
      </>
    );
  }

  // ==========================================
  // RENDER PANTALLAS PEQUEÑAS / MÓVIL (Top Sheets Animados)
  // ==========================================
  return (
    <>
      {/* Modal Principal Top Sheet Móvil */}
      {showMainModal && (
        <Modal
          visible={showMainModal}
          transparent
          animationType="none"
          onRequestClose={handleCloseMain}
        >
          <View style={styles.overlayMobileContainer}>
            <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
              <Pressable style={StyleSheet.absoluteFill} onPress={handleCloseMain} />
            </Animated.View>

            <Animated.View
              style={[
                styles.modalCardMobile,
                { transform: [{ translateY: slideAnim }] },
              ]}
            >
              {/* Encabezado Móvil idéntico a Tiempos Vendidos / Pre Cargar */}
              <View style={styles.mobileHeaderRow}>
                <View style={styles.headerLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                    <MaterialIcons name="category" size={19} color={primaryColor} />
                  </View>
                  <Text style={styles.mobileTitle}>CATEGORÍAS PREDETERMINADAS</Text>
                </View>

                <TouchableOpacity
                  onPress={handleCloseMain}
                  style={styles.closeButton}
                  activeOpacity={0.7}
                  accessibilityLabel="Cerrar modal"
                >
                  <MaterialIcons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              {/* Formulario */}
              {renderFormFields()}

              {/* Botones de Acción */}
              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.closeActionButton}
                  onPress={handleCloseMain}
                  activeOpacity={0.7}
                >
                  <Text style={styles.closeActionText}>CERRAR</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.confirmActionButton,
                    { backgroundColor: primaryColor },
                  ]}
                  onPress={onConfirm}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name="check"
                    size={18}
                    color="#FFFFFF"
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.confirmActionText}>Aplicar</Text>
                </TouchableOpacity>
              </View>

              {/* Manija de arrastre al fondo en Top Sheet */}
              <View style={styles.handleBar} />
            </Animated.View>
          </View>
        </Modal>
      )}

      {/* Selector de Categorías Top Sheet Móvil */}
      {showSelectorModal && (
        <Modal
          visible={showSelectorModal}
          transparent
          animationType="none"
          onRequestClose={handleCloseSelector}
        >
          <View style={styles.overlayMobileContainer}>
            <Animated.View style={[styles.backdrop, { opacity: selectorBackdropAnim }]}>
              <Pressable style={StyleSheet.absoluteFill} onPress={handleCloseSelector} />
            </Animated.View>

            <Animated.View
              style={[
                styles.modalCardMobile,
                { transform: [{ translateY: selectorSlideAnim }] },
              ]}
            >
              <View style={styles.mobileHeaderRow}>
                <View style={styles.headerLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
                    <MaterialIcons name="category" size={19} color={primaryColor} />
                  </View>
                  <Text style={styles.mobileTitle}>CATEGORÍAS</Text>
                </View>

                <TouchableOpacity
                  onPress={handleCloseSelector}
                  style={styles.closeButton}
                  activeOpacity={0.7}
                  accessibilityLabel="Cerrar selector"
                >
                  <MaterialIcons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              <ScrollView
                style={{ maxHeight: 380 }}
                showsVerticalScrollIndicator={false}
              >
                {renderSelectorOptions()}
              </ScrollView>

              <View style={styles.handleBar} />
            </Animated.View>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // --- Estilos Base Web / Dialog ---
  dialogWebBase: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    marginHorizontal: 20,
    overflow: "hidden",
  },
  webHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  webTitle: {
    marginLeft: 8,
    fontWeight: "bold",
    color: "#000000",
    fontSize: 18,
  },
  webCancelBtn: {
    backgroundColor: "white",
    marginBottom: 6,
    borderRadius: 8,
  },
  webOkBtn: {
    backgroundColor: "white",
    marginBottom: 6,
    borderRadius: 8,
  },

  // --- Estilos Móvil / Top Sheet ---
  overlayMobileContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    justifyContent: "flex-start",
    alignItems: "center",
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
      overflow: "hidden",
    }),
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1,
    ...(Platform.OS === "web" && {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100vw",
      height: "100vh",
    }),
  },
  modalCardMobile: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#ffffff",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    paddingHorizontal: 20,
    paddingTop:
      Platform.OS === "ios"
        ? 52
        : Platform.OS === "android"
        ? (StatusBar.currentHeight || 24) + 12
        : 20,
    paddingBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 2,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginTop: 14,
    marginBottom: 4,
  },
  mobileHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mobileTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0f172a",
    letterSpacing: 0.3,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginVertical: 10,
  },

  // --- Formulario y Componentes V2 Estandarizados (Altura 40, Borde 1.5, Fondo Blanco) ---
  formContainer: {
    gap: 10,
    paddingVertical: 2,
  },
  selectorField: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
    minHeight: 40,
  },
  selectorLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  selectorText: {
    fontSize: 14,
    fontWeight: "700",
  },
  selectorTextActive: {
    color: "#0F172A",
  },
  selectorTextPlaceholder: {
    color: "#94A3B8",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    minHeight: 40,
  },
  standardInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
    paddingVertical: 0,
    backgroundColor: "transparent",
    borderWidth: 0,
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      outlineWidth: 0,
      outline: "none",
      boxShadow: "none",
      border: "none",
    }),
  },
  clearButton: {
    padding: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  rangeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  textAreaContainer: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 8,
    height: 100,
    maxHeight: 140,
  },
  textAreaInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    textAlignVertical: "top",
    backgroundColor: "transparent",
    borderWidth: 0,
    ...(Platform.OS === "web" && {
      outlineStyle: "none",
      outlineWidth: 0,
      outline: "none",
      boxShadow: "none",
      border: "none",
    }),
  },
  reventarCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
  },
  reventarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reventarTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },

  // --- Opciones de Categoría en el Selector ---
  categoriaOptionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  categoriaOptionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  categoriaOptionDesc: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },

  // --- Botones de Acción Móvil ---
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
  },
  closeActionButton: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  closeActionText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#EF4444",
  },
  confirmActionButton: {
    height: 40,
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: 8,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  confirmActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
