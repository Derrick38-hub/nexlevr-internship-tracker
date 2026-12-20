import type { Metadata } from "next";
import { Geist, Playfair_Display } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: "700", style: "italic", variable: "--font-playfair", display: "swap" });

export const metadata: Metadata = {
  title: "Nexlevr | Internship Application Demo",
  description: "Explore the Nexlevr internship application demonstration. Fictional test data only; this is not a real hiring process.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${playfair.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
