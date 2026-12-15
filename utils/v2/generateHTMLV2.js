import { buildTicketViewModelV2 } from "./ticketViewModelV2";

const EXTRA_TONE_COLORS = {
  revancha: "#166534",
  reventados: "#dc2626",
  mega: "#7c3aed",
  multi: "#2563eb",
};

const money = (n) => `₡${Number(n || 0).toLocaleString()}`;

/**
 * Generador HTML personalizado de tiquete de venta Sorteos v2 para Vista Previa y Compartir en WhatsApp.
 * Mantiene la estética de utils/share/generateHTML.js adaptada a TIEMPOS_V2, MONAZOS y LOTTO.
 *
 * Los datos provienen de buildTicketViewModelV2 (utils/v2/ticketViewModelV2.js), el mismo
 * modelo que usa la impresión física ESC/POS (utils/v2/escPosTicketV2.js), para que la
 * vista previa y el papel impreso muestren exactamente el mismo contenido.
 */
export const generateHTMLV2 = async (
  ticket,
  sorteoSeleccionado,
  vendedorData,
  ticketProfile = {},
  re_impresion = false,
) => {
  if (!ticket) return "<html><body>Sin datos de tiquete</body></html>";

  const model = buildTicketViewModelV2(
    ticket,
    sorteoSeleccionado,
    vendedorData,
    ticketProfile,
    re_impresion,
  );

  return renderTicketHTMLV2(model);
};

const renderSectionsHTML = (model) => {
  // Si el tiquete no trae lines detalladas pero sí trae receipt.lines[], renderizar receipt.lines[]
  if (model.rawReceiptLines) {
    return `
        <pre style="font-family: monospace; font-size: 13px; text-align: left; white-space: pre-wrap; margin: 6px 0; line-height: 1.15;">${model.rawReceiptLines.join("\n")}</pre>
      `;
  }

  return model.sections
    .map((section) => {
      const rowsHtml = section.rows
        .map((row) => {
          if (section.kind === "compact") {
            return `
                  <tr>
                    <td style="text-align: left; font-weight: bold;">${row.items.join(",&nbsp;")}</td>
                    <td style="text-align: right;">${money(row.amount)}</td>
                  </tr>
                `;
          }

          const baseRow = `
              <tr>
                <td style="text-align: left; font-weight: bold;">${row.label}</td>
                <td style="text-align: right;">${money(row.amount)}</td>
              </tr>
            `;
          const extrasRows = (row.extras || [])
            .map((ex) => {
              const color = EXTRA_TONE_COLORS[ex.tone] || "#000";
              return `
              <tr>
                <td style="text-align: left; padding-left: 10px; font-size: 13px; font-weight: bold; color: ${color};">
                  ${ex.label}
                </td>
                <td style="text-align: right; font-size: 13px; font-weight: bold; color: ${color};">
                  ${money(ex.amount)}
                </td>
              </tr>
            `;
            })
            .join("");
          return `${baseRow}${extrasRows}`;
        })
        .join("");

      return `
          <div style="width: 100%; font-family: monospace; font-size: 15px; font-weight: bold; margin-top: 6px;">${section.title}</div>
          <table style="line-height: 1.05; width: 100%; font-family: monospace; font-size: 16px; text-align: left; margin-top: 4px; margin-bottom: 6px;">
            ${rowsHtml}
          </table>
        `;
    })
    .join("");
};

/**
 * Renderiza a HTML un modelo producido por buildTicketViewModelV2.
 */
