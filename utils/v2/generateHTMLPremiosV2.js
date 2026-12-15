import { formatHour_custom } from "../datetimeUtils";

/**
 * Generador HTML para recibo de premios V2 (tanto para reporte de premios del sorteo
 * como para el comprobante individual devuelto por POST /api/v2/games/prizes/:id/pay).
 */
export const generateHTMLPremiosV2 = async ({
  prizes = [],
  total = 0,
  sorteoNombre = "",
  resultSummary = "",
  fecha = new Date(),
  singlePaymentReceipt = null,
}) => {
  // Si viene el bloque receipt directo de POST /prizes/:id/pay, podemos mostrarlo estilizado
  if (
    singlePaymentReceipt &&
    Array.isArray(singlePaymentReceipt.lines) &&
    singlePaymentReceipt.lines.length > 0
  ) {
    return `
      <html>
        <head>
          <meta name="viewport" content="initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
          <style>
            @media print {
              @page { size: 58mm auto; margin: 0; }
            }
            html, body {
              width: 58mm;
              margin: 0;
              padding: 4px;
              font-family: monospace;
              font-size: 12px;
            }
            .dividerInvisible {
              border-top: 1px dashed rgba(19, 18, 18, 0.50);
              margin: 6px 0;
            }
          </style>
        </head>
        <body>
          <div class="dividerInvisible" style="height: 2px; margin-bottom: 4px;"></div>
          <pre style="font-family: monospace; font-size: 12px; line-height: 1.15; white-space: pre-wrap; margin: 0;">${singlePaymentReceipt.lines.join("\n")}</pre>
          <div class="dividerInvisible" style="height: 2px; margin-top: 32px;"></div>
        </body>
      </html>
    `;
  }

  const renderItems = () =>
    prizes
      .map((p) => {
        const componentsHtml = Array.isArray(p.components)
          ? p.components
              .map(
                (c) => `
              <div class="row">
                <div class="label">${c.kind || c.betType}</div>
                <div class="center">: ₡${Number(c.betAmount || 0).toLocaleString()} x ${c.multiplier || ""}</div>
                <div class="right">₡${Number(c.prizeAmount || 0).toLocaleString()}</div>
              </div>
            `,
              )
              .join("")
          : "";

        return `
          <div class="item">
            <div class="row">
              <div class="label">Ticket</div>
              <div class="center">: #${p.ticketId} (${p.ticketCode || ""})</div>
              <div class="right"></div>
            </div>
            <div class="row">
              <div class="label">Cliente</div>
              <div class="center">: ${p.clientName || "Sin Nombre"}</div>
              <div class="right"></div>
            </div>
            <div class="row">
              <div class="label">Jugada</div>
              <div class="center">: ${p.betType} [${p.selection}]</div>
              <div class="right"></div>
            </div>
            ${componentsHtml}
            <div class="row bold">
              <div class="label">PREMIO</div>
              <div class="center">: ${p.isPaid ? "(PAGADO)" : "(PEND.)"}</div>
              <div class="right">₡${Number(p.totalPrize || 0).toLocaleString()}</div>
            </div>
            <div class="divider"></div>
          </div>
        `;
      })
      .join("");

  return `
    <html>
      <head>
        <meta name="viewport" content="initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <style>
          @media print {
            @page { size: 58mm auto; margin: 0; }
          }
          html, body {
            width: 58mm;
            margin: 0;
            padding: 0;
            text-align: center;
          }
          h2, h3, h4 { margin: 2px 0; }
          .ticket { font-family: monospace; line-height: 1; }
          .item { margin-bottom: 6px; line-height: 1.05; font-size: 12px; }
          .bold { font-weight: bold; }
          .row {
            display: grid;
            grid-template-columns: 26% 48% 26%;
            column-gap: 0px;
            white-space: nowrap;
            margin: 1px 4px;
          }
          .label { text-align: left; }
          .center { text-align: left; overflow: hidden; text-overflow: ellipsis; }
          .right { text-align: right; }
          .divider { border-top: 2px dashed #000; margin: 6px 0; }
          .dividerInvisible { border-top: 1px dashed rgba(19, 18, 18, 0.50); margin: 6px 0; }
        </style>
      </head>
      <body style="line-height: 0.9;">
        <div class="ticket">
          <div class="dividerInvisible" style="height: 2px; margin-bottom: 2px;"></div>
          <h3 style="width: 100%; font-family: monospace; font-size: 20px; margin-top: 4px; text-align: center;">PREMIOS</h3>
          <h3 style="width: 100%; font-family: monospace; font-size: 18px; margin-top: 2px; text-align: center;">${sorteoNombre}</h3>
          <table style="width: 100%; line-height: 0.9; font-family: monospace; font-size: 13px; font-weight: bold; margin-top: 4px;">
            <tr>
              <td style="text-align: left;">FECHA:</td>
              <td style="text-align: right;">${formatHour_custom(fecha, "E dd/MM/yyyy")}</td>
            </tr>
            ${
              resultSummary
                ? `
                <tr>
                  <td style="text-align: left;">RESULTADO:</td>
                  <td style="text-align: right;">${resultSummary}</td>
                </tr>
              `
                : ""
            }
          </table>
          <div class="divider"></div>
          ${renderItems()}
          <table style="width: 100%; line-height: 0.9; font-family: monospace; font-size: 18px; font-weight: bold; margin-top: 8px;">
            <tr>
              <td style="text-align: left;">TOTAL PREMIOS</td>
              <td style="text-align: right;">₡${Number(total || 0).toLocaleString()}</td>
            </tr>
          </table>
          <div class="divider"></div>
          <div class="dividerInvisible" style="height: 2px; margin-top: 36px;"></div>
        </div>
      </body>
    </html>
  `;
};
