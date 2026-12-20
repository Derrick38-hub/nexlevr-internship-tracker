import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "./supabase-config";

const { url, key } = getPublicSupabaseConfig();
const adminClientCache = globalThis as typeof globalThis & {
  nexlevrAdminClient?: SupabaseClient;
};

// Browser admin session; separate from anonymous submissions and request-scoped server clients.
export const supabase = adminClientCache.nexlevrAdminClient ??= createClient(url, key, {
  auth: {
    storageKey: "nexlevr-admin-auth",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
