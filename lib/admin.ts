export const ADMIN_UID = "59e843f7-276d-4888-9312-e6d67f83539d";
export const APPLICATION_DOMAINS = ["Web Development", "UI/UX Design", "Data Science", "Artificial Intelligence", "Digital Marketing", "Business Development"] as const;
// Exact, case-sensitive values required by the existing PostgreSQL constraint.
export const APPLICATION_STATUSES = ["Pending", "Accepted", "Rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export type Application = {
  id: string | number;
  full_name: string;
  email: string;
  domain: string;
  education: string | null;
  skills: string | null;
  portfolio_url: string | null;
  motivation: string | null;
  status: ApplicationStatus;
  created_at: string;
};
export type ApplicationResults = {
  applications: Application[];
  count: number;
  counts: { total: number } & Record<ApplicationStatus, number>;
};
export const APPLICATION_COLUMNS = "id,full_name,email,domain,education,skills,portfolio_url,motivation,status,created_at";
export const PAGE_SIZE = 25;
export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return typeof value === "string" && APPLICATION_STATUSES.some(status => status === value);
}
export function statusLabel(status: ApplicationStatus | "total") {
  return status === "total" ? "Total" : status;
}
// Quote PostgREST filter values and escape LIKE metacharacters for literal search.
export function applicationSearchFilter(search: string) {
  const escaped = search.replace(/[\\%_]/g, "\\$&").replace(/"/g, '\\"');
  return `full_name.ilike."%${escaped}%",email.ilike."%${escaped}%"`;
}
export function safePortfolioUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}
