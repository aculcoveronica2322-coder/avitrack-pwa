"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { pendingAll } from "@/lib/db";
import { refreshCatalogs, syncPending } from "@/lib/sync";

type Ctx = { online: boolean; pending: number; failed: number; syncNow: () => Promise<void>; recount: () => Promise<void> };
const C = createContext<Ctx>({ online: true, pending: 0, failed: 0, syncNow: async () => {}, recount: async () => {} });
export const useApp = () => useContext(C);

export default function Providers({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(0);

  const recount = useCallback(async () => {
    const all = await pendingAll();
    setPending(all.length);
    setFailed(all.filter((n) => n.sync_error).length);
  }, []);

  const syncNow = useCallback(async () => {
    await syncPending();
    await recount();
  }, [recount]);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    setOnline(navigator.onLine);
    const on = () => { setOnline(true); refreshCatalogs().then(syncNow); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    recount();
    if (navigator.onLine) syncNow();
    const reintento = setInterval(() => {
      if (navigator.onLine) pendingAll().then((a) => { if (a.length) syncNow(); });
    }, 30000);
    return () => {
      clearInterval(reintento);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [recount, syncNow]);

  return <C.Provider value={{ online, pending, failed, syncNow, recount }}>{children}</C.Provider>;
}
