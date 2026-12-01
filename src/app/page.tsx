
import { redirect } from 'next/navigation'
import Image from 'next/image'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import LoginForm from '@/components/LoginForm'

export default async function Home() {
  const supabase = await createServerSupabaseClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    const { data: userRole } = await supabase
      .from('user_roles')
      .select('roles(name)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single()

    const role = (userRole as any)?.roles?.name

    if (role === 'admin') {
      redirect('/admin/dashboard')
    }

    if (role === 'storekeeper') {
      redirect('/storekeeper/dashboard')
    }
  }

  return (
    <main className="login-page portal-login-blue">
      <div className="login-hills login-hills-back" />
      <div className="login-hills login-hills-front" />

      <div className="login-container">
        <header className="login-brand">
          <div className="login-logo">
            <Image src="/building-safety-logo.png" alt="" width={224} height={212} priority />
          </div>

          <h1>TOOLROOM</h1>
          <p>CONSTRUCTION TOOL MANAGEMENT</p>
        </header>

        <section className="login-glass-card">
          <div className="login-card-heading">
            <span className="login-eyebrow">WELCOME BACK</span>
            <h2>Sign in to your account</h2>
            <p>Enter your credentials to access your workspace.</p>
          </div>

          <LoginForm />
        </section>

        <footer className="login-footer">
          <div className="login-footer-brand">
            <span className="login-status-dot" />
            SYSTEM SECURE
            <span className="login-footer-divider">•</span>
            EVERY TOOL ACCOUNTED FOR
          </div>
          <div className="login-footer-legal">© 2026 TOOLROOM. All rights reserved.</div>
          <div className="login-footer-credit">Designed &amp; Developed by <a href="https://rumiweb.co.ke/" target="_blank" rel="noopener noreferrer">RUMI (rumiweb.co.ke)</a></div>
        </footer>
      </div>
    </main>
  )
}
