"use client";

import { supabase } from "./supabase";

export class AdminApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export async function adminApi<T>(init: RequestInit = {}, params = ""): Promise<T> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) throw new AdminApiError(401, "Please sign in again.");
  const response = await fetch(`/api/admin/applications${params}`, {
    ...init, cache: "no-store", credentials: "omit",
    headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
  });
  const body = await response.json();
  if (!response.ok) {
    const diagnostic = [body.code, body.databaseMessage].filter(Boolean).join(": ");
    throw new AdminApiError(response.status,
      `${body.error ?? "The request could not be completed."}${diagnostic ? ` (${diagnostic})` : ""}`, body.code);
  }
  return body as T;
}
