/* global setTimeout */
import { Platform } from "react-native";
import PrinterUtils from "../print/printerUtils";
import { buildTicketViewModelV2 } from "./ticketViewModelV2";
import { buildEscPosTicketV2, buildEscPosPlainLines } from "./escPosTicketV2";

/**
 * Construye líneas de recibo de respaldo para impresión ESC/POS cuando el backend
 * no proporciona receipt.lines[]
 */
export function buildTicketReceiptLines(ticket, ticketProfile = {}) {
  if (!ticket) return [];
  const lines = [];

  const ticketTitle = ticketProfile?.ticketTitle || "";
  if (ticketTitle) lines.push(ticketTitle);

  const codigo = ticket.id || "";
  lines.push(`CODIGO # ${String(codigo).padStart(2, "0")}`);
  const ticketCode = ticket.code || `${codigo}`;
  if (ticketCode) lines.push(`REF: ${ticketCode}`);

  const sorteoNombre =
    ticket.sorteo?.name || `Sorteo #${ticket.sorteoId || ""}`;
  lines.push(sorteoNombre);

  const edition =
    ticket.edition || ticket.drawLabel || ticket.draw?.label || "";
  if (edition) lines.push(String(edition).toUpperCase());

  lines.push("--------------------------------");
  const vendedor = ticketProfile?.sellerName || ticket.vendedor?.name || "";
  const codVendedor = ticket.vendedor?.userCode || "";
  lines.push(`VENDEDOR: ${vendedor}${codVendedor ? ` - ${codVendedor}` : ""}`);
  lines.push(`TEL.: ${ticketProfile?.phoneNumber || "N/A"}`);
  lines.push(`CLIENTE: ${ticket.clientName || "Sin Nombre"}`);

  const coveredDraws = Array.isArray(ticket.coveredDraws)
    ? ticket.coveredDraws
    : [];
  const drawIds = Array.isArray(ticket.drawIds)
    ? ticket.drawIds
    : Array.isArray(ticket.coveredDrawIds)
      ? ticket.coveredDrawIds
      : coveredDraws.map((d) => d.id);
  const drawsCount = Math.max(1, drawIds.length);
  if (drawsCount > 1) {
    lines.push(`SORTEOS (${drawsCount}x)`);
  }

  lines.push("--------------------------------");
  const ticketLines = Array.isArray(ticket.lines)
    ? ticket.lines
    : Array.isArray(ticket.plays)
      ? ticket.plays
      : [];

  ticketLines.forEach((l) => {
    const bt = l.betType || "JUGADA";
    const rawSel = l.selection;
    let selStr = "";
    if (Array.isArray(rawSel)) {
      selStr = rawSel.join("-");
    } else {
      selStr = String(rawSel ?? "");
    }
    const amt = Number(l.amount || 0);
    lines.push(
      `${bt.padEnd(10, " ")} ${selStr.padEnd(8, " ")} C${amt.toLocaleString()}`,
    );

    if (Number(l.reventadosAmount) > 0) {
      lines.push(
        `  + REVENTADOS: C${Number(l.reventadosAmount).toLocaleString()}`,
      );
    }
    if (Number(l.megaAmount) > 0) {
      lines.push(`  + MEGA: C${Number(l.megaAmount).toLocaleString()}`);
    }
    if (Number(l.multiplierAmount) > 0 || l.multiplier) {
      lines.push(`  + MULTI-X`);
    }
    if (l.revancha) {
      lines.push(
        `  + REVANCHA: C${Number(l.revanchaAmount || 400).toLocaleString()}`,
      );
    }
  });

  lines.push("--------------------------------");
  const total = Number(ticket.totals?.amount ?? 0);
  lines.push(`TOTAL: C${total.toLocaleString()}`);

  const freePlay = Number(ticket.totals?.freePlayApplied ?? 0);
  if (freePlay > 0) {
    lines.push(`JUGADA GRATIS: -C${freePlay.toLocaleString()}`);
    const aPagar = Number(ticket.totals?.cashAmount ?? total);
    lines.push(`A PAGAR: C${aPagar.toLocaleString()}`);
  }

  if (ticketProfile?.ticketFooter) {
    lines.push("--------------------------------");
    lines.push(ticketProfile.ticketFooter);
  }

  return lines;
}

