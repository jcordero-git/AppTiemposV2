import React, { createContext, useContext, useState, useCallback } from "react";

const TicketV2Context = createContext();

const initialTicketV2 = {
  sorteoId: null,
  drawIds: [],
  clientName: "",
  plays: [],
  freePlayId: null,
  freePlayObj: null,
  quoteTotals: {
    linesCount: 0,
    amount: 0,
    freePlayApplied: 0,
    cashAmount: 0,
  },
};

export const TicketV2Provider = ({ children }) => {
  const [ticketV2, setTicketV2] = useState(initialTicketV2);
  const [idTicketRechazado, setIdTicketRechazado] = useState(null);

  const resetTicketV2 = useCallback((sorteoId = null, drawIds = []) => {
    setTicketV2({
      ...initialTicketV2,
      sorteoId,
      drawIds,
    });
    setIdTicketRechazado(null);
  }, []);

  return (
    <TicketV2Context.Provider
      value={{
        ticketV2,
        setTicketV2,
        idTicketRechazado,
        setIdTicketRechazado,
        resetTicketV2,
      }}
    >
      {children}
    </TicketV2Context.Provider>
  );
};

export const useTicketV2 = () => useContext(TicketV2Context);
