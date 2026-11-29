'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

export type PortalNavItem = { label: string; href: string; icon: string }

export default function PortalShell({
  portal,
  displayName,
  email,
  navItems,
  signOut,
  children,
}: {
  portal: 'admin' | 'storekeeper'
  displayName: string
  email?: string | null
  navItems: PortalNavItem[]
  signOut: () => Promise<void>
  children: ReactNode
}) {
  const pathname = usePathname()
  const isAdmin = portal === 'admin'

  return (
    <div className="portal-shell">
      <aside className="portal-sidebar">
        <div className="portal-brand">
          <div className="portal-logo" aria-hidden="true">
            {isAdmin ? (
              <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path d="M10 28h44l-5-9H15l-5 9Z" fill="currentColor"/>
                <path d="M20 18c1-8 6-13 12-13s11 5 12 13M27 7v13m10-13v13" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
                <path d="M16 29v25h32V29M8 54h48M22 36h8v8h-8zm12 0h8v8h-8zM27 54v-8h10v8" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round"/>
              </svg>
            ) : (
              <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path d="M8 27h40l-5-9H13l-5 9Z" fill="currentColor"/>
                <path d="M18 17c1-7 6-12 12-12s11 5 12 12M25 7v12m10-12v12" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
                <path d="M16 28v8h24v-8M8 36h40" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round"/>
                <path d="M42 35a12 12 0 0 1 13 12l-5 5-7-7-5 5-4-4 5-5-7-7 5-5a12 12 0 0 1 5 6Z" fill="currentColor"/>
                <path d="m24 48 11-11 5 5-11 11H24v-5Z" fill="currentColor"/>
              </svg>
            )}
          </div>
          <div className="portal-brand-name">TOOLROOM</div>
          <div className="portal-brand-subtitle">{isAdmin ? 'ADMIN PORTAL' : 'STOREKEEPER PORTAL'}</div>
        </div>
        <nav className="portal-nav" aria-label={isAdmin ? 'Admin navigation' : 'Storekeeper navigation'}>
          {navItems.map((item) => {
            const active = pathname === item.href || (item.href !== '/admin/dashboard' && item.href !== '/storekeeper/dashboard' && pathname.startsWith(item.href))
            return (
              <Link key={item.href} href={item.href} className={active ? 'portal-nav-link active' : 'portal-nav-link'} aria-current={active ? 'page' : undefined}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={item.icon}/></svg>
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
        <form action={signOut} className="portal-logout">
          <button type="submit" className="portal-nav-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m9-9h6a2 2 0 012 2v14a2 2 0 01-2 2h-6"/></svg>
            <span>Logout</span>
          </button>
        </form>
      </aside>
      <main className="portal-main">
        <header className="portal-topbar">
          {isAdmin ? (
            <div className="portal-role-chip">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 3.5 5.5v6.2c0 5.1 3.6 8.6 8.5 10.3 4.9-1.7 8.5-5.2 8.5-10.3V5.5L12 2Zm-1.1 14.5-3.4-3.4 1.5-1.5 1.9 1.9 4.2-4.2 1.5 1.5-5.7 5.7Z"/></svg>
              <span>Admin</span><span className="portal-chevron">⌄</span>
            </div>
          ) : (
            <div className="portal-user">
              <div className="portal-avatar" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="24" fill="#dceaff"/><circle cx="24" cy="17" r="9" fill="#2563eb"/><path d="M7 43c1-10 8-15 17-15s16 5 17 15" fill="#1d4ed8"/></svg></div>
              <div className="portal-user-copy"><strong>{displayName}</strong><span>Storekeeper</span></div>
              <span className="portal-chevron">⌄</span>
            </div>
          )}
        </header>
        <div className="portal-content">{children}</div>
      </main>
      <footer className="portal-footer">
        <span className="portal-footer-brand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11h18l-2-4H5l-2 4Zm4-5c1-3 3-4 5-4s4 1 5 4M9 2v4m6-4v4M5 12v8h14v-8M2 20h20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>TOOLROOM</span><span className="portal-footer-separator">|</span>
        <span>Construction Tool Management System</span><small>v1.0.0</small>
      </footer>
    </div>
  )
}