/**
 * Envía el tiquete a la impresora Bluetooth ESC/POS.
 *
 * Prioridad de fuente:
 *  1. `ticket` (+ `sorteo`, `vendedorData`): se construye el mismo modelo que usa la vista
 *     previa HTML (buildTicketViewModelV2) y se renderiza con formato ESC/POS (centrado,
 *     negrita, doble ancho/alto, filas compactas) adaptado al ancho de papel (58mm / 80mm).
 *  2. `receipt.lines[]` del backend como texto plano (p. ej. reporte de premios sin tiquete).
 */
export async function printReceiptV2BLE({
  model: prebuiltModel = null,
  receipt,
  ticket,
  sorteo = null,
  vendedorData = null,
  ticketProfile,
  esReimpresion = false,
  onError = null,
}) {
  if (Platform.OS === "web") {
    return false;
  }

  const printerSize = ticketProfile?.printerSize || "58";
  let finalBuffer = null;

  if (prebuiltModel) {
    finalBuffer = buildEscPosTicketV2(prebuiltModel, { printerSize });
  }

  const hasStructuredTicket =
    !finalBuffer &&
    ticket &&
    ((Array.isArray(ticket.lines) && ticket.lines.length > 0) ||
      (Array.isArray(ticket.plays) && ticket.plays.length > 0));

  if (hasStructuredTicket) {
    const model = buildTicketViewModelV2(
      { ...ticket, receipt: ticket.receipt || receipt || null },
      sorteo || ticket.sorteo || null,
      vendedorData,
      ticketProfile,
      esReimpresion,
    );
    if (model) {
      finalBuffer = buildEscPosTicketV2(model, { printerSize });
    }
  }

  if (!finalBuffer) {
    let linesToPrint =
      receipt && Array.isArray(receipt.lines) && receipt.lines.length > 0
        ? receipt.lines
        : null;

    if (!linesToPrint && ticket) {
      linesToPrint = buildTicketReceiptLines(ticket, ticketProfile);
    }

    if (!linesToPrint || linesToPrint.length === 0) {
      if (onError) onError("El recibo no contiene líneas para imprimir.");
      return false;
    }

    // En 2026-10 r2, receipt.barcode es null cuando ticketProfile.printBarCode === false
    const hasCodigo =
      ticket?.id !== "" && ticket?.id !== null && ticket?.id !== undefined;
    const barcodeFromCodigo = hasCodigo
      ? String(ticket.id).padStart(3, "0")
      : null;
    const barcodeVal =
      ticketProfile?.printBarCode !== false
        ? barcodeFromCodigo || receipt?.barcode || ticket?.code || null
        : null;

    finalBuffer = buildEscPosPlainLines(linesToPrint, {
      printerSize,
      reprint: esReimpresion,
      barcode: barcodeVal ? String(barcodeVal) : null,
    });
  }

  const mac = ticketProfile?.lastPrinterMacAddress;
  if (!mac) {
    if (onError) {
      onError("Impresora no configurada. Empareje desde Configuración.");
    }
    return false;
  }

  try {
    let connected = await PrinterUtils.connectToDevice(mac);
    if (!connected) {
      const dispositivos = [];
      await new Promise((resolve) => {
        PrinterUtils.scanDevices((device) => {
          dispositivos.push(device);
          if (device.id === mac) {
            resolve();
          }
        });
        setTimeout(resolve, 6000);
      });
      const found = dispositivos.find((d) => d.id === mac);
      if (!found) {
        if (onError) {
          onError("Impresora no encontrada. Verifique que esté encendida.");
        }
        return false;
      }
      connected = await PrinterUtils.connectToDevice(found.id);
      if (!connected) {
        if (onError) {
          onError("No fue posible conectar con la impresora Bluetooth.");
        }
        return false;
      }
    }

    await PrinterUtils.safePrint(finalBuffer);
    await PrinterUtils.disconnect();
    return true;
  } catch (err) {
    console.error("Error en printReceiptV2BLE:", err);
    try {
      await PrinterUtils.disconnect();
    } catch (_e) {
      // ignore
    }
    if (onError) {
      onError("Hubo un error al imprimir. Revise la impresora Bluetooth.");
    }
    return false;
  }
}
