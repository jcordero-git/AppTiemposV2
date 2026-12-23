import test from "node:test";
import assert from "node:assert/strict";
import {
  parseScreenTextToTiemposV2,
  parseAmountToken,
} from "../utils/v2/screenBetParserV2.js";

test("parseAmountToken normaliza monedas, miles y sufijos k/mil", () => {
  assert.equal(parseAmountToken("500"), 500);
  assert.equal(parseAmountToken("₡1,000"), 1000);
  assert.equal(parseAmountToken("$2.500"), 2500);
  assert.equal(parseAmountToken("1k"), 1000);
  assert.equal(parseAmountToken("1.5k"), 1500);
  assert.equal(parseAmountToken("2mil"), 2000);
  assert.equal(parseAmountToken("2 mil"), 2000);
  assert.equal(parseAmountToken("10"), null);
});

test("parsea pares simples numero-monto con varios separadores", () => {
  const text = [
    "45 - 1000",
    "08 500",
    "5 = 1500",
    "99 x 2000",
    "12: ₡1,000",
    "00 de 500",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 6);
  assert.deepEqual(
    res.plays.map((p) => [p.selection, p.amount, p.betType]),
    [
      ["45", 1000, "EXACTO"],
      ["08", 500, "EXACTO"],
      ["05", 1500, "EXACTO"],
      ["99", 2000, "EXACTO"],
      ["12", 1000, "EXACTO"],
      ["00", 500, "EXACTO"],
    ],
  );
  assert.equal(res.computedTotal, 6500);
});

test("parsea formato monto-primero ('1000 al 45' y multiples numeros)", () => {
  const text = [
    "1000 al 45",
    "₡500 al 8",
    "500 a los 12, 34 y 56",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 5);
  assert.deepEqual(
    res.plays.map((p) => [p.selection, p.amount]),
    [
      ["45", 1000],
      ["08", 500],
      ["12", 500],
      ["34", 500],
      ["56", 500],
    ],
  );
});

test("parsea multiples numeros con un solo monto y c/u", () => {
  const res = parseScreenTextToTiemposV2("12, 34, 89 de 500 c/u\n01-02-03 x 1000");
  assert.equal(res.plays.length, 6);
  assert.deepEqual(
    res.plays.map((p) => [p.selection, p.amount]),
    [
      ["12", 500],
      ["34", 500],
      ["89", 500],
      ["01", 1000],
      ["02", 1000],
      ["03", 1000],
    ],
  );
});

test("parsea bloque con encabezado de monto ('De 500:')", () => {
  const text = [
    "De 500:",
    "05",
    "23",
    "45, 67",
    "Total: 2000",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 4);
  assert.equal(res.detectedTotalHint, 2000);
  assert.equal(res.computedTotal, 2000);
  assert.deepEqual(
    res.plays.map((p) => p.selection),
    ["05", "23", "45", "67"],
  );
});

test("parsea Reventados en sus variantes reales (rev, reventado, barra / y sin monto)", () => {
  const text = [
    "45 1000 rev 500",
    "12 - 1000 y 500 reventado",
    "23 500/500",
    "09 1000 con reventado",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 4);
  assert.equal(res.plays[0].amount, 1000);
  assert.equal(res.plays[0].reventadosAmount, 500);
  assert.equal(res.plays[1].reventadosAmount, 500);
  assert.equal(res.plays[2].amount, 500);
  assert.equal(res.plays[2].reventadosAmount, 500);
  assert.equal(res.plays[3].amount, 1000);
  assert.equal(res.plays[3].reventadosAmount, 1000);
  assert.equal(res.plays[3].confidence, "medium");
});

test("parsea Mega, Mega con otro numero y Multi-X", () => {
  const text = [
    "45 1000 rev 500 mega 500",
    "18 1000 rev 500 mega 500 #77",
    "33 1000 multix",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 3);
  assert.equal(res.plays[0].megaAmount, 500);
  assert.equal(res.plays[0].megaSelection, null);
  assert.equal(res.plays[1].megaAmount, 500);
  assert.equal(res.plays[1].megaSelection, "77");
  assert.equal(res.plays[2].multiplier, true);
});

