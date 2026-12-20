import Link from "next/link";
import ApplicationForm from "./application-form";

export default function Home() {
  return (
    <div className="portal">
      <a href="#application-title" className="skip-link">Skip to application</a>
      <header className="site-header">
        <nav className="page-width flex h-16 items-center justify-between" aria-label="Main navigation">
          <Link href="/" className="brand" aria-label="Nexlevr home">Nexlevr</Link>
          <Link href="/admin/login" className="text-[13px]">Admin Login</Link>
        </nav>
      </header>
      <main className="page-width application-layout">
        <section className="intro" aria-labelledby="intro-title">
          <h1 id="intro-title">Big ideas.<br />Fresh minds.<br /><span>New possibilities.</span></h1>
          <p>Explore your next step with Nexlevr. Try out the internship application experience, one idea at a time.</p>
          <p className="demo-notice">This is an internship demonstration, not a real hiring process. Please submit fictional test data only.</p>
        </section>
        <section className="application-panel" aria-labelledby="application-title">
          <div className="form-heading">
            <h2 id="application-title" tabIndex={-1}>Internship application</h2>
            <p>Use fictional details. Fields marked <span className="required-mark">*</span> are required.</p>
          </div>
          <ApplicationForm />
        </section>
      </main>
      <footer className="page-width site-footer">Independent internship prototype · Test data only</footer>
    </div>
  );
}
