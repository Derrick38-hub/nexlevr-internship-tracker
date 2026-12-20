import "server-only";
import { createClient } from "@supabase/supabase-js";
import { ADMIN_UID } from "./admin";
import { getPublicSupabaseConfig } from "./supabase-config";

export class AdminRequestError extends Error {
  constructor(public status: number, message: string, public code?: string, public databaseMessage?: string) { super(message); }
}

export function adminDatabaseError(error: { code?: string; message?: string }, operation: "load" | "update") {
  const code = error.code && /^[A-Z0-9]{5,10}$/.test(error.code) ? error.code : undefined;
  if (code === "23514") {
    // This standard message names only the table/constraint. Never return details,
    // failing-row contents, headers, JWTs, or arbitrary upstream error messages.
    const databaseMessage = /^new row for relation "applications" violates check constraint "[A-Za-z0-9_]+"$/.test(error.message ?? "")
      ? error.message : "The database rejected a value under an existing check constraint.";
    return new AdminRequestError(422, "The database rejected the status. Use exactly Pending, Accepted, or Rejected.", code, databaseMessage);
  }
  if (code === "42501") {
    return new AdminRequestError(403, "The database did not permit this operation. Your administrator should check the existing access policies.", code);
  }
  return new AdminRequestError(502, operation === "update"
    ? "The status could not be saved. Please try again."
    : "Applications could not be loaded. Please try again.", code);
}

export async function requireAdmin(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ") || authorization.length > 16384) {
    throw new AdminRequestError(401, "Please sign in to continue.");
  }
  const token = authorization.slice(7).trim();
  if (!token) throw new AdminRequestError(401, "Please sign in to continue.");
  const { url, key } = getPublicSupabaseConfig();
  // Request-scoped client. User JWT is forwarded to the database; RLS remains active.
  // Never reuse the browser singleton or any other user's session on the server.
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(15000) }),
    },
  });
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error) {
    if (error.status === 401 || error.status === 403 || error.status === 400) {
      throw new AdminRequestError(401, "Your session has expired. Please sign in again.");
    }
    throw new AdminRequestError(503, "Unable to verify your session. Please try again.");
  }
  if (!user) throw new AdminRequestError(401, "Please sign in to continue.");
  if (user.id !== ADMIN_UID) throw new AdminRequestError(403, "This account is not authorized for the admin portal.");
  return client;
}

export function adminResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store, max-age=0",
    "Vary": "Authorization",
    "X-Content-Type-Options": "nosniff",
  } });
}

export function adminErrorResponse(error: unknown) {
  if (error instanceof AdminRequestError) return adminResponse({ error: error.message, code: error.code, databaseMessage: error.databaseMessage }, error.status);
  // Do not return database details, JWTs, or configuration values to callers.
  return adminResponse({ error: "The admin service is unavailable. Please try again." }, 500);
}