test("parsea Reversible explicito y marca ambiguedad en '45 rev 1000'", () => {
  const text = [
    "45 reversible 1000",
    "12 volteado 500",
    "23 rev 1000",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 3);
  assert.equal(res.plays[0].betType, "REVERSIBLE");
  assert.equal(res.plays[0].confidence, "high");
  assert.equal(res.plays[1].betType, "REVERSIBLE");
  assert.equal(res.plays[2].betType, "REVERSIBLE");
  assert.equal(res.plays[2].confidence, "medium");
  assert.ok(res.plays[2].warnings.length > 0);
});

test("parsea Primero y Terminacion (1 digito)", () => {
  const text = [
    "primero 5 1000",
    "1ro 9 - 500",
    "terminacion 7 500",
    "term 3 1000",
  ].join("\n");

  const res = parseScreenTextToTiemposV2(text);
  assert.equal(res.plays.length, 4);
  assert.deepEqual(
    res.plays.map((p) => [p.betType, p.selection, p.amount]),
    [
      ["PRIMERO", "5", 1000],
      ["PRIMERO", "9", 500],
      ["TERMINACION", "7", 500],
      ["TERMINACION", "3", 1000],
    ],
  );
});

test("filtra ruido de WhatsApp (timestamps, telefonos, fechas, chrome UI)", () => {
  const text = [
    "Hoy",
    "En línea",
    "+506 8888-9999",
    "22/12/2026",
    "Hola mae me apunta estos porfa 10:42 a. m.",
    "45 - 1000 10:42 a. m.",
    "07 - 500 [22/12, 10:43]",
    "Total: 1500",
    "Escribe un mensaje",
  ].join("\n");

  const res = parseScreenTextToTiemposV2({
    source: "accessibility",
    contactHint: "Carlos Perez",
    rawText: text,
  });

  assert.equal(res.plays.length, 2);
  assert.equal(res.contactHint, "Carlos Perez");
  assert.equal(res.detectedTotalHint, 1500);
  assert.equal(res.computedTotal, 1500);
});

test("corrige errores tipicos de OCR solo cuando source === 'ocr'", () => {
  const ocrText = [
    "O5 - 1OOO",
    "45 - 5OO rev 5OO",
    "l2 - 1.OOO",
  ].join("\n");

  const res = parseScreenTextToTiemposV2({
    source: "ocr",
    rawText: ocrText,
  });

  assert.equal(res.plays.length, 3);
  assert.deepEqual(
    res.plays.map((p) => [p.selection, p.amount, p.reventadosAmount]),
    [
      ["05", 1000, 0],
      ["45", 500, 500],
      ["12", 1000, 0],
    ],
  );
});

test("marca warnings si el monto viola minBet/step del sorteo", () => {
  const res = parseScreenTextToTiemposV2("45 - 150", {
    minBet: 100,
    maxBet: 50000,
    step: 100,
  });
  assert.equal(res.plays.length, 1);
  assert.equal(res.plays[0].confidence, "medium");
  assert.ok(res.plays[0].warnings.some((w) => w.includes("múltiplo")));
});

test("parsea frases coloquiales reales de WhatsApp OCR ('Dame 1000 del 67 y 45 8:45 PM')", () => {
  const ocrDump = [
    "8:46 52",
    "Personal notes",
    "Jose Luis Cordero (You)",
    "4:13 PM V",
    "Today",
    "appt-v4.2.9.apk",
    "34 MB APK",
    "8:43 PM",
    "Dame 1000 del 67 y 45 8:45 PM",
    "Hola me apunta 500 de los 08, 19 porfa 8:46 PM",
    "Message",
  ].join("\n");

  const res = parseScreenTextToTiemposV2({
    source: "ocr",
    rawText: ocrDump,
  });

  assert.equal(res.plays.length, 4);
  assert.deepEqual(
    res.plays.map((p) => [p.selection, p.amount, p.betType]),
    [
      ["67", 1000, "EXACTO"],
      ["45", 1000, "EXACTO"],
      ["08", 500, "EXACTO"],
      ["19", 500, "EXACTO"],
    ],
  );
});
