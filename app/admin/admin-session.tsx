"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { ADMIN_UID } from "@/lib/admin";

type AuthStatus = "checking" | "authenticated" | "unauthenticated" | "error";
type AdminSession = { status: AuthStatus; error: string; retry: () => void; logout: () => Promise<void> };
const AdminSessionContext = createContext<AdminSession | null>(null);

export function AdminSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [error, setError] = useState("");
  const generation = useRef(0);
  const invalidate = useCallback(() => { ++generation.current; }, []);
  const verify = useCallback(async () => {
    const current = ++generation.current;
    try {
      const session = await supabase.auth.getSession();
      if (current !== generation.current) return;
      if (session.error) throw session.error;
      if (!session.data.session) { setStatus("unauthenticated"); setError(""); return; }
      const result = await supabase.auth.getUser();
      if (current !== generation.current) return;
      if (result.error) {
        if ([400, 401, 403].includes(result.error.status ?? 0)) {
          setStatus("unauthenticated"); setError("Your session has expired. Please sign in again."); return;
        }
        throw result.error;
      }
      if (result.data.user?.id !== ADMIN_UID) {
        setStatus("unauthenticated"); setError("This account is not authorized for the admin portal."); return;
      }
      setStatus("authenticated"); setError("");
    } catch {
      if (current === generation.current) { setStatus("error"); setError("Unable to verify your session. Check your connection and try again."); }
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        clearTimeout(timer);
        ++generation.current; setStatus("unauthenticated"); setError("");
      } else {
        clearTimeout(timer);
        // Run outside the auth callback to avoid the Supabase auth lock.
        timer = setTimeout(() => { void verify(); }, 0);
      }
    });
    // Supabase emits INITIAL_SESSION when subscribing, including when signed out.
    return () => { invalidate(); clearTimeout(timer); subscription.unsubscribe(); };
  }, [verify, invalidate]);

  const logout = useCallback(async () => {
    ++generation.current;
    setStatus("checking"); setError("");
    try {
      const result = await supabase.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      setStatus("unauthenticated");
    } catch {
      setStatus("error"); setError("Logout could not be completed. Please try again.");
    }
  }, []);

  return <AdminSessionContext.Provider value={{ status, error, retry: () => { setStatus("checking"); void verify(); }, logout }}>{children}</AdminSessionContext.Provider>;
}

export function useAdminSession() {
  const session = useContext(AdminSessionContext);
  if (!session) throw new Error("Admin session provider is missing.");
  return session;
}
