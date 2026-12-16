import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { DayPicker } from "react-day-picker";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "../context/ThemeContext";
import "react-day-picker/src/style.css";

const DATEPICKER_ANIM_STYLES = `
@keyframes datePickerBackdropFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes datePickerBackdropFadeOut {
  from { opacity: 1; }
  to { opacity: 0; }
}
@keyframes datePickerSheetSlideUp {
  0% { transform: translateY(100%); }
  100% { transform: translateY(0%); }
}
@keyframes datePickerSheetSlideDown {
  0% { transform: translateY(0%); }
  100% { transform: translateY(100%); }
}
`;

export default function DatePickerWeb({
  value,
  onChange,
  defaultMonth,
  style,
  label,
  isDropdown = false,
  disabled = false,
  editable = true,
  leftPosition = true,
  maxDate,
}) {
  const { theme, desktopDrawerOffset = 0 } = useTheme();
  const isDark = Boolean(theme?.isDarkMode);
  const c = theme?.colors;
  const primaryColor = theme?.primary || "#2563EB";
  const accentColor = isDark ? theme.accentText : primaryColor;
  // Usar tinte translúcido del color primario (12% opacidad) para que contraste sobre fondo blanco con cualquier tema
  const iconBgColor = isDark ? theme.accentTint : `${primaryColor}18`;
  const resolvedLabel = label !== undefined ? label : isDropdown ? "FECHA" : null;

  const [show, setShow] = useState(false);
  const [isAnimatingOut, setIsAnimatingOut] = useState(false);
  const refInput = useRef(null);
  const [calendarPos, setCalendarPos] = useState({ top: 0, left: 0 });

  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined" ? window.innerWidth <= 710 : false,
  );

  useEffect(() => {
    function handleResize() {
      if (typeof window !== "undefined") {
        setIsMobile(window.innerWidth <= 710);
      }
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleClose = () => {
    if (isMobile) {
      setIsAnimatingOut(true);
      setTimeout(() => {
        setIsAnimatingOut(false);
        setShow(false);
      }, 200);
    } else {
      setShow(false);
    }
  };

  // Detectar click fuera para cerrar calendario
  useEffect(() => {
    function handleClickOutside(event) {
      if (
        refInput.current &&
        !refInput.current.contains(event.target) &&
        !document.getElementById("calendar-portal")?.contains(event.target)
      ) {
        handleClose();
      }
    }
    if (show) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [show, isMobile]);

  // Cuando mostramos el calendario, calculamos posición para escritorio
  useEffect(() => {
    if (show && refInput.current && !isMobile) {
      const rect = refInput.current.getBoundingClientRect();
      setCalendarPos({
        top: rect.bottom + window.scrollY + 8, // 8px de separación
        left: rect.left + window.scrollX,
      });
    }
  }, [show, isMobile]);

  const handleSelectDate = (date) => {
    if (date) {
      onChange(date);
      handleClose();
    }
  };

  // Componente calendario renderizado en portal
  let calendarPortal = null;

  if (show && typeof document !== "undefined") {
    if (isMobile) {
      // --- VERSIÓN PANTALLAS PEQUEÑAS: BOTTOM SHEET ANIMADO ---
      calendarPortal = createPortal(
        <>
          <style>{DATEPICKER_ANIM_STYLES}</style>

          {/* Backdrop con desvanecimiento animado */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleClose();
            }}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              width: "100vw",
              height: "100vh",
              backgroundColor: isDark ? c.backdrop : "rgba(0, 0, 0, 0.5)",
              zIndex: 100000,
              animation: isAnimatingOut
                ? "datePickerBackdropFadeOut 200ms ease-in forwards"
                : "datePickerBackdropFadeIn 220ms ease-out forwards",
            }}
          />

          {/* Bottom Sheet Card deslizante desde abajo */}
          <div
            id="calendar-portal"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              bottom: 0,
              left: 0,
              right: 0,
              width: "100vw",
              maxWidth: 480,
              margin: "0 auto",
              backgroundColor: isDark ? c.surface : "#ffffff",
              borderTop: isDark ? `1px solid ${c.border}` : undefined,
              borderTopLeftRadius: 8,
              borderTopRightRadius: 8,
              boxShadow: "0 -4px 24px rgba(0, 0, 0, 0.2)",
              zIndex: 100001,
              padding: "12px 18px 28px 18px",
              boxSizing: "border-box",
              fontFamily:
                "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              animation: isAnimatingOut
                ? "datePickerSheetSlideDown 200ms cubic-bezier(0.4, 0, 1, 1) forwards"
                : "datePickerSheetSlideUp 300ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
            }}
          >
            {/* Barra de arrastre (Handle Bar) */}
            <div
              style={{
                width: 38,
                height: 4,
                borderRadius: 2,
                backgroundColor: isDark ? c.borderStrong : "#CBD5E1",
                margin: "0 auto 12px auto",
              }}
            />

            {/* Encabezado: Ícono temático + Título + Botón Cerrar */}
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: iconBgColor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons
                    name="event"
                    size={20}
                    color={accentColor}
                  />
                </div>
                <span
                  style={{
                    fontSize: 17,
                    fontWeight: 700,
                    color: isDark ? c.text : "#0F172A",
                    letterSpacing: 0.3,
                    fontFamily:
                      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                  }}
                >
                  FECHA
                </span>
              </div>

              <button
                onClick={handleClose}
                aria-label="Cerrar selector de fecha"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  backgroundColor: isDark ? c.surfaceSubtle : "#F1F5F9",
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <MaterialIcons name="close" size={18} color={isDark ? c.icon : "#64748B"} />
              </button>
            </div>

            {/* Separador fino */}
            <div
              style={{
                height: 1,
                backgroundColor: isDark ? c.divider : "#F1F5F9",
                margin: "8px 0 10px 0",
              }}
            />

            {/* Calendario DayPicker sincronizado con Tema y en Español */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                width: "100%",
                fontFamily:
                  "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              }}
            >
              <DayPicker
                mode="single"
                locale={es}
                navLayout="around"
                showOutsideDays
                selected={value}
                defaultMonth={defaultMonth || value}
                disabled={maxDate ? { after: maxDate } : undefined}
                onSelect={handleSelectDate}
                styles={{
                  root: {
                    fontFamily:
                      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                    ...(isDark
                      ? {
                          "--rdp-accent-color": accentColor,
                          "--rdp-today-color": accentColor,
                          color: c.text,
                        }
                      : {}),
                  },
                  month: {
                    display: "table",
                    width: "100%",
                    maxWidth: 340,
                    borderCollapse: "collapse",
                    borderSpacing: 0,
                    margin: "0 auto",
                  },
                  table: {
                    width: "100%",
                    borderCollapse: "collapse",
                  },
                  head_row: {
                    fontWeight: "600",
                    fontSize: 13,
                    color: isDark ? c.textSecondary : "#64748B",
                  },
                  head_cell: {
                    padding: "6px 0",
                    textTransform: "capitalize",
                  },
                  nav: {
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "0.25rem 0.5rem 0.6rem 0.5rem",
                  },
                  nav_button: {
                    background: isDark ? c.surfaceSubtle : "#F8FAFC",
                    border: `1px solid ${isDark ? c.border : "#E2E8F0"}`,
                    borderRadius: 8,
                    fontSize: 18,
                    cursor: "pointer",
                    color: accentColor,
                    padding: "4px 12px",
                  },
                  caption: {
                    textAlign: "center",
                    fontWeight: "700",
                    fontSize: 16,
                    color: isDark ? c.text : "#0F172A",
                    paddingBottom: "0.5rem",
                    textTransform: "capitalize",
                  },
                  day: {
                    margin: 2,
                    padding: "8px 0",
                    width: 36,
                    height: 36,
                    textAlign: "center",
                    borderRadius: "50%",
                    cursor: "pointer",
                    fontWeight: 500,
                    color: isDark ? c.text : "#1E293B",
                  },
                  day_selected: {
                    backgroundColor: isDark ? "#3A3A46" : primaryColor,
                    color: "white",
                    fontWeight: "bold",
                    borderRadius: "50%",
                    boxShadow: isDark
                      ? "0 2px 8px rgba(0, 0, 0, 0.4)"
                      : `0 2px 8px ${primaryColor}66`,
                  },
                  day_today: {
                    fontWeight: "bold",
                    color: accentColor,
                    border: `1.5px solid ${accentColor}`,
                    borderRadius: "50%",
                  },
                  day_outside: {
                    color: isDark ? "#4A4A57" : "#CBD5E1",
                  },
                }}
              />
            </div>
          </div>
        </>,
        document.body,
      );
    } else {
      // --- VERSIÓN PANTALLAS GRANDES: MISMO MODAL Y POSICIÓN QUE SELECTOR DE SORTEOS ---
      const isLeft = leftPosition !== false;
      calendarPortal = createPortal(
        <>
          {/* Overlay / Backdrop con opacidad que bloquea interacciones detrás */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleClose();
            }}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              width: "100vw",
              height: "100vh",
              backgroundColor: isDark ? c.backdrop : "rgba(0, 0, 0, 0.5)",
              zIndex: 100000,
            }}
          />

          {/* Modal Dialog estilo Sorteos */}
          <div
            id="calendar-portal"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: 74,
              ...(isLeft
                ? { left: desktopDrawerOffset, marginLeft: 20 }
                : { right: 0, marginRight: 20 }),
              width: 400,
              maxWidth: isLeft
                ? `calc(100vw - ${desktopDrawerOffset + 40}px)`
                : "calc(100vw - 40px)",
              maxHeight: "90vh",
              backgroundColor: isDark ? c.surface : "#ffffff",
              border: isDark ? `1px solid ${c.border}` : undefined,
              borderRadius: 8,
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
              zIndex: 100001,
              display: "flex",
              flexDirection: "column",
              fontFamily:
                "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              overflow: "hidden",
            }}
          >
            {/* Header idéntico a SorteoSelectorV2Modal y EdicionSelectorV2Modal */}
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "18px 20px 10px 20px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    backgroundColor: iconBgColor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons
                    name="event"
                    size={20}
                    color={accentColor}
                  />
                </div>
                <span
                  style={{
                    fontSize: 17,
                    fontWeight: 700,
                    color: isDark ? c.text : "#0F172A",
                    letterSpacing: 0.3,
                  }}
                >
                  {resolvedLabel || "FECHA"}
                </span>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar selector de fecha"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  backgroundColor: isDark ? c.surfaceSubtle : "#F1F5F9",
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <MaterialIcons
                  name="close"
                  size={18}
                  color={isDark ? c.icon : "#64748B"}
                />
              </button>
            </div>

            {/* Contenido: Calendario DayPicker */}
            <div
              style={{
                padding: "6px 20px 20px 20px",
                display: "flex",
                justifyContent: "center",
                overflowY: "auto",
              }}
            >
              <DayPicker
                mode="single"
                locale={es}
                navLayout="around"
                showOutsideDays
                selected={value}
                defaultMonth={defaultMonth || value}
                disabled={maxDate ? { after: maxDate } : undefined}
                onSelect={handleSelectDate}
                styles={{
                  root: {
                    fontFamily:
                      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                    ...(isDark
                      ? {
                          "--rdp-accent-color": accentColor,
                          "--rdp-today-color": accentColor,
                          color: c.text,
                        }
                      : {}),
                  },
                  month: {
                    display: "table",
                    width: "100%",
                    maxWidth: 340,
                    borderCollapse: "collapse",
                    borderSpacing: 0,
                    margin: "0 auto",
                  },
                  table: {
                    width: "100%",
                    borderCollapse: "collapse",
                  },
                  head_row: {
                    fontWeight: "600",
                    fontSize: 13,
                    color: isDark ? c.textSecondary : "#64748B",
                  },
                  head_cell: {
                    padding: "6px 0",
                    textTransform: "capitalize",
                  },
                  nav: {
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "0.25rem 0.5rem 0.6rem 0.5rem",
                  },
                  nav_button: {
                    background: isDark ? c.surfaceSubtle : "#F8FAFC",
                    border: `1px solid ${isDark ? c.border : "#E2E8F0"}`,
                    borderRadius: 8,
                    fontSize: 18,
                    cursor: "pointer",
                    color: accentColor,
                    padding: "4px 12px",
                  },
                  caption: {
                    textAlign: "center",
                    fontWeight: "700",
                    fontSize: 16,
                    color: isDark ? c.text : "#0F172A",
                    paddingBottom: "0.5rem",
                    textTransform: "capitalize",
                  },
                  day: {
                    margin: 2,
                    padding: "8px 0",
                    width: 36,
                    height: 36,
                    textAlign: "center",
                    borderRadius: "50%",
                    cursor: "pointer",
                    fontWeight: 500,
                    color: isDark ? c.text : "#1E293B",
                  },
                  day_selected: {
                    backgroundColor: isDark ? "#3A3A46" : primaryColor,
                    color: "white",
                    fontWeight: "bold",
                    borderRadius: "50%",
                    boxShadow: isDark
                      ? "0 2px 8px rgba(0, 0, 0, 0.4)"
                      : `0 2px 8px ${primaryColor}66`,
                  },
                  day_today: {
                    fontWeight: "bold",
                    color: accentColor,
                    border: `1.5px solid ${accentColor}`,
                    borderRadius: "50%",
                  },
                  day_outside: {
                    color: isDark ? "#4A4A57" : "#CBD5E1",
                  },
                }}
              />
            </div>
          </div>
        </>,
        document.body,
      );
    }
  }

  return (
    <>
      {isDropdown || label ? (
        <div
          ref={refInput}
          onClick={() => {
            if (!disabled && editable !== false) setShow(!show);
          }}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: isDark ? c.inputBg : "#FFFFFF",
            border: `1.5px solid ${show ? accentColor : isDark ? c.borderStrong : "#CBD5E1"}`,
            borderRadius: 8,
            padding: "0 10px",
            height: 40,
            minHeight: 40,
            boxSizing: "border-box",
            cursor: !disabled && editable !== false ? "pointer" : "default",
            userSelect: "none",
            width: "100%",
            transition: "border-color 150ms ease",
            ...style,
          }}
        >
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              minWidth: 0,
            }}
          >
            {resolvedLabel ? (
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  color: isDark ? c.textSecondary : "#64748B",
                  textTransform: "uppercase",
                  marginBottom: 1,
                  letterSpacing: 0.5,
                  lineHeight: "10px",
                  fontFamily:
                    "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                }}
              >
                {resolvedLabel}
              </span>
            ) : null}
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: isDark ? c.text : "#0F172A",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                lineHeight: "16px",
                fontFamily:
                  "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              }}
            >
              {value
                ? format(value, "EE dd/MM/yyyy", { locale: es })
                : "Seleccionar fecha"}
            </span>
          </div>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              marginLeft: 6,
            }}
          >
            <MaterialIcons
              name="event"
              size={18}
              color={show ? accentColor : isDark ? c.icon : "#64748B"}
            />
          </span>
        </div>
      ) : (
        <div
          ref={refInput}
          onClick={() => setShow(!show)}
          style={{
            padding: "8px 12px",
            fontSize: 16,
            border: `1px solid ${show ? accentColor : isDark ? c.borderStrong : "#ddd"}`,
            borderRadius: 6,
            cursor: "pointer",
            backgroundColor: isDark ? c.inputBg : "#fff",
            color: isDark ? c.text : "#333",
            minWidth: 150,
            maxWidth: 250,
            display: "flex",
            alignItems: "center",
            gap: 8,
            userSelect: "none",
            ...style,
          }}
        >
          <span
            style={{
              flex: 1,
              fontFamily:
                "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            }}
          >
            {value ? format(value, "EE dd/MM/yyyy", { locale: es }) : "Fecha"}
          </span>
          <span style={{ fontSize: 18 }}>
            <MaterialIcons
              name="event"
              size={22}
              color={accentColor}
            />
          </span>
        </div>
      )}
      {calendarPortal}
    </>
  );
}
