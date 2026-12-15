import React, { useState } from "react";
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";

export default function TablaRestricciones({ data = [], useReventado = false }) {
  const { theme } = useTheme();
  const primaryColor = theme?.primary || "#2563EB";
  const headerBgColor = theme?.secondary || "#F8FAFC";
  const headerTextColor = theme?.isDarkSecondary ? "#ffffff" : "#334155";
  const headerBorderColor = theme?.isDarkSecondary
    ? "rgba(255, 255, 255, 0.12)"
    : "#E2E8F0";

  // Componente interno para mostrar el ícono de alcance con tooltip o etiqueta
  const ScopeBadgeWithTooltip = ({ scope }) => {
    const [hovered, setHovered] = useState(false);

    let iconName = "public";
    let tooltipText = "Global";
    let badgeBg = "#EFF6FF";
    let badgeColor = "#2563EB";

    switch (String(scope || "").toLowerCase()) {
      case "global":
        iconName = "public";
        tooltipText = "Global";
        badgeBg = "#EFF6FF";
        badgeColor = "#2563EB";
        break;
      case "group":
      case "grupal":
        iconName = "group";
        tooltipText = "Grupal";
        badgeBg = "#F3E8FF";
        badgeColor = "#7E22CE";
        break;
      case "user":
      case "usuario":
      case "individual":
      case "individuo":
        iconName = "person";
        tooltipText = "Individual";
        badgeBg = "#ECFDF5";
        badgeColor = "#059669";
        break;
      default:
        iconName = "info-outline";
        tooltipText = scope || "General";
        badgeBg = "#F1F5F9";
        badgeColor = "#475569";
    }

    return (
      <View style={styles.scopeWrapper}>
        <Pressable
          style={[styles.scopeBadge, { backgroundColor: badgeBg }]}
          onHoverIn={() => Platform.OS === "web" && setHovered(true)}
          onHoverOut={() => Platform.OS === "web" && setHovered(false)}
          onPressIn={() => Platform.OS !== "web" && setHovered(true)}
          onPressOut={() => Platform.OS !== "web" && setHovered(false)}
        >
          <MaterialIcons name={iconName} size={15} color={badgeColor} />
          <Text style={[styles.scopeBadgeText, { color: badgeColor }]}>
            {tooltipText}
          </Text>
        </Pressable>
        {hovered && (
          <View
            style={[styles.tooltip, { backgroundColor: primaryColor }]}
            pointerEvents="none"
          >
            <Text style={styles.tooltipText}>{tooltipText}</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.tableCard}>
      {/* Header Fijo con colores dinámicos acorde al tema seleccionado */}
      <View
        style={[
          styles.tableHeaderRow,
          {
            backgroundColor: headerBgColor,
            borderBottomColor: headerBorderColor,
          },
        ]}
      >
        <View style={styles.colNumero}>
          <Text style={[styles.tableHeaderText, { color: headerTextColor }]}>
            Nº
          </Text>
        </View>

        <View style={styles.colNormal}>
          <Text style={[styles.tableHeaderText, { color: headerTextColor }]}>
            NORMAL
          </Text>
        </View>

        {useReventado && (
          <View style={styles.colReventado}>
            <Text style={[styles.tableHeaderText, { color: headerTextColor }]}>
              REVENTADO
            </Text>
          </View>
        )}

        <View style={styles.colScope}>
          <Text style={[styles.tableHeaderText, { color: headerTextColor }]}>
            ALCANCE
          </Text>
        </View>
      </View>

      {/* Filas */}
      <ScrollView
        style={styles.tableBody}
        showsVerticalScrollIndicator={true}
        nestedScrollEnabled={true}
      >
        {data.map((item, index) => {
          const isAlt = index % 2 !== 0;
          const numDisplay = String(item.numero || "").padStart(2, "0");
          const montoNum = Number(item.monto || 0);
          const revMontoNum = item.rev_monto ? Number(item.rev_monto) : null;

          return (
            <View
              key={item.id || `${item.numero}-${index}`}
              style={[styles.tableRow, isAlt && styles.tableRowAlt]}
            >
              {/* Columna Nº */}
              <View style={styles.colNumero}>
                <View style={styles.numeroBadge}>
                  <Text style={styles.numeroBadgeText}>{numDisplay}</Text>
                </View>
              </View>

              {/* Columna Normal */}
              <View style={styles.colNormal}>
                <Text style={styles.cellNormalText}>
                  ₡{montoNum.toLocaleString()}
                </Text>
              </View>

              {/* Columna Reventado */}
              {useReventado && (
                <View style={styles.colReventado}>
                  {revMontoNum !== null && revMontoNum > 0 ? (
                    <View style={styles.pillReventado}>
                      <Text style={styles.pillReventadoText}>
                        ₡{revMontoNum.toLocaleString()}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.cellEmptyText}>-</Text>
                  )}
                </View>
              )}

              {/* Columna Alcance */}
              <View style={styles.colScope}>
                <ScopeBadgeWithTooltip scope={item.scope} />
              </View>
            </View>
          );
        })}

        {data.length === 0 && (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="check-circle" size={38} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>Sin restricciones</Text>
            <Text style={styles.emptySubtitle}>
              No hay números restringidos con este criterio
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tableCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    flex: 1,
    maxHeight: 380,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  tableBody: {
    flex: 1,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingVertical: 6,
    paddingHorizontal: 8,
    minHeight: 44,
    backgroundColor: "#ffffff",
  },
  tableRowAlt: {
    backgroundColor: "#FAFAFA",
  },
  colNumero: {
    width: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  colNormal: {
    flex: 1.1,
    alignItems: "flex-end",
    paddingRight: 8,
  },
  colReventado: {
    flex: 1.2,
    alignItems: "flex-end",
    paddingRight: 8,
  },
  colScope: {
    width: 82,
    alignItems: "center",
    justifyContent: "center",
  },
  numeroBadge: {
    width: 32,
    height: 30,
    borderRadius: 7,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
    elevation: 1,
  },
  numeroBadgeText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
    textAlign: "center",
  },
  cellNormalText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  pillReventado: {
    backgroundColor: "#E6F4EA",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  pillReventadoText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1B8755",
  },
  cellEmptyText: {
    fontSize: 13,
    color: "#94A3B8",
    fontWeight: "500",
  },
  scopeWrapper: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  scopeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  scopeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  tooltip: {
    position: "absolute",
    top: -26,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    zIndex: 999,
    minWidth: 60,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  tooltipText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  emptyContainer: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
    textAlign: "center",
  },
});
