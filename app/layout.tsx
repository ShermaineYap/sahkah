import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-display" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "SahKah — certificate checks that never reject on their own",
  description: "An accountable agent that verifies Coursera and Credly certificates against the issuer's own page, escalates anything uncertain to a human, and logs every decision.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="brand"><b>SahKah</b><span>sah kah? · is it valid?</span></Link>
            <nav>
              <Link href="/">Check</Link>
              <Link href="/review">Review</Link>
              <Link href="/ledger">Ledger</Link>
              <Link href="/how">How it decides</Link>
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <div className="wrap">
          <footer>
            SahKah reads only the issuer&apos;s public verification page. It confirms that a link matches a claim; it cannot
            confirm that the person submitting is the holder. Every agent decision is disclosed as such and can be undone by a reviewer.
          </footer>
        </div>
      </body>
    </html>
  );
}
