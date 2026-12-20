import type { Metadata } from "next";
import Link from "next/link";
import { AdminSessionProvider } from "./admin-session";

export const metadata: Metadata = { title: "Nexlevr | Admin portal", robots: { index: false, follow: false } };
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminSessionProvider>
      <div className="portal">
        <a href="#admin-main" className="skip-link">Skip to main content</a>
        <header className="site-header"><nav className="page-width flex h-16 items-center justify-between" aria-label="Admin navigation"><Link href="/" className="brand">Nexlevr</Link><Link href="/" className="text-[13px]">Public application form</Link></nav></header>
        {children}
        <footer className="page-width site-footer">Independent internship prototype · Test data only</footer>
      </div>
    </AdminSessionProvider>
  );
}
