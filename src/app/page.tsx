
import { redirect } from 'next/navigation'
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
            <svg
              viewBox="0 0 48 48"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M24 4 43 15v18L24 44 5 33V15L24 4Z" />
              <path d="m5 15 19 11 19-11" />
              <path d="M24 26v18" />
              <path d="m14 9 19 11v11" />
            </svg>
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
          <span className="login-status-dot" />
          SYSTEM SECURE
          <span className="login-footer-divider">•</span>
          EVERY TOOL ACCOUNTED FOR
        </footer>
      </div>
    </main>
  )
}
