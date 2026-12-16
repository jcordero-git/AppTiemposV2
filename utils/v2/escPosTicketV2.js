import { Buffer } from "buffer";

/**
 * Renderer ESC/POS del modelo de tiquete v2 (buildTicketViewModelV2).
 *
 * Reproduce en la impresora térmica la misma estructura de la vista previa HTML
 * (generateHTMLV2) usando las técnicas de impresión de Venta v1 (printerUtils.printTicket):
 * centrado, negrita, doble ancho / doble alto y filas compactas monto-derecha.
 *
 * Soporta papel de 58mm (32 columnas) y 80mm (48 columnas) con Fuente A.
 */

// ---------------------------------------------------------------------------
// Comandos ESC/POS
// ---------------------------------------------------------------------------
const ESC = 0x1b;
const GS = 0x1d;

const CMD = {
  INIT: [ESC, 0x40],
  ALIGN_LEFT: [ESC, 0x61, 0x00],
  ALIGN_CENTER: [ESC, 0x61, 0x01],
  BOLD_ON: [ESC, 0x45, 0x01],
  BOLD_OFF: [ESC, 0x45, 0x00],
  FONT_A: [ESC, 0x4d, 0x00],
  LINE_SPACING_DEFAULT: [ESC, 0x32],
};

// ESC ! n  → bit4 = doble alto, bit5 = doble ancho
const SIZE = {
  NORMAL: 0x00,
  TALL: 0x10, // doble alto (mismas columnas, letra más grande)
  WIDE: 0x20, // doble ancho (la mitad de columnas)
  BIG: 0x30, // doble ancho + doble alto
};

/** Columnas en Fuente A según ancho de papel. */
export function getPaperColumns(printerSize) {
  const mm = parseInt(String(printerSize ?? "58").replace(/\D/g, ""), 10);
  // "80" y valores heredados como "88" → papel ancho
  return Number.isFinite(mm) && mm >= 70 ? 48 : 32;
}

// ---------------------------------------------------------------------------
// Helpers de texto
// ---------------------------------------------------------------------------

/** Normaliza a ASCII imprimible (las térmicas genéricas no soportan UTF-8). */
export function toAscii(value) {
  return String(value ?? "")
    .replace(/₡/g, "C")
    .replace(/[•·]/g, "-")
    .replace(/°/g, "")
    .replace(/×/g, "x")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’´`]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[\u00a0\u202f\u2007]/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿¡]/g, "")
    .replace(/[^\x20-\x7e\n]/g, "");
}

/** Formato de moneda sin depender de toLocaleString (Hermes/Android usa separadores no-ASCII). */
export function fmtMoney(value, symbol = "C") {
  const n = Number(value || 0);
  const neg = n < 0;
  const abs = Math.abs(n);
  const hasDecimals = Math.round(abs * 100) % 100 !== 0;
  const [intPart, decPart] = abs.toFixed(hasDecimals ? 2 : 0).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${symbol}${grouped}${decPart ? `.${decPart}` : ""}`;
}

/** Ajusta texto por palabras a un ancho de columnas (corta palabras más largas que el ancho). */
export function wrapText(text, width) {
  const out = [];
  String(text ?? "")
    .split("\n")
    .forEach((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        out.push("");
        return;
      }
      let line = "";
      words.forEach((word) => {
        let w = word;
        while (w.length > width) {
          if (line) {
            out.push(line);
            line = "";
          }
          out.push(w.slice(0, width));
          w = w.slice(width);
        }
        if (!w) return;
        if (!line) line = w;
        else if (line.length + 1 + w.length <= width) line = `${line} ${w}`;
        else {
          out.push(line);
          line = w;
        }
      });
      if (line) out.push(line);
    });
  return out;
}

/** Conserva la línea tal cual (espacios de alineación incluidos) si cabe; si no, la ajusta. */
export function fitLine(text, width) {
  const t = String(text ?? "").replace(/\s+$/, "");
  return t.length <= width ? [t] : wrapText(t, width);
}

