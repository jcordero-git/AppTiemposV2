/* global setInterval, clearInterval */
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "./AuthContext";
import { useSnackbar } from "./SnackbarContext";
import {
  gamesApiRequest,
  resolveBackendUrl,
  getServerNow,
  setGlobalAuthErrorHandler,
} from "../utils/v2/gamesApiClient";
import mSorteoV2 from "../models/v2/mSorteoV2Singleton";
import mFechaSeleccionada from "../models/mFechaSeleccionadaSingleton";

const LEGACY_CATALOG_CACHE_KEY = "@v2_catalog_cache_r2";

function getCatalogCacheKey(backendUrl, userData) {
  if (!backendUrl) return null;
  const host = String(backendUrl)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[^a-z0-9_-]/g, "_");
  const user = String(userData?.username || userData?.id || "user")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");
  return `@v2_catalog_cache_${host}_${user}`;
}

const V2CatalogContext = createContext();

export function isDrawOpen(draw) {
  if (!draw) return false;
  if (draw.status && draw.status !== "OPEN") return false;
  if (!draw.closesAt) return true;
  const closeMs = new Date(draw.closesAt).getTime();
  if (Number.isNaN(closeMs)) return true;
  return closeMs > getServerNow().getTime();
}

export function filterOpenDraws(upcomingDraws = []) {
  if (!Array.isArray(upcomingDraws)) return [];
  return [...upcomingDraws]
    .filter(isDrawOpen)
    .sort((a, b) => {
      const tA = new Date(a?.closesAt || a?.drawAt || 0).getTime();
      const tB = new Date(b?.closesAt || b?.drawAt || 0).getTime();
      return (Number.isNaN(tA) ? Infinity : tA) - (Number.isNaN(tB) ? Infinity : tB);
    });
}

