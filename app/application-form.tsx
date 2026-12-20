"use client";

import { useRef, useState, type FormEvent } from "react";
import { createPublicSubmissionClient } from "@/lib/supabase-public";

const domains = ["Web Development", "UI/UX Design", "Data Science", "Artificial Intelligence", "Digital Marketing", "Business Development"];
type Field = "full_name" | "email" | "domain" | "education" | "skills" | "portfolio_url" | "motivation";
type Errors = Partial<Record<Field, string>>;

export default function ApplicationForm() {
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errors, setErrors] = useState<Errors>({});
  const [errorMessage, setErrorMessage] = useState("");
  const busy = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (name: Field) => String(data.get(name) ?? "").trim();
    // Explicit allowlist: database defaults own id, status, and created_at.
    const application = {
      full_name: value("full_name"), email: value("email"), domain: value("domain"),
      education: value("education"), skills: value("skills"),
      portfolio_url: value("portfolio_url"), motivation: value("motivation"),
    };
    const nextErrors: Errors = {};
    if (!application.full_name) nextErrors.full_name = "Enter a fictional full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(application.email)) nextErrors.email = "Enter a valid test email, such as alex@example.com.";
    if (!domains.includes(application.domain)) nextErrors.domain = "Choose an internship domain.";
    if (application.portfolio_url) {
      try {
        const url = new URL(application.portfolio_url);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch { nextErrors.portfolio_url = "Enter a full http:// or https:// URL, or leave this blank."; }
    }
    setErrors(nextErrors);
    setErrorMessage("");
    setState("idle");
    if (Object.keys(nextErrors).length) {
      form.querySelector<HTMLElement>(`[name="${Object.keys(nextErrors)[0]}"]`)?.focus();
      return;
    }
    busy.current = true;
    setState("loading");
    try {
      const client = createPublicSubmissionClient();
      const { error } = await client.schema("public").from("applications").insert(application);
      if (error) throw error;
      form.reset();
      setState("success");
    } catch (error) {
      // Never log the client, request headers, payload, or raw server details.
      const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
        ? error.code.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "";
      setErrorMessage(error instanceof Error && error.message.startsWith("Supabase configuration:")
        ? error.message
        : code ? `Submission failed (code ${code}). Please contact the demo maintainer.`
          : "Check your connection and try again. If this continues, the demo may be temporarily unavailable.");
      setState("error");
    } finally {
      busy.current = false;
      requestAnimationFrame(() => feedback.current?.focus());
    }
  }

  function field(name: Field, label: string, placeholder: string, options: { required?: boolean; type?: string; multiline?: boolean; maxLength?: number } = {}) {
    const props = {
      id: name, name, placeholder, required: options.required, maxLength: options.maxLength ?? 200,
      "aria-invalid": Boolean(errors[name]), "aria-describedby": errors[name] ? `${name}-error` : undefined,
      className: "form-input", autoComplete: "off",
    };
    return <div><label htmlFor={name}>{label} {options.required ? <span className="required-mark">*</span> : <span className="optional">Optional</span>}</label>{options.multiline ? <textarea {...props} rows={3} /> : <input {...props} type={options.type ?? "text"} />}{errors[name] && <p id={`${name}-error`} className="field-error">{errors[name]}</p>}</div>;
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={state === "loading"}>
      <fieldset disabled={state === "loading"} className="space-y-4 disabled:opacity-65">
        <legend className="sr-only">Fictional internship applicant details</legend>
        <div className="grid gap-4 sm:grid-cols-2">{field("full_name", "Full name", "Alex Morgan", { required: true })}{field("email", "Email address", "alex@example.com", { required: true, type: "email", maxLength: 254 })}</div>
        <div><label htmlFor="domain">Internship domain <span className="required-mark">*</span></label><select id="domain" name="domain" required defaultValue="" className="form-input" aria-invalid={Boolean(errors.domain)} aria-describedby={errors.domain ? "domain-error" : undefined}><option value="" disabled>Select your area of interest</option>{domains.map(domain => <option key={domain}>{domain}</option>)}</select>{errors.domain && <p id="domain-error" className="field-error">{errors.domain}</p>}</div>
        <div className="grid gap-4 sm:grid-cols-2">{field("education", "Education", "e.g. BSc Computer Science")}
        {field("skills", "Technical skills", "e.g. React, Figma, Python", { maxLength: 1000 })}</div>
        {field("portfolio_url", "Portfolio URL", "https://example.com/portfolio", { type: "url", maxLength: 2048 })}
        {field("motivation", "Motivation", "Tell us what your fictional applicant would love to learn…", { multiline: true, maxLength: 3000 })}
        <div className="flex justify-end"><button type="submit" className="submit-button">{state === "loading" ? "Submitting application…" : "Submit application"}</button></div>
      </fieldset>
      <div ref={feedback} tabIndex={-1} aria-live="polite" aria-atomic="true" className="feedback">
        {state === "success" && <p role="status" className="feedback-message"><strong>Test application received.</strong> Thanks for exploring the Nexlevr demo. This is a fictional submission; no hiring process will follow.</p>}
        {state === "error" && <p role="alert" className="feedback-message feedback-error">We couldn’t confirm your submission. Your entries are still here. {errorMessage}</p>}
      </div>
      <noscript><p className="field-error">JavaScript is required to submit this demonstration form.</p></noscript>
    </form>
  );
}

