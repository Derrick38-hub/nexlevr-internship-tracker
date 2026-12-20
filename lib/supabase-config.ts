// Public configuration only. Never include raw values in error messages.
export function getPublicSupabaseConfig() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  // Recover a duplicated assignment accidentally pasted into the variable value.
  const url = rawUrl.trim().replace(/^NEXT_PUBLIC_SUPABASE_URL\s*=\s*/, "").trim();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Supabase configuration: NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS project URL.");
  }
  if (parsed.protocol !== "https:" || /\s/.test(url) || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("Supabase configuration: use the HTTPS project origin without spaces, credentials, paths, or query parameters.");
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("Supabase configuration: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must contain a publishable key.");
  }
  return { url: parsed.origin, key };
}