function toDateStrLocal(date) {
  if (!date) return "";
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function resolveCatalogDrawDay(draw) {
  if (draw?.drawDay && typeof draw.drawDay === "string") {
    const match = draw.drawDay.match(/\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }
  if (draw?.closesAt) {
    const d = new Date(draw.closesAt);
    if (!Number.isNaN(d.getTime())) {
      return toDateStrLocal(d);
    }
  }
  return toDateStrLocal(getServerNow());
}

function filterDrawsForActiveDate(upcomingDraws = []) {
  if (!Array.isArray(upcomingDraws)) return [];
  const activeDateStr =
    toDateStrLocal(mFechaSeleccionada.getFecha()) ||
    toDateStrLocal(getServerNow());
  return upcomingDraws.filter((d) => resolveCatalogDrawDay(d) === activeDateStr);
}

export function getNextActiveDrawTimestamp(sorteo, extraDraws = null) {
  const combined = [];
  if (Array.isArray(extraDraws)) combined.push(...extraDraws);
  if (Array.isArray(sorteo?.upcomingDraws)) combined.push(...sorteo.upcomingDraws);
  const open = filterOpenDraws(combined);
  if (open.length === 0) return Infinity;
  const first = open[0];
  const ms = new Date(first?.closesAt || first?.drawAt || 0).getTime();
  return Number.isNaN(ms) ? Infinity : ms;
}

export function sortSorteosByNextActiveDraw(sorteosList = []) {
  if (!Array.isArray(sorteosList)) return [];
  return [...sorteosList].sort((a, b) => {
    const nextA = getNextActiveDrawTimestamp(a);
    const nextB = getNextActiveDrawTimestamp(b);
    if (nextA !== nextB) return nextA - nextB;
    return 0;
  });
}

export const V2CatalogProvider = ({ children }) => {
  const { userData, logout } = useAuth();
  const { showSnackbar } = useSnackbar();

  const [v2Enabled, setV2Enabled] = useState(true);
  const [appUpdateRequired, setAppUpdateRequired] = useState(false);
  const [appUpdateMessage, setAppUpdateMessage] = useState("");
  const [catalogVersion, setCatalogVersion] = useState(null);
  const [sorteos, setSorteos] = useState([]);
  const [selectedSorteoId, setSelectedSorteoId] = useState(null);
  const [selectedDrawIds, setSelectedDrawIds] = useState([]);
  const [freePlays, setFreePlays] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState(null);

  const etagRef = useRef(null);
  const lastCatalogFetchMsRef = useRef(0);
  const sorteosRef = useRef([]);
  sorteosRef.current = sorteos;

  const backendUrl = useMemo(() => resolveBackendUrl(userData), [userData]);
  const token = userData?.token || null;

  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    if (userData) {
      isLoggingOutRef.current = false;
    }
  }, [userData]);

  const handleAuthError = useCallback(
    () => {
      if (isLoggingOutRef.current) return;
      isLoggingOutRef.current = true;
      if (showSnackbar) {
        showSnackbar("⚠️ El usuario no tiene permisos.", 3);
      }
      mSorteoV2.reset();
      mFechaSeleccionada.resetFecha();
      if (logout) logout();
    },
    [showSnackbar, logout],
  );

  useEffect(() => {
    setGlobalAuthErrorHandler(handleAuthError);
    return () => {
      setGlobalAuthErrorHandler(null);
    };
  }, [handleAuthError]);

  const handleAppUpdateRequired = useCallback(
    (msg) => {
      setAppUpdateRequired(true);
      setAppUpdateMessage(
        msg || "Actualice la aplicación para vender estos sorteos.",
      );
      if (showSnackbar) {
        showSnackbar(msg || "Actualice la aplicación para continuar.", 3);
      }
    },
    [showSnackbar],
  );

  const handleV2Disabled = useCallback(() => {
    setV2Enabled(false);
    setSorteos([]);
  }, []);

  const apiCall = useCallback(
    async ({ path, method = "GET", query = null, body = null, headers = {}, silent = false }) => {
      return gamesApiRequest({
        backendUrl,
        token,
        path,
        method,
        query,
        body,
        headers,
        onAuthError: handleAuthError,
        onAppUpdateRequired: handleAppUpdateRequired,
        onV2Disabled: handleV2Disabled,
      });
    },
    [backendUrl, token, handleAuthError, handleAppUpdateRequired, handleV2Disabled],
  );

  const applyCatalogData = useCallback((catalogData, etagValue = null) => {
    if (!catalogData || !Array.isArray(catalogData.sorteos)) return;
    const rawSorteos = sortSorteosByNextActiveDraw(catalogData.sorteos);
    setV2Enabled(true);
    setAppUpdateRequired(false);
    if (catalogData.version) setCatalogVersion(catalogData.version);
    if (etagValue) etagRef.current = etagValue;

    setSorteos(rawSorteos);

    setSelectedSorteoId((prevId) => {
      const found = rawSorteos.find((s) => s.id === prevId);
      const chosen =
        found ||
        rawSorteos.find(
          (s) =>
            filterOpenDraws(filterDrawsForActiveDate(s.upcomingDraws)).length >
            0,
        ) ||
        rawSorteos.find((s) => filterOpenDraws(s.upcomingDraws).length > 0) ||
        rawSorteos[0] ||
        null;

      if (chosen) {
        mSorteoV2.setFromCatalogSorteo(chosen);
        const drawsOnDate = filterDrawsForActiveDate(chosen.upcomingDraws);
        const openDraws = filterOpenDraws(drawsOnDate);
        setSelectedDrawIds((prevDrawIds) => {
          // Si el sorteo actual sigue siendo el mismo (found) y el usuario ya tenía una selección,
          // preservamos su selección si pertenece a la fecha activa.
          const validOnDate = (prevDrawIds || []).filter((id) =>
            drawsOnDate.some((d) => d.id === id),
          );
          if (found && validOnDate.length > 0) {
            mSorteoV2.selectedDrawIds = validOnDate;
            if (validOnDate.length === 1) {
              mSorteoV2.sharedDrawId = validOnDate[0];
            }
            return validOnDate;
          }
          const next =
            openDraws.length > 0
              ? [openDraws[0].id]
              : drawsOnDate.length > 0
                ? [drawsOnDate[0].id]
                : [];
          mSorteoV2.selectedDrawIds = next;
          mSorteoV2.sharedDrawId = next.length === 1 ? next[0] : null;
          return next;
        });
        return chosen.id;
      }
      mSorteoV2.reset();
      setSelectedDrawIds([]);
      return null;
    });
  }, []);

  const refreshCatalog = useCallback(
    async (force = false) => {
      if (!backendUrl || !token) return null;
      const now = Date.now();
      if (!force && now - lastCatalogFetchMsRef.current < 5000 && sorteosRef.current.length > 0) {
        return sorteosRef.current;
      }

      const cacheKey = getCatalogCacheKey(backendUrl, userData);
      setLoadingCatalog(true);
      try {
        const headers = {};
        if (!force && etagRef.current && sorteosRef.current.length > 0) {
          headers["If-None-Match"] = etagRef.current;
        }

        let res = await apiCall({
          path: "/catalog",
          method: "GET",
          headers,
          silent: true,
        });

        lastCatalogFetchMsRef.current = Date.now();

        if (res.notModified && sorteosRef.current.length > 0) {
          setV2Enabled(true);
          setCatalogError(null);
          return sorteosRef.current;
        }

        // 304 sin datos locales: forzar una descarga completa sin If-None-Match
        if (res.notModified) {
          etagRef.current = null;
          res = await apiCall({ path: "/catalog", method: "GET", silent: true });
        }

        const catalogData = res?.data?.catalog || res?.data;
        if (catalogData && Array.isArray(catalogData.sorteos)) {
          if (catalogData.sorteos.length === 0) {
            setV2Enabled(true);
            setSorteos([]);
            setSelectedSorteoId(null);
            setSelectedDrawIds([]);
            mSorteoV2.reset();
            const emptyMsg = "El servidor no tiene sorteos creados actualmente.";
            setCatalogError(emptyMsg);
            if (cacheKey) {
              await AsyncStorage.removeItem(cacheKey).catch(() => {});
            }
            return [];
          }

          const etagValue = res.etag || `"${catalogData.version || ""}"`;
          applyCatalogData(catalogData, etagValue);
          setCatalogError(null);
          if (cacheKey) {
            await AsyncStorage.setItem(
              cacheKey,
              JSON.stringify({ etag: etagValue, data: catalogData }),
            ).catch(() => {});
          }
          return catalogData.sorteos;
        }

        console.warn("[V2Catalog] Respuesta de /catalog sin sorteos[]:", res?.raw);
        setSorteos([]);
        setSelectedSorteoId(null);
        setSelectedDrawIds([]);
        mSorteoV2.reset();
        const invalidMsg = "El servidor no tiene sorteos creados o el catálogo es inválido.";
        setCatalogError(invalidMsg);
        if (cacheKey) {
          await AsyncStorage.removeItem(cacheKey).catch(() => {});
        }
        return [];
      } catch (err) {
        if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
          handleAuthError();
          return [];
        }
        console.warn("[V2Catalog] Error al cargar /catalog:", err?.status, err?.code, err?.message);

        const is404OrDisabled =
          err?.status === 404 ||
          err?.code === "V2_DISABLED" ||
          err?.code === "HTTP_404";

        if (is404OrDisabled) {
          const errorMsg =
            "El servidor no tiene sorteos creados o activos.";
          setCatalogError(errorMsg);
          setSorteos([]);
          setSelectedSorteoId(null);
          setSelectedDrawIds([]);
          mSorteoV2.reset();
          if (cacheKey) {
            await AsyncStorage.removeItem(cacheKey).catch(() => {});
          }
          if (err?.code === "V2_DISABLED") {
            setV2Enabled(false);
          }
          if (showSnackbar) {
            showSnackbar(`⚠️ ${errorMsg}`, 4);
          }
          return [];
        }

        const errorMsg =
          err?.message || "No se pudo conectar con el servidor para cargar los sorteos.";
        setCatalogError(errorMsg);
        if (sorteosRef.current.length === 0 && showSnackbar) {
          showSnackbar(`⚠️ ${errorMsg}`, 3);
        }
        return sorteosRef.current;
      } finally {
        setLoadingCatalog(false);
      }
    },
    [backendUrl, token, userData, apiCall, applyCatalogData, handleAuthError, showSnackbar],
  );

  const refreshFreePlays = useCallback(
    async (sorteoIdParam = null) => {
      if (!backendUrl || !token || !v2Enabled) return [];
      try {
        const query = { status: "AVAILABLE" };
        if (sorteoIdParam) query.sorteoId = sorteoIdParam;
        const res = await apiCall({
          path: "/free-plays",
          method: "GET",
          query,
          silent: true,
        });
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.freePlays)
          ? res.data.freePlays
          : Array.isArray(res?.data?.items)
          ? res.data.items
          : [];
        if (!sorteoIdParam) {
          setFreePlays(list);
        }
        return list;
      } catch (err) {
        if (err?.isAuthError || err?.status === 403 || err?.status === 401) {
          handleAuthError();
        }
        return [];
      }
    },
    [backendUrl, token, v2Enabled, apiCall, handleAuthError],
  );

  // Hidratar caché inicial y luego refrescar desde red al iniciar sesión
  useEffect(() => {
    // Limpiar siempre el cache legacy global para que no persista entre usuarios o servidores
    AsyncStorage.removeItem(LEGACY_CATALOG_CACHE_KEY).catch(() => {});

    if (!userData?.token || !backendUrl) {
      setSorteos([]);
      setSelectedSorteoId(null);
      setSelectedDrawIds([]);
      setFreePlays([]);
      setCatalogError(null);
      etagRef.current = null;
      lastCatalogFetchMsRef.current = 0;
      mSorteoV2.reset();
      return;
    }

    // Resetear inmediatamente cualquier dato del usuario/servidor previo antes de cargar
    setSorteos([]);
    setSelectedSorteoId(null);
    setSelectedDrawIds([]);
    setFreePlays([]);
    setCatalogError(null);
    etagRef.current = null;
    lastCatalogFetchMsRef.current = 0;
    mSorteoV2.reset();

    const cacheKey = getCatalogCacheKey(backendUrl, userData);
    let mounted = true;
    (async () => {
      try {
        if (cacheKey) {
          const cachedRaw = await AsyncStorage.getItem(cacheKey);
          if (cachedRaw && mounted) {
            const cached = JSON.parse(cachedRaw);
            if (
              cached?.data?.sorteos &&
              Array.isArray(cached.data.sorteos) &&
              cached.data.sorteos.length > 0
            ) {
              etagRef.current = cached.etag || null;
              applyCatalogData(cached.data, cached.etag);
            }
          }
        }
      } catch (_e) {
        // continuar con red
      }
      if (mounted) {
        await refreshCatalog(true);
        await refreshFreePlays();
      }
    })();

    return () => {
      mounted = false;
    };
  }, [userData?.token, userData?.username, userData?.id, backendUrl]);

  // Refrescar cuando la app vuelve a primer plano
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && userData?.token && backendUrl) {
        refreshCatalog(false);
        refreshFreePlays();
      }
    });
    return () => sub?.remove?.();
  }, [userData?.token, backendUrl, refreshCatalog, refreshFreePlays]);

  const selectedSorteo = useMemo(() => {
    return sorteos.find((s) => s.id === selectedSorteoId) || sorteos[0] || null;
  }, [sorteos, selectedSorteoId]);

  const selectSorteo = useCallback((sorteoObjOrId) => {
    const id =
      typeof sorteoObjOrId === "object" ? sorteoObjOrId?.id : sorteoObjOrId;
    const found = sorteosRef.current.find((s) => s.id === id);
    if (found) {
      setSelectedSorteoId(found.id);
      mSorteoV2.setFromCatalogSorteo(found);
      const drawsOnDate = filterDrawsForActiveDate(found.upcomingDraws);
      const openDraws = filterOpenDraws(drawsOnDate);
      const nextDraws =
        openDraws.length > 0
          ? [openDraws[0].id]
          : drawsOnDate.length > 0
            ? [drawsOnDate[0].id]
            : [];
      setSelectedDrawIds(nextDraws);
      mSorteoV2.selectedDrawIds = nextDraws;
      mSorteoV2.sharedDrawId = nextDraws.length === 1 ? nextDraws[0] : null;
    }
  }, []);

  const updateSelectedDrawIds = useCallback((ids) => {
    const clean = Array.isArray(ids) ? ids : [];
    setSelectedDrawIds((prev) => {
      if (
        Array.isArray(prev) &&
        prev.length === clean.length &&
        prev.every((id, idx) => String(id) === String(clean[idx]))
      ) {
        return prev;
      }
      return clean;
    });
    mSorteoV2.selectedDrawIds = clean;
    if (clean.length === 1) {
      mSorteoV2.sharedDrawId = clean[0];
    } else if (clean.length === 0) {
      mSorteoV2.sharedDrawId = null;
    }
  }, []);

  const sharedSelectedDrawIds = useMemo(() => {
    if (selectedDrawIds.length === 1) return selectedDrawIds;
    if (mSorteoV2.sharedDrawId != null) return [mSorteoV2.sharedDrawId];
    return [];
  }, [selectedDrawIds]);

  return (
    <V2CatalogContext.Provider
      value={{
        v2Enabled,
        appUpdateRequired,
        appUpdateMessage,
        catalogVersion,
        sorteos,
        selectedSorteo,
        selectedSorteoId,
        selectSorteo,
        selectedDrawIds,
        sharedSelectedDrawIds,
        setSelectedDrawIds: updateSelectedDrawIds,
        freePlays,
        refreshFreePlays,
        refreshCatalog,
        loadingCatalog,
        catalogError,
        apiCall,
        backendUrl,
        token,
        filterOpenDraws,
        isDrawOpen,
      }}
    >
      {children}
    </V2CatalogContext.Provider>
  );
};

export const useV2Catalog = () => useContext(V2CatalogContext);
