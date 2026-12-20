"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ADMIN_UID } from "@/lib/admin";
import { useAdminSession } from "../admin-session";

export default function AdminLogin() {
  const router = useRouter();
  const session = useAdminSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  useEffect(() => { if (session.status === "authenticated") router.replace("/admin/dashboard"); }, [session.status, router]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    submitting.current = true; setBusy(true); setError("");
    try {
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) {
        setError(result.error.status === 429 ? "Too many login attempts. Please wait and try again." : "Login failed. Check your email and password, then try again.");
        return;
      }
      if (result.data.user?.id !== ADMIN_UID) {
        await supabase.auth.signOut({ scope: "local" });
        setError("This account is not authorized for the admin portal.");
        return;
      }
      router.replace("/admin/dashboard");
    } catch { setError("Unable to sign in. Check your connection and try again."); }
    finally {
      // Clear passwords after successful, rejected, and interrupted attempts.
      const passwordInput = form.elements.namedItem("password") as HTMLInputElement | null;
      if (passwordInput) passwordInput.value = "";
      submitting.current = false; setBusy(false);
    }
  }

  return (
    <main id="admin-main" className="page-width admin-login-main">
      <section className="admin-login-panel" aria-labelledby="login-title">
        <h1 id="login-title" className="admin-title">Admin login</h1>
        <p className="admin-description">Sign in with your authorized administrator account to review fictional internship applications.</p>
        {session.status === "checking" || session.status === "authenticated" ? <p role="status" className="admin-notice-text">Checking your session…</p> : session.status === "error" ? <div className="admin-notice-text"><p role="alert">{session.error}</p><button className="secondary-button mt-4" onClick={session.retry}>Retry session check</button></div> : (
          <form onSubmit={login} className="mt-6" aria-busy={busy}>
            <fieldset disabled={busy} className="space-y-4 disabled:opacity-65">
              <legend className="sr-only">Administrator credentials</legend>
              <div><label htmlFor="admin-email">Email address</label><input id="admin-email" name="email" type="email" autoComplete="username" required maxLength={254} className="form-input" /></div>
              <div><label htmlFor="admin-password">Password</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required className="form-input" /></div>
              <button type="submit" className="submit-button w-full">{busy ? "Signing in…" : "Sign in"}</button>
            </fieldset>
            <div aria-live="polite" aria-atomic="true">{(error || session.error) && <p role="alert" className="field-error mt-4">{error || session.error}</p>}</div>
          </form>
        )}
        <p className="admin-footnote">Internship demonstration · Review fictional test data only.</p>
      </section>
    </main>
  );
}
