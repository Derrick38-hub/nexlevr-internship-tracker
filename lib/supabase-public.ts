import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "./supabase-config";

const publicClientCache = globalThis as typeof globalThis & {
  nexlevrPublicSubmissionClient?: SupabaseClient;
};

// Independent anonymous client: never shares a future admin session.
export function createPublicSubmissionClient() {
  if (!publicClientCache.nexlevrPublicSubmissionClient) {
    const { url, key } = getPublicSupabaseConfig();
    publicClientCache.nexlevrPublicSubmissionClient = createClient(url, key, {
      auth: {
        storageKey: "nexlevr-public-submissions",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return publicClientCache.nexlevrPublicSubmissionClient;
}
