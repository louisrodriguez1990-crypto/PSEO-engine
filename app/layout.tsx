import type { Metadata } from 'next'
import Link from 'next/link'
import './globals.css'

export const metadata: Metadata = {
  title: 'pSEO Engine',
  description: 'Programmatic SEO at scale — discover keyword gaps, generate 10k+ AEO-optimized pages, deploy to Vercel.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-950 text-gray-100 min-h-screen" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}>
        <div className="flex min-h-screen">
          {/* Sidebar */}
          <aside className="w-60 shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col">
            <div className="px-6 py-5 border-b border-slate-800">
              <Link href="/" className="flex items-center gap-2">
                <span className="text-blue-400 text-xl font-bold">⚡</span>
                <span className="font-semibold text-lg text-white tracking-tight">pSEO Engine</span>
              </Link>
              <p className="text-xs text-slate-500 mt-1">10k pages, one click</p>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              <Link
                href="/"
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
              >
                <span>🏠</span>
                <span>Dashboard</span>
              </Link>
              <Link
                href="/"
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
              >
                <span>➕</span>
                <span>New Project</span>
              </Link>
            </nav>
            <div className="px-4 py-4 border-t border-slate-800">
              <div className="text-xs text-slate-500">
                <p>Models</p>
                <p className="text-slate-400 mt-1">Claude Sonnet · DeepSeek V3</p>
              </div>
            </div>
          </aside>

          {/* Main content */}
          <main className="flex-1 min-w-0 overflow-auto">
            {children}
          </main>
        </div>
      </body>
    </html>
  )
}
