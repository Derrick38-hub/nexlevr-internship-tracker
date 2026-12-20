import { APPLICATION_COLUMNS, APPLICATION_STATUSES, PAGE_SIZE, applicationSearchFilter, isApplicationStatus } from "@/lib/admin";
import { AdminRequestError, adminDatabaseError, adminErrorResponse, adminResponse, requireAdmin } from "@/lib/admin-server";

export async function GET(request: Request) {
  try {
    const client = await requireAdmin(request);
    const params = new URL(request.url).searchParams;
    const page = Number(params.get("page") ?? "1");
    const domain = params.get("domain")?.trim() ?? "";
    const status = params.get("status") ?? "";
    const search = params.get("search")?.trim() ?? "";
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || domain.length > 200 || search.length > 200 || (status && !isApplicationStatus(status))) {
      throw new AdminRequestError(400, "Please check the application filters.");
    }
    let query = client.schema("public").from("applications").select(APPLICATION_COLUMNS, { count: "exact" });
    if (domain) query = query.eq("domain", domain);
    if (status) query = query.eq("status", status);
    if (search) query = query.or(applicationSearchFilter(search));
    const [rows, total, ...statusCounts] = await Promise.all([
      query.order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
      client.schema("public").from("applications").select("id", { count: "exact", head: true }),
      ...APPLICATION_STATUSES.map(value => client.schema("public").from("applications").select("id", { count: "exact", head: true }).eq("status", value)),
    ]);
    const databaseError = [rows, total, ...statusCounts].find(result => result.error)?.error;
    if (databaseError) throw adminDatabaseError(databaseError, "load");
    return adminResponse({
      applications: rows.data ?? [], count: rows.count ?? 0,
      counts: { total: total.count ?? 0, Pending: statusCounts[0].count ?? 0, Accepted: statusCounts[1].count ?? 0, Rejected: statusCounts[2].count ?? 0 },
    });
  } catch (error) { return adminErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const client = await requireAdmin(request);
    let body: unknown;
    try { body = await request.json(); } catch { throw new AdminRequestError(400, "Invalid status update."); }
    if (!body || typeof body !== "object" || !("id" in body) || !("status" in body) || !isApplicationStatus(body.status)) {
      throw new AdminRequestError(400, "Choose Pending, Accepted, or Rejected.");
    }
    const { id, status } = body;
    if (!((typeof id === "string" && /^[a-zA-Z0-9-]{1,100}$/.test(id)) || (typeof id === "number" && Number.isSafeInteger(id) && id > 0))) {
      throw new AdminRequestError(400, "Invalid application identifier.");
    }
    // Only status can be modified. Returning an admin-visible row confirms RLS permitted the update.
    const { data, error } = await client.schema("public").from("applications").update({ status }).eq("id", id).select(APPLICATION_COLUMNS).maybeSingle();
    if (error) throw adminDatabaseError(error, "update");
    if (!data) throw new AdminRequestError(404, "The application is unavailable or the update is not permitted.");
    return adminResponse({ application: data });
  } catch (error) { return adminErrorResponse(error); }
}