export const renderTicketHTMLV2 = (model) => {
  if (!model) return "<html><body>Sin datos de tiquete</body></html>";

  const { totals } = model;

  const rateRowsHtml = model.rates
    .map(
      (r) => `
          <tr>
            <td style="text-align: left;">${r.label}</td>
            <td style="text-align: right;">${r.value}</td>
          </tr>
        `,
    )
    .join("");

  const infoRowsHtml = model.info
    .map(
      (r) => `
          <tr>
            <td>${r.label}</td>
            <td>${r.value}</td>
          </tr>`,
    )
    .join("");

  const barcodeValue = model.barcode.value;

  return `
    <html>
      <head>
        <title>Ticket</title>
        <meta name="viewport" content="initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
        <style>
          @media print {
            @page {
              size: 58mm auto;
              margin: 0;
            }
            body { margin: 0; }
          }
          body {
            font-family: monospace;
            font-size: 12px;
            padding: 0px;
            margin: 0px;
            text-align: center;
            height: 100%;
            line-height: 0.9;
          }
          h2, h3, h4 {
            margin: 2px 0;
          }
          .divider {
            border-top: 2px dashed #000;
            margin: 6px 0;
          }
          .dividerInvisible {
            border-top: 1px dashed rgba(19, 18, 18, 0.50);
            margin: 6px 0;
          }
        </style>
      </head>
      <body style="line-height: 0.9;">
        <div class="dividerInvisible" style="height: 2px; margin-bottom: 2px;"></div>

        ${
          model.title
            ? `<h3 style="width: 100%; font-family: monospace; font-size: 18px; margin-top: 4px;">${model.title}</h3>`
            : ""
        }
        <h3 style="width: 100%; font-family: monospace; font-size: 20px; margin-top: 4px;">CODIGO # ${model.codigo}</h3>
        <div style="font-family: monospace; font-size: 13px; font-weight: bold; margin-bottom: 2px;">REF: ${model.ticketCode}</div>
        <h3 style="width: 100%; font-family: monospace; font-size: 20px; margin-top: 2px; margin-bottom: 2px;">${model.sorteoNombre}</h3>
        ${model.ediciones
          .map(
            (ed) =>
              `<div style="width: 100%; font-family: monospace; font-size: 16px; font-weight: bold; margin-top: 2px; margin-bottom: 2px; text-transform: uppercase;">${ed}</div>`,
          )
          .join("")}

        <table style="line-height: 0.95; text-align: left; font-family: monospace; font-size: 12px; margin-top: 8px; width: 100%;">
          ${infoRowsHtml}
        </table>

        <div class="divider"></div>

        ${renderSectionsHTML(model)}

        <div class="divider"></div>
        <table style="width: 100%; line-height: 1.0; font-family: monospace; font-size: 18px; font-weight: bold; margin-top: 6px;">
          ${
            model.drawsCount > 1
              ? `<tr><td style="text-align: left; font-size: 14px;">SORTEOS CUBIERTOS</td><td style="text-align: right; font-size: 14px;">x${model.drawsCount}</td></tr>`
              : ""
          }
          <tr>
            <td style="text-align: left;">TOTAL</td>
            <td style="text-align: right;">${money(totals.total)}</td>
          </tr>
          ${
            totals.freePlayApplied > 0
              ? `
              <tr>
                <td style="text-align: left; font-size: 14px;">JUGADA GRATIS</td>
                <td style="text-align: right; font-size: 14px;">-${money(totals.freePlayApplied)}</td>
              </tr>
              <tr>
                <td style="text-align: left;">A PAGAR</td>
                <td style="text-align: right;">${money(totals.cashAmount)}</td>
              </tr>
            `
              : ""
          }
        </table>

        ${
          rateRowsHtml
            ? `
            <div class="divider"></div>
            <table style="width: 100%; font-family: monospace; font-size: 14px; margin-top: 2px;">
              ${rateRowsHtml}
            </table>
          `
            : ""
        }

        ${
          model.reprint
            ? `<h3 style="width: 100%; font-family: monospace; font-size: 22px; margin-top: 8px;">RE-IMPRESION</h3>`
            : ""
        }

        ${
          model.footer
            ? `<div style="width: 100%; font-family: monospace; font-size: 13px; margin-top: 8px;">${model.footer}</div>`
            : ""
        }

        ${
          model.barcode.show
            ? `
            <div style="margin-top: 6px; width: 100%; text-align: center;">
              <div style="display: flex; justify-content: center; align-items: center; width: 100%; text-align: center;">
                <svg id="barcode" style="margin: 0 auto; display: block; max-width: 85%; height: 28px;"></svg>
              </div>
              <div style="width: 100%; text-align: center; font-family: monospace; font-size: 13px; font-weight: bold; margin-top: 3px; letter-spacing: 1px;">
                ${barcodeValue}
              </div>
            </div>
            <script>
              (function initBarcode() {
                function drawBc() {
                  try {
                    if (typeof JsBarcode === "function") {
                      JsBarcode("#barcode", "${barcodeValue}", {
                        format: "CODE128",
                        lineColor: "#000",
                        width: 1.8,
                        height: 28,
                        displayValue: false,
                        margin: 0,
                      });
                    }
                  } catch (e) {}
                }
                if (document.readyState === "complete" || document.readyState === "interactive") {
                  drawBc();
                } else {
                  document.addEventListener("DOMContentLoaded", drawBc);
                }
                setTimeout(drawBc, 250);
              })();
            </script>
          `
            : ""
        }

        <div class="dividerInvisible" style="height: 2px; margin-top: 32px;"></div>
      </body>
    </html>
  `;
};