/** Texto a la izquierda y valor a la derecha en `width` columnas (ajusta si no cabe). */
export function alignLR(left, right, width) {
  const l = String(left ?? "");
  const r = String(right ?? "");
  if (l.length + 1 + r.length <= width) {
    return [`${l}${" ".repeat(width - l.length - r.length)}${r}`];
  }
  const leftLines = wrapText(l, width);
  const last = leftLines[leftLines.length - 1] || "";
  if (last.length + 1 + r.length <= width) {
    leftLines[leftLines.length - 1] =
      `${last}${" ".repeat(width - last.length - r.length)}${r}`;
    return leftLines;
  }
  return [...leftLines, r.padStart(width, " ")];
}

/** Etiqueta con ancho fijo + valor con sangría francesa (estilo V1: "CLIENTE:   Juan"). */
function labelValue(label, value, width, labelWidth) {
  const lw = Math.max(labelWidth, label.length + 1);
  const valueWidth = Math.max(8, width - lw);
  const valueLines = wrapText(value, valueWidth);
  if (valueLines.length === 0) valueLines.push("");
  return valueLines.map((v, i) =>
    i === 0 ? `${label.padEnd(lw, " ")}${v}` : `${" ".repeat(lw)}${v}`,
  );
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------
class EscPosBuilder {
  constructor(columns) {
    this.cols = columns;
    this.parts = [];
    // Registro paralelo de lo que se imprime (para la vista previa "papel térmico")
    this.cur = { align: "left", bold: false, size: SIZE.NORMAL };
    this.preview = [];
  }

  raw(bytes) {
    this.parts.push(Buffer.from(bytes));
    return this;
  }

  style({ align = "left", bold = false, size = SIZE.NORMAL } = {}) {
    this.raw(align === "center" ? CMD.ALIGN_CENTER : CMD.ALIGN_LEFT);
    this.raw(bold ? CMD.BOLD_ON : CMD.BOLD_OFF);
    this.raw([ESC, 0x21, size | (bold ? 0x08 : 0x00)]);
    this.cur = { align, bold, size };
    return this;
  }

  /** Columnas disponibles para un tamaño de letra dado. */
  colsFor(size) {
    return size & SIZE.WIDE ? Math.floor(this.cols / 2) : this.cols;
  }

  line(text = "") {
    const ascii = toAscii(text);
    this.parts.push(Buffer.from(`${ascii}\n`, "ascii"));
    this.preview.push({ type: "text", text: ascii, ...this.cur });
    return this;
  }

  lines(arr) {
    arr.forEach((t) => this.line(t));
    return this;
  }

  /** Texto envuelto según el tamaño de letra. */
  text(text, opts = {}) {
    const size = opts.size ?? SIZE.NORMAL;
    this.style(opts);
    return this.lines(wrapText(toAscii(text), this.colsFor(size)));
  }

  divider(char = "-") {
    this.style();
    return this.line(char.repeat(this.cols));
  }

  /**
   * Imprime filas izquierda/derecha. Usa `preferredSize` si TODAS las filas caben
   * en ese tamaño; si no, cae a `fallbackSize` para mantener el bloque uniforme.
   */
  rowsLR(
    rows,
    { bold = false, preferredSize = SIZE.WIDE, fallbackSize = SIZE.TALL } = {},
  ) {
    const asciiRows = rows.map(([l, r]) => [toAscii(l), toAscii(r)]);
    const fitsPreferred = asciiRows.every(
      ([l, r]) => l.length + 1 + r.length <= this.colsFor(preferredSize),
    );
    const size = fitsPreferred ? preferredSize : fallbackSize;
    this.style({ bold, size });
    asciiRows.forEach(([l, r]) =>
      this.lines(alignLR(l, r, this.colsFor(size))),
    );
    return this;
  }

  feed(n = 1) {
    this.preview.push({ type: "feed", lines: n });
    return this.raw([ESC, 0x64, n]);
  }

  barcode128(value, { height = 60, moduleWidth = 2 } = {}) {
    const strVal = toAscii(value).trim();
    if (!strVal) return this;
    const data = Buffer.from(`{B${strVal}`, "ascii");
    if (data.length > 255) return this;
    this.raw(CMD.ALIGN_CENTER);
    this.raw([GS, 0x68, height]); // altura
    this.raw([GS, 0x77, moduleWidth]); // ancho de módulo
    this.raw([GS, 0x48, 0x02]); // HRI debajo
    this.raw([GS, 0x66, 0x00]); // HRI fuente A
    this.raw([GS, 0x6b, 0x49, data.length]);
    this.parts.push(data);
    this.preview.push({ type: "barcode", value: strVal, height, moduleWidth });
    this.parts.push(Buffer.from("\n", "ascii"));
    this.raw(CMD.ALIGN_LEFT);
    return this;
  }

  build() {
    return Buffer.concat(this.parts);
  }
}

/** Calcula el ancho de módulo ESC/POS (2..5) para que el CODE128 sea legible y no desborde. */
function computeBarcodeModuleWidth(value, isWide) {
  const strVal = toAscii(value).trim();
  const maxDots = isWide ? 520 : 340;
  const ideal = isWide ? 5 : 4;
  const estModules = 11 * strVal.length + 46;
  return Math.max(2, Math.min(ideal, Math.floor(maxDots / estModules)));
}

/** Abreviación compacta de una edición para multi-sorteo (p. ej. "Mediodía 12:55 pm" -> "12:55P"). */
function formatCompactEdition(ed) {
  const clean = toAscii(ed).trim();
  const match = clean.match(/(\d{1,2}:\d{2})\s*(am|pm|a\.m\.|p\.m\.|a|p)?/i);
  if (match) {
    const ampm = match[2] ? match[2][0].toUpperCase() : "";
    return `${match[1]}${ampm}`;
  }
  return clean.toUpperCase();
}

/** Une tokens con separador sin dejar separadores colgando al saltar de línea. */
function joinTokensToWidth(tokens, sep, width) {
  const lines = [];
  let current = "";
  tokens.forEach((rawToken) => {
    const token = toAscii(rawToken).trim();
    if (!token) return;
    if (!current) {
      current = token;
    } else if (current.length + sep.length + token.length <= width) {
      current = `${current}${sep}${token}`;
    } else {
      lines.push(current);
      current = token;
    }
  });
  if (current) lines.push(current);
  return lines.flatMap((l) => wrapText(l, width));
}

/**
 * Convierte el modelo de tiquete en un Buffer ESC/POS.
 * @param {object} model  Resultado de buildTicketViewModelV2
 * @param {{ printerSize?: string|number }} options
 */
export function buildEscPosTicketV2(model, { printerSize = "58" } = {}) {
  return composeTicket(model, printerSize).build();
}

function composeTicket(model, printerSize) {
  const cols = getPaperColumns(printerSize);
  const isWide = cols >= 48;
  const b = new EscPosBuilder(cols);

  b.raw(CMD.INIT).raw(CMD.FONT_A).raw(CMD.LINE_SPACING_DEFAULT);

  // ---------------- Encabezado (centrado y grande)
  if (model.title) {
    b.text(model.title, { align: "center", bold: true, size: SIZE.BIG });
  }
  if (model.heading) {
    b.text(model.heading, { align: "center", bold: true, size: SIZE.BIG });
  }
  if (model.codigo) {
    b.text(`CODIGO # ${model.codigo}`, {
      align: "center",
      bold: true,
      size: SIZE.BIG,
    });
  }
  if (model.ticketCode) {
    b.text(`REF: ${model.ticketCode}`, { align: "center", bold: true });
  }

  const sorteoLabel = String(model.sorteoNombre || "").trim();
  const ediciones = Array.isArray(model.ediciones) ? model.ediciones : [];
  if (ediciones.length === 1) {
    const edUpper = String(ediciones[0]).toUpperCase();
    const singleLine = sorteoLabel ? `${sorteoLabel} ${edUpper}` : edUpper;
    b.text(singleLine, {
      align: "center",
      bold: true,
      size: SIZE.TALL,
    });
  } else if (ediciones.length > 1) {
    if (sorteoLabel) {
      b.text(sorteoLabel, {
        align: "center",
        bold: true,
        size: SIZE.TALL,
      });
    }
    const compactTokens = ediciones.map(formatCompactEdition);
    b.style({ align: "center", bold: true });
    b.lines(joinTokensToWidth(compactTokens, " / ", cols));
  } else if (sorteoLabel) {
    b.text(sorteoLabel, {
      align: "center",
      bold: true,
      size: SIZE.TALL,
    });
  }

  // ---------------- Datos del vendedor / cliente
  b.style().line("");
  const formattedInfo = (model.info || []).map((r) => {
    const rawLabel = toAscii(r.label);
    const label = !isWide
      ? rawLabel.replace(/^SORTEOS \(/i, "SORTEOS(")
      : rawLabel;
    return { label, value: toAscii(r.value) };
  });
  const labelWidth =
    formattedInfo.length > 0
      ? Math.min(
          isWide ? 16 : 13,
          Math.max(...formattedInfo.map((r) => r.label.length)) + 1,
        )
      : 10;
  formattedInfo.forEach((r) => {
    b.lines(labelValue(r.label, r.value, cols, labelWidth));
  });

  b.divider();

  // ---------------- Cuerpo: Premiados o Jugadas de Venta
  if (model.rawReceiptLines) {
    b.style();
    model.rawReceiptLines.forEach((l) => b.lines(fitLine(toAscii(l), cols)));
  } else if (model.kind === "premios") {
    const prizeItems = Array.isArray(model.prizeItems) ? model.prizeItems : [];
    if (prizeItems.length === 0) {
      b.text("SIN PREMIOS REGISTRADOS", { align: "center", bold: true });
    } else {
      prizeItems.forEach((item, idx) => {
        if (idx > 0) b.divider("-");

        if (!model.isSinglePayment) {
          b.rowsLR([[`CODIGO #${item.codigo}`, item.statusLabel]], {
            bold: true,
            preferredSize: SIZE.TALL,
            fallbackSize: SIZE.NORMAL,
          });
          if (item.ticketCode) {
            b.text(`REF: ${item.ticketCode}`, { bold: true });
          }
          if (item.clientName) {
            b.lines(
              labelValue(
                "CLIENTE:",
                toAscii(item.clientName),
                cols,
                isWide ? 11 : 10,
              ),
            );
          }
        } else {
          b.text(
            item.isPaid ? "DETALLE DE PREMIO PAGADO" : "DETALLE DE PREMIO",
            { align: "center", bold: true },
          );
        }

        (item.rows || []).forEach((row) => {
          b.rowsLR([[row.label, fmtMoney(row.amount)]], {
            bold: true,
            preferredSize: SIZE.TALL,
            fallbackSize: SIZE.NORMAL,
          });
        });

        if ((item.rows || []).length > 1) {
          b.rowsLR([["SUBTOTAL PREMIO", fmtMoney(item.totalPrize)]], {
            bold: true,
            preferredSize: SIZE.NORMAL,
            fallbackSize: SIZE.NORMAL,
          });
        }
      });
    }
  } else {
    (model.sections || []).forEach((section, idx) => {
      if (idx > 0) b.style().line("");
      b.text(section.title, { align: "center", bold: true });

      if (section.kind === "compact") {
        // Igual que el preview: hasta 3 números por fila, monto a la derecha.
        // Doble ancho (como V1) si cabe todo el bloque (primero "01, 02", luego compacto
        // "01,02" como V1); si no, doble alto a ancho completo.
        const wideCols = b.colsFor(SIZE.WIDE);
        const fitsWide = (sep) =>
          section.rows.every(
            (row) =>
              toAscii(row.items.join(sep)).length +
                1 +
                fmtMoney(row.amount).length <=
              wideCols,
          );
        const sep = fitsWide(", ") ? ", " : fitsWide(",") ? "," : ", ";
        b.rowsLR(
          section.rows.map((row) => [
            row.items.join(sep),
            fmtMoney(row.amount),
          ]),
          { bold: true, preferredSize: SIZE.WIDE, fallbackSize: SIZE.TALL },
        );
        return;
      }

      // Detalle (Monazos / Lotto / Multi-X): selección + monto y extras con sangría
      section.rows.forEach((row) => {
        b.rowsLR([[row.label, fmtMoney(row.amount)]], {
          bold: true,
          preferredSize: SIZE.TALL,
          fallbackSize: SIZE.NORMAL,
        });
        (row.extras || []).forEach((ex) => {
          b.style({ bold: true });
          b.lines(
            alignLR(`  ${toAscii(ex.label).trim()}`, fmtMoney(ex.amount), cols),
          );
        });
      });
    });
  }

  b.divider();

  // ---------------- Totales
  if (model.kind === "premios") {
    const prizeItems = Array.isArray(model.prizeItems) ? model.prizeItems : [];
    if (!model.isSinglePayment && prizeItems.length > 0) {
      b.rowsLR([["TIQUETES PREMIADOS", `${prizeItems.length}`]], {
        bold: true,
        preferredSize: SIZE.NORMAL,
        fallbackSize: SIZE.NORMAL,
      });
      if (model.totals?.paid > 0) {
        b.rowsLR([["PAGADOS", fmtMoney(model.totals.paid)]], {
          bold: true,
          preferredSize: SIZE.NORMAL,
          fallbackSize: SIZE.NORMAL,
        });
      }
      if (model.totals?.pending > 0) {
        b.rowsLR([["PENDIENTES", fmtMoney(model.totals.pending)]], {
          bold: true,
          preferredSize: SIZE.NORMAL,
          fallbackSize: SIZE.NORMAL,
        });
      }
    }
    b.rowsLR([["TOTAL", fmtMoney(model.totals?.total || 0)]], {
      bold: true,
      preferredSize: SIZE.BIG,
      fallbackSize: SIZE.TALL,
    });
  } else {
    if (model.drawsCount > 1) {
      b.rowsLR([["SORTEOS CUBIERTOS", `x${model.drawsCount}`]], {
        bold: true,
        preferredSize: SIZE.NORMAL,
        fallbackSize: SIZE.NORMAL,
      });
    }
    b.rowsLR([["TOTAL", fmtMoney(model.totals.total)]], {
      bold: true,
      preferredSize: SIZE.BIG,
      fallbackSize: SIZE.TALL,
    });
    if (model.totals.freePlayApplied > 0) {
      b.rowsLR(
        [["JUGADA GRATIS", `-${fmtMoney(model.totals.freePlayApplied)}`]],
        {
          bold: true,
          preferredSize: SIZE.NORMAL,
          fallbackSize: SIZE.NORMAL,
        },
      );
      b.rowsLR([["A PAGAR", fmtMoney(model.totals.cashAmount)]], {
        bold: true,
        preferredSize: SIZE.BIG,
        fallbackSize: SIZE.TALL,
      });
    }
  }

  // ---------------- Tabla de pagos
  if (model.rates.length > 0) {
    b.divider();
    b.style();
    model.rates.forEach((r) =>
      b.lines(alignLR(toAscii(r.label), toAscii(r.value), cols)),
    );
  }

  // ---------------- Re-impresión
  if (model.reprint) {
    b.style().line("");
    b.text("RE-IMPRESION", { align: "center", bold: true, size: SIZE.BIG });
  }

  // ---------------- Pie
  if (model.footer) {
    b.style().line("");
    b.text(model.footer, { align: "center" });
  }

  // ---------------- Código de barras
  if (model.barcode?.show && model.barcode.value) {
    b.style().line("");
    b.barcode128(model.barcode.value, {
      height: isWide ? 75 : 60,
      moduleWidth: computeBarcodeModuleWidth(model.barcode.value, isWide),
    });
  }

  // Reset de estilos y avance para corte
  b.style();
  b.feed(4);

  return b;
}

const escapeHtml = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * Vista previa HTML que simula el papel térmico: reproduce línea por línea lo que
 * buildEscPosTicketV2 envía a la impresora (mismas columnas, centrado, negrita,
 * doble ancho / doble alto y código de barras) para 58mm (32 col) u 80mm (48 col).
 * La fuente se ajusta automáticamente al ancho disponible del contenedor.
 */
export function renderEscPosPreviewHTML(
  model,
  { printerSize = "58", captureForShare = false } = {},
) {
  if (!model) return "<html><body>Sin datos de tiquete</body></html>";
  const b = composeTicket(model, printerSize);
  const cols = b.cols;
  const paperMm = cols >= 48 ? 80 : 58;

  const rowsHtml = b.preview
    .map((item) => {
      if (item.type === "feed") {
        return '<div class="ln">&nbsp;</div>';
      }
      if (item.type === "barcode") {
        const v = escapeHtml(item.value);
        return `
          <div class="bc">
            <svg class="bcsvg" data-value="${v}" data-h="${item.height}" data-w="${item.moduleWidth}" style="height: ${Math.round(item.height * 0.65)}px;"></svg>
            <div class="ln b">${v}</div>
          </div>`;
      }
      const wScale = item.size & SIZE.WIDE ? 2 : 1;
      const hScale = item.size & SIZE.TALL ? 2 : 1;
      const lineCols = Math.floor(cols / wScale);
      let text = item.text;
      if (item.align === "center" && text.length < lineCols) {
        text = " ".repeat(Math.floor((lineCols - text.length) / 2)) + text;
      }
      const cls = `ln${item.bold ? " b" : ""}${hScale === 2 ? " t" : ""}`;
      const transform =
        wScale !== 1 || hScale !== 1
          ? ` style="transform: scale(${wScale}, ${hScale});"`
          : "";
      return `<div class="${cls}"><span${transform}>${escapeHtml(text) || "&nbsp;"}</span></div>`;
    })
    .join("");

  const html2canvasScript = captureForShare
    ? '<script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>'
    : "";

  const captureLogic = captureForShare
    ? `
        var captureDone = false;
        var captureRetries = 0;
        function runCapture() {
          if (captureDone) return;
          var paper = document.getElementById("paper");
          if (!paper) {
            captureDone = true;
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage("ERROR: No se encontro el ticket");
            }
            return;
          }
          if (typeof html2canvas !== "function") {
            captureRetries++;
            if (captureRetries > 40) {
              captureDone = true;
              if (window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage("ERROR: No se pudo cargar html2canvas");
              }
              return;
            }
            setTimeout(runCapture, 200);
            return;
          }
          captureDone = true;
          fit();
          barcodes();
          setTimeout(function () {
            html2canvas(paper, {
              scale: 2,
              backgroundColor: "#ffffff",
              useCORS: true,
              logging: false
            })
              .then(function (canvas) {
                if (window.ReactNativeWebView) {
                  window.ReactNativeWebView.postMessage(canvas.toDataURL("image/png"));
                }
              })
              .catch(function (err) {
                if (window.ReactNativeWebView) {
                  window.ReactNativeWebView.postMessage("ERROR: " + (err && err.message ? err.message : String(err)));
                }
              });
          }, 200);
        }
        if (document.readyState === "complete") {
          setTimeout(runCapture, 300);
        } else {
          window.addEventListener("load", function () { setTimeout(runCapture, 300); });
        }
        setTimeout(runCapture, 1500);
      `
    : `
        function postHeight() {
          var paper = document.getElementById("paper");
          var h = paper ? Math.ceil(paper.getBoundingClientRect().height) : document.documentElement.scrollHeight;
          if (!h || h <= 0) return;
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: "htmlHeight", height: h }, "*");
          }
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(String(h));
          }
        }
        fit();
        barcodes();
        postHeight();
        setTimeout(function () { fit(); barcodes(); postHeight(); }, 120);
        setTimeout(function () { fit(); barcodes(); postHeight(); }, 350);
        window.addEventListener("load", function () { fit(); barcodes(); postHeight(); });
        window.addEventListener("resize", function () { fit(); postHeight(); });
        if (typeof ResizeObserver === "function") {
          var paperEl = document.getElementById("paper");
          if (paperEl) {
            new ResizeObserver(postHeight).observe(paperEl);
          }
        }
      `;

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
    ${html2canvasScript}
    <style>
      @media print {
        @page { size: ${paperMm}mm auto; margin: 0; }
        body { width: ${paperMm}mm; margin: 0; }
      }
      html, body { margin: 0; padding: 0; background: #ffffff; overflow: hidden; }
      .paper {
        box-sizing: border-box;
        width: 100%;
        padding: 10px 6px 4px 6px;
        font-family: "Courier New", Courier, monospace;
        font-size: 11px;
        color: #111111;
        background: #ffffff;
        overflow: hidden;
      }
      .ln { white-space: pre; line-height: 1.25em; height: 1.25em; overflow: visible; }
      .ln span { display: inline-block; transform-origin: left top; }
      .ln.t { height: 2.5em; }
      .b { font-weight: bold; }
      .bc { text-align: center; margin: 4px 0; }
      .bc .ln { text-align: center; }
      .bcsvg { display: block; margin: 0 auto; max-width: 92%; height: auto; }
      #measure { position: absolute; visibility: hidden; pointer-events: none; white-space: pre; font-family: "Courier New", Courier, monospace; font-size: 100px; }
    </style>
  </head>
  <body>
    <div class="paper" id="paper">${rowsHtml}</div>
    <span id="measure">${"M".repeat(cols)}</span>
    <script>
      (function () {
        function fit() {
          var paper = document.getElementById("paper");
          var m = document.getElementById("measure");
          if (!paper || !m) return;
          var style = window.getComputedStyle(paper);
          var avail = paper.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          var w = m.getBoundingClientRect().width;
          if (avail > 0 && w > 0) {
            paper.style.fontSize = (100 * avail / w).toFixed(3) + "px";
          }
        }
        function barcodes() {
          if (typeof JsBarcode !== "function") return;
          var list = document.querySelectorAll(".bcsvg");
          for (var i = 0; i < list.length; i++) {
            try {
              var mw = parseFloat(list[i].getAttribute("data-w") || "4");
              var h = parseInt(list[i].getAttribute("data-h") || "60", 10);
              JsBarcode(list[i], list[i].getAttribute("data-value"), {
                format: "CODE128", lineColor: "#000",
                width: Math.max(1.8, mw * 0.72),
                height: Math.round(h * 0.65),
                displayValue: false, margin: 0
              });
            } catch (e) {}
          }
        }
        ${captureLogic}
      })();
    </script>
  </body>
</html>`;
}

/**
 * Ajusta tipografía y códigos de barras cuando el HTML de renderEscPosPreviewHTML
 * se inserta en un DOM existente via innerHTML (p. ej. compartir imagen en Web).
 */
export function hydrateEscPosPreviewDOM(root, JsBarcodeLib) {
  if (!root || typeof window === "undefined") return;
  const paper = root.querySelector("#paper");
  const measure = root.querySelector("#measure");
  if (paper && measure) {
    const style = window.getComputedStyle(paper);
    const avail =
      paper.clientWidth -
      parseFloat(style.paddingLeft || "0") -
      parseFloat(style.paddingRight || "0");
    const w = measure.getBoundingClientRect().width;
    if (avail > 0 && w > 0) {
      paper.style.fontSize = `${((100 * avail) / w).toFixed(3)}px`;
    }
    measure.remove();
  }
  if (typeof JsBarcodeLib === "function") {
    root.querySelectorAll(".bcsvg").forEach((svg) => {
      try {
        const val = svg.getAttribute("data-value");
        const h = parseInt(svg.getAttribute("data-h") || "60", 10);
        const mw = parseFloat(svg.getAttribute("data-w") || "4");
        if (val) {
          JsBarcodeLib(svg, val, {
            format: "CODE128",
            lineColor: "#000",
            width: Math.max(1.8, mw * 0.72),
            height: Math.round(h * 0.65),
            displayValue: false,
            margin: 0,
          });
        }
      } catch (_e) {
        // ignore
      }
    });
  }
}

/**
 * Renderiza líneas de texto plano (p. ej. receipt.lines[] sin tiquete estructurado),
 * ajustadas al ancho del papel.
 */
export function buildEscPosPlainLines(
  lines,
  { printerSize = "58", reprint = false, barcode = null } = {},
) {
  const cols = getPaperColumns(printerSize);
  const isWide = cols >= 48;
  const b = new EscPosBuilder(cols);
  b.raw(CMD.INIT).raw(CMD.FONT_A).raw(CMD.LINE_SPACING_DEFAULT);
  if (reprint) {
    b.text("RE-IMPRESION", { align: "center", bold: true, size: SIZE.BIG });
  }
  b.style();
  (lines || []).forEach((l) => b.lines(fitLine(toAscii(l), cols)));
  if (barcode) {
    b.line("");
    b.barcode128(barcode, {
      height: isWide ? 75 : 60,
      moduleWidth: computeBarcodeModuleWidth(barcode, isWide),
    });
  }
  b.style();
  b.feed(4);
  return b.build();
}
