import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'vCISO Coverage Builder + AI Copy Control Plane',
  description: 'Interactive vCISO pricing builder with a guarded, approval-gated AI copy editor.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-indigo-600 text-xs font-bold text-white">vC</span>
              Sentinel vCISO
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              <Link href="/" className="rounded-md px-3 py-1.5 hover:bg-slate-100">Coverage builder</Link>
              <Link href="/control-plane" className="rounded-md px-3 py-1.5 hover:bg-slate-100">Control plane</Link>
              <Link href="/settings" className="rounded-md px-3 py-1.5 hover:bg-slate-100">Settings</Link>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
