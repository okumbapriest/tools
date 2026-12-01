'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'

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
  const [menuOpen, setMenuOpen] = useState(false)
  const isAdmin = portal === 'admin'

  return (
    <div className="portal-shell">
      {menuOpen && (
        <button
          type="button"
          className="portal-mobile-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={menuOpen ? 'portal-sidebar is-open' : 'portal-sidebar'} id="portal-navigation">
        <div className="portal-brand">
          <div className="portal-logo" aria-hidden="true">
            <Image src="/building-safety-logo.png" alt="" width={224} height={212} priority />
          </div>
          <div className="portal-brand-name">TOOLROOM</div>
          <div className="portal-brand-subtitle">{isAdmin ? 'ADMIN PORTAL' : 'STOREKEEPER PORTAL'}</div>
        </div>
        <nav className="portal-nav" aria-label={isAdmin ? 'Admin navigation' : 'Storekeeper navigation'}>
          {navItems.map((item) => {
            const active = pathname === item.href || (item.href !== '/admin/dashboard' && item.href !== '/storekeeper/dashboard' && pathname.startsWith(item.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? 'portal-nav-link active' : 'portal-nav-link'}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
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
          <button
            type="button"
            className="portal-mobile-menu-button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="portal-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
            </svg>
          </button>
          {isAdmin ? (
            <div className="portal-role-chip">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 3.5 5.5v6.2c0 5.1 3.6 8.6 8.5 10.3 4.9-1.7 8.5-5.2 8.5-10.3V5.5L12 2Zm-1.1 14.5-3.4-3.4 1.5-1.5 1.9 1.9 4.2-4.2 1.5 1.5-5.7 5.7Z"/></svg>
              <span>Admin</span><span className="portal-chevron">⌄</span>
            </div>
          ) : (
            <div className="portal-user">
              <div className="portal-avatar">{displayName.charAt(0).toUpperCase()}</div>
              <div className="portal-user-copy"><strong>{displayName}</strong><span>Storekeeper</span></div>
              <span className="portal-chevron">⌄</span>
            </div>
          )}
        </header>
        <div className="portal-content">{children}</div>
      </main>
      <footer className="portal-footer">
        <span>© 2026 TOOLROOM. All rights reserved.</span>
        <span className="portal-footer-credit">Designed &amp; Developed by <a href="https://rumiweb.co.ke/" target="_blank" rel="noopener noreferrer">RUMI (rumiweb.co.ke)</a></span>
      </footer>
    </div>
  )
}
