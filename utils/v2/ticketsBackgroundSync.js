/* global setTimeout */
import { gamesApiRequest } from "./gamesApiClient";

/**
 * Hace polling de un tiquete recién creado/reenviado/anulado cada 2s hasta 20s (10 intentos).
 * Cumple §6.2 y §6.6 de API_RN.md (2026-10 r2).
 */
export async function pollTicketUntilSettled({
  backendUrl,
  token,
  ticketId,
  initialTicket = null,
  intervalMs = 2000,
  maxAttempts = 10,
  onProgress = null,
}) {
  // Si el replay idempotente 200 ya viene en estado terminal (FNS o RJT), retornar de inmediato
  if (
    initialTicket &&
    (initialTicket.queueStatus === "FNS" || initialTicket.queueStatus === "RJT")
  ) {
    return {
      settled: true,
      timedOut: false,
      ticket: initialTicket,
    };
  }

  let lastTicket = initialTicket;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));

    try {
      const res = await gamesApiRequest({
        backendUrl,
        token,
        path: `/tickets/${ticketId}`,
        method: "GET",
      });

      const ticket = res?.data?.ticket || res?.data;
      if (ticket) {
        lastTicket = ticket;
        if (onProgress) onProgress(ticket, attempt);

        if (ticket.queueStatus === "FNS" || ticket.queueStatus === "RJT") {
          // Si ya terminó como vendido (201) y aún no trae el bloque receipt, pedirlo
          if (
            ticket.queueStatus === "FNS" &&
            ticket.status === 201 &&
            !ticket.receipt &&
            initialTicket?.receipt
          ) {
            ticket.receipt = initialTicket.receipt;
          } else if (
            ticket.queueStatus === "FNS" &&
            ticket.status === 201 &&
            !ticket.receipt
          ) {
            try {
              const receiptRes = await gamesApiRequest({
                backendUrl,
                token,
                path: `/tickets/${ticketId}/receipt`,
                method: "GET",
              });
              const receiptPayload =
                receiptRes?.data?.receipt || receiptRes?.data;
              if (receiptPayload && Array.isArray(receiptPayload.lines)) {
                ticket.receipt = receiptPayload;
              }
            } catch (_e) {
              // continuar con el ticket aunque falle la carga extra del recibo
            }
          }

          return {
            settled: true,
            timedOut: false,
            ticket,
          };
        }
      }
    } catch (err) {
      if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
        break;
      }
      // Continuar intentando hasta maxAttempts en caso de hipo de red
    }
  }

  return {
    settled: false,
    timedOut: true,
    ticket: lastTicket,
  };
}

/**
 * Sincroniza cambios recientes en tiquetes usando GET /tickets?since=<ISO>
 */
export async function fetchTicketsSince({ backendUrl, token, sinceIso }) {
  if (!backendUrl || !token) return { tickets: [], serverNow: new Date().toISOString() };
  const res = await gamesApiRequest({
    backendUrl,
    token,
    path: "/tickets",
    method: "GET",
    query: sinceIso ? { since: sinceIso, limit: 100 } : { limit: 50 },
  });
  const list = Array.isArray(res?.data?.items)
    ? res.data.items
    : Array.isArray(res?.data?.tickets)
    ? res.data.tickets
    : [];
  return {
    tickets: list,
    syncedAt: new Date().toISOString(),
  };
}
