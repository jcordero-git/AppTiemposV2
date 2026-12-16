import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Platform, ScrollView } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";

function formatDrawShort(draw, idx) {
  if (!draw) return `#${idx + 1}`;
  if (draw.label) {
    const trimmed = draw.label.trim();
    const parts = trimmed.split(/\s+/);
    // Si tiene un nombre como "Mañana", "Tarde", "Noche", preferirlo
    if (parts.length > 0 && isNaN(Number(parts[0]))) {
      return parts[0];
    }
    return trimmed;
  }
  if (draw.closesAt) {
    const d = new Date(draw.closesAt);
    if (!Number.isNaN(d.getTime())) {
      let hours = d.getHours();
      const minutes = d.getMinutes().toString().padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      hours = hours % 12 || 12;
      return `${hours}:${minutes}${ampm}`;
    }
  }
  return draw.drawDay || `#${idx + 1}`;
}

/**
 * Barra de selección de sorteos (Multi-Draw §5.4).
 * Permite seleccionar cualquier combinación de sorteos abiertos, incluyendo no consecutivos.
 */
export default function MultiDrawSelectorBar({
  selectedSorteo,
  openDraws = [],
  selectedDrawIds = [],
  onSelectDrawIds,
  onOpenDrawModal,
  primaryColor = "#1B8755",
}) {
  const { theme } = useTheme();
  const styles = useThemedStyles(baseStyles);

  if (!selectedSorteo?.multiDraw?.enabled) return null;

  const maxAllowed = Math.min(
    Number(selectedSorteo.multiDraw.maxDraws) || 1,
    openDraws.length,
  );
  if (maxAllowed <= 1) return null;

  const handleToggleDraw = (drawId) => {
    if (!onSelectDrawIds) return;
    const isSelected = selectedDrawIds.includes(drawId);

    if (isSelected) {
      if (selectedDrawIds.length > 1) {
        onSelectDrawIds(selectedDrawIds.filter((id) => id !== drawId));
      }
    } else {
      if (selectedDrawIds.length < maxAllowed) {
        onSelectDrawIds([...selectedDrawIds, drawId]);
      }
    }
  };

  const handleSelectOnlyDraw = (drawId) => {
    if (!onSelectDrawIds) return;
    onSelectDrawIds([drawId]);
  };

  const visibleDraws = openDraws.slice(0, 4);

  return (
    <View style={styles.barContainer}>
      <View style={styles.leftLabelWrap}>
        <MaterialIcons
          name="dynamic-feed"
          size={14}
          color={theme.isDarkMode ? theme.colors.icon : "#64748B"}
        />
        <Text style={styles.barLabel}>EDICIONES:</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillsRow}
      >
        {visibleDraws.map((draw, idx) => {
          const isSelected = selectedDrawIds.includes(draw.id);
          return (
            <TouchableOpacity
              key={draw.id}
              activeOpacity={0.75}
              onPress={() => handleToggleDraw(draw.id)}
              onLongPress={() => handleSelectOnlyDraw(draw.id)}
              style={[
                styles.drawPill,
                isSelected && {
                  backgroundColor: theme.isDarkMode ? "#2E2E38" : primaryColor,
                  borderColor: theme.isDarkMode ? "#525262" : primaryColor,
                },
              ]}
            >
              {isSelected && (
                <MaterialIcons name="check" size={12} color="#FFFFFF" />
              )}
              <Text
                style={[
                  styles.drawPillText,
                  isSelected && styles.drawPillTextActive,
                ]}
                numberOfLines={1}
              >
                {formatDrawShort(draw, idx)}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onOpenDrawModal}
          style={[
            styles.drawPill,
            styles.calendarPill,
            selectedDrawIds.length > 1 && {
              backgroundColor: theme.isDarkMode
                ? theme.accentTint
                : `${primaryColor}15`,
              borderColor: theme.isDarkMode
                ? theme.colors.borderStrong
                : primaryColor,
            },
          ]}
        >
          <MaterialIcons
            name="date-range"
            size={13}
            color={
              selectedDrawIds.length > 1
                ? theme.isDarkMode
                  ? theme.accentText
                  : primaryColor
                : theme.isDarkMode
                  ? theme.colors.icon
                  : "#475569"
            }
          />
          <Text
            style={[
              styles.drawPillText,
              selectedDrawIds.length > 1 && {
                color: theme.isDarkMode ? theme.accentText : primaryColor,
              },
            ]}
          >
            {selectedDrawIds.length}/{maxAllowed}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  barContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8,
  },
  leftLabelWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  barLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.4,
  },
  pillsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  drawPill: {
    minWidth: 36,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 3,
    ...(Platform.OS === "web" ? { cursor: "pointer" } : {}),
  },
  calendarPill: {
    paddingHorizontal: 7,
  },
  drawPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  drawPillTextActive: {
    color: "#FFFFFF",
  },
});
