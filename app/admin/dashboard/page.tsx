"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { APPLICATION_DOMAINS, APPLICATION_STATUSES, PAGE_SIZE, safePortfolioUrl, statusLabel, type Application, type ApplicationResults, type ApplicationStatus } from "@/lib/admin";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { useAdminSession } from "../admin-session";

type Query = { domain: string; status: ApplicationStatus | ""; search: string; page: number };
type Snapshot = { key: string; data?: ApplicationResults; error?: string };
const initialQuery: Query = { domain: "", status: "", search: "", page: 1 };
function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

export default function AdminDashboard() {
  const router = useRouter();
  const { status: authStatus, error: authError, retry, logout } = useAdminSession();
  const [query, setQuery] = useState<Query>(initialQuery);
  const [searchInput, setSearchInput] = useState("");
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>({ key: "" });
  const [selected, setSelected] = useState<Application | null>(null);
  const [draftStatus, setDraftStatus] = useState<ApplicationStatus>("Pending");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const savingRef = useRef(false);
  const requestKey = JSON.stringify({ ...query, revision });
  const loading = snapshot.key !== requestKey;
  const results = loading ? undefined : snapshot.data;

  useEffect(() => { if (authStatus === "unauthenticated") router.replace("/admin/login"); }, [authStatus, router]);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(current => current.search === searchInput.trim() ? current : { ...current, search: searchInput.trim(), page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    const controller = new AbortController();
    let active = true;
    const filters: Query = JSON.parse(requestKey);
    const params = new URLSearchParams({ page: String(filters.page), domain: filters.domain, status: filters.status, search: filters.search });
    adminApi<ApplicationResults>({ signal: controller.signal }, `?${params}`).then(data => {
      if (active) setSnapshot({ key: requestKey, data });
    }).catch(error => {
      if (!active) return;
      if (error instanceof AdminApiError && [401, 403].includes(error.status) && !error.code) {
        setSnapshot({ key: requestKey, error: "Please sign in with the authorized administrator account." });
        void logout(); router.replace("/admin/login");
      } else setSnapshot({ key: requestKey, error: error instanceof AdminApiError ? error.message : "Applications could not be loaded. Check your connection and try again." });
    });
    return () => { active = false; controller.abort(); };
  }, [authStatus, requestKey, logout, router]);

  useEffect(() => { if (selected && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [selected]);

  function openApplication(application: Application) {
    setSelected(application); setDraftStatus(application.status); setSaveError(""); setSaveNotice("");
  }
  function closeDetails() { dialog.current?.close(); setSelected(null); }
  async function updateStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || savingRef.current || selected.status === draftStatus) return;
    savingRef.current = true; setSaving(true); setSaveError(""); setSaveNotice("");
    try {
      const result = await adminApi<{ application: Application }>({ method: "PATCH", body: JSON.stringify({ id: selected.id, status: draftStatus }) });
      setSelected(current => current?.id === result.application.id ? result.application : current);
      setSaveNotice(`Status saved as ${statusLabel(result.application.status)}.`);
      setQuery(current => ({ ...current, page: 1 })); setRevision(current => current + 1);
    } catch (error) {
      if (error instanceof AdminApiError && [401, 403].includes(error.status) && !error.code) {
        closeDetails(); void logout(); router.replace("/admin/login");
      } else setSaveError(error instanceof AdminApiError ? error.message : "The status could not be saved. Check your connection and try again.");
    } finally { savingRef.current = false; setSaving(false); }
  }

  if (authStatus === "checking" || authStatus === "unauthenticated") return <main id="admin-main" className="page-width admin-main"><p role="status">{authStatus === "checking" ? "Checking your session…" : "Redirecting to login…"}</p></main>;
  if (authStatus === "error") return <main id="admin-main" className="page-width admin-main"><p role="alert" className="feedback-message feedback-error">{authError}</p><div className="mt-4 flex gap-3"><button className="secondary-button" onClick={retry}>Retry session check</button><button className="secondary-button" onClick={() => void logout()}>Log out</button></div></main>;

  const pageCount = Math.max(1, Math.ceil((results?.count ?? 0) / PAGE_SIZE));
  const portfolio = selected ? safePortfolioUrl(selected.portfolio_url) : null;
  return (
    <main id="admin-main" className="page-width admin-main">
      <div className="admin-page-heading"><div><h1 className="admin-title">Applications</h1><p className="admin-description">Review fictional applicants and manage internship application statuses.</p></div><button className="secondary-button" onClick={() => { closeDetails(); void logout(); }}>Log out</button></div>
      <dl className="admin-stats" aria-label="All application counts" aria-busy={loading}>
        {(["total", ...APPLICATION_STATUSES] as const).map(value => <div key={value}><dt>{statusLabel(value)}</dt><dd>{results ? results.counts[value].toLocaleString() : "—"}</dd></div>)}
      </dl>
      <section className="admin-table-panel" aria-labelledby="application-list-title">
        <div className="admin-list-heading"><h2 id="application-list-title">Application list</h2><button className="text-button" disabled={loading || saving} onClick={() => setRevision(current => current + 1)}>Refresh</button></div>
        <div className="admin-filters">
          <div><label htmlFor="application-search">Search applicants</label><input id="application-search" type="search" className="form-input" placeholder="Name or email" maxLength={200} value={searchInput} onChange={event => setSearchInput(event.target.value)} /></div>
          <div><label htmlFor="domain-filter">Internship domain</label><select id="domain-filter" className="form-input" value={query.domain} onChange={event => setQuery(current => ({ ...current, domain: event.target.value, page: 1 }))}><option value="">All domains</option>{APPLICATION_DOMAINS.map(domain => <option key={domain}>{domain}</option>)}</select></div>
          <div><label htmlFor="status-filter">Status</label><select id="status-filter" className="form-input" value={query.status} onChange={event => setQuery(current => ({ ...current, status: event.target.value as ApplicationStatus | "", page: 1 }))}><option value="">All statuses</option>{APPLICATION_STATUSES.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></div>
          <button className="secondary-button" onClick={() => { setSearchInput(""); setQuery(initialQuery); }}>Clear filters</button>
        </div>
        <div aria-live="polite" aria-atomic="true" className="admin-result-count">{loading ? "Loading applications…" : results ? `${results.count} ${results.count === 1 ? "application" : "applications"} found · Newest first` : "Applications unavailable"}</div>
        {loading ? <p role="status" className="admin-empty">Loading applications…</p> : snapshot.error ? <div className="admin-empty"><p role="alert" className="field-error">{snapshot.error}</p><button className="secondary-button mt-4" onClick={() => setRevision(current => current + 1)}>Try again</button></div> : !results?.applications.length ? <div className="admin-empty"><h3>{query.domain || query.status || query.search ? "No matching applications" : "No applications yet"}</h3><p>{query.domain || query.status || query.search ? "Try another search or clear the filters." : "Fictional applications submitted through the public form will appear here."}</p></div> : (
          <div className="admin-table-scroll" role="region" aria-label="Applications table, scroll horizontally on small screens" tabIndex={0}>
            <table className="admin-table"><caption className="sr-only">Fictional internship applications, newest first</caption><thead><tr><th scope="col">Applicant</th><th scope="col">Domain</th><th scope="col">Status</th><th scope="col">Submitted</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead><tbody>
              {results.applications.map(application => <tr key={application.id}><td><span className="applicant-name">{application.full_name}</span><span className="applicant-email">{application.email}</span></td><td>{application.domain}</td><td><span className={`application-status status-${application.status}`}>{statusLabel(application.status)}</span></td><td><time dateTime={application.created_at}>{displayDate(application.created_at)}</time></td><td><button className="text-button" aria-label={`View details for ${application.full_name}`} onClick={() => openApplication(application)}>View details</button></td></tr>)}
            </tbody></table>
          </div>
        )}
        {results && results.count > 0 && <div className="admin-pagination"><span>Page {query.page} of {pageCount}</span><div className="flex gap-2"><button className="secondary-button" disabled={query.page <= 1 || loading} onClick={() => setQuery(current => ({ ...current, page: current.page - 1 }))}>Previous</button><button className="secondary-button" disabled={query.page >= pageCount || loading} onClick={() => setQuery(current => ({ ...current, page: current.page + 1 }))}>Next</button></div></div>}
      </section>
      {selected && <dialog ref={dialog} className="application-dialog" aria-labelledby="details-title" onClose={() => setSelected(null)}>
        <div className="admin-details-heading"><div><h2 id="details-title">Application details</h2><p>Submitted {displayDate(selected.created_at)}</p></div><button className="secondary-button" onClick={closeDetails}>Close</button></div>
        <dl className="application-details">
          <div><dt>Full name</dt><dd>{selected.full_name}</dd></div><div><dt>Email address</dt><dd>{selected.email}</dd></div>
          <div><dt>Internship domain</dt><dd>{selected.domain}</dd></div><div><dt>Education</dt><dd>{selected.education || "Not provided"}</dd></div>
          <div className="details-wide"><dt>Technical skills</dt><dd>{selected.skills || "Not provided"}</dd></div>
          <div className="details-wide"><dt>Portfolio URL</dt><dd>{portfolio ? <a href={portfolio} target="_blank" rel="noopener noreferrer" className="text-button">{selected.portfolio_url}</a> : selected.portfolio_url || "Not provided"}</dd></div>
          <div className="details-wide"><dt>Motivation</dt><dd className="whitespace-pre-wrap">{selected.motivation || "Not provided"}</dd></div>
        </dl>
        <form onSubmit={updateStatus} className="admin-status-form" aria-busy={saving}>
          <div><label htmlFor="application-status">Application status</label><select id="application-status" className="form-input" value={draftStatus} disabled={saving} onChange={event => setDraftStatus(event.target.value as ApplicationStatus)}>{APPLICATION_STATUSES.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></div>
          <button className="submit-button" type="submit" disabled={saving || selected.status === draftStatus}>{saving ? "Saving…" : "Save status"}</button>
        </form>
        <div aria-live="polite" aria-atomic="true">{saveError && <p role="alert" className="field-error mt-3">{saveError}</p>}{saveNotice && <p role="status" className="admin-save-notice">{saveNotice}</p>}</div>
      </dialog>}
    </main>
  );
}
