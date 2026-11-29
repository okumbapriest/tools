
'use server'

import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createServerSupabaseClient()

  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase()

  const password = String(formData.get('password') ?? '')

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    redirect('/?error=invalid_credentials')
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/?error=invalid_credentials')
  }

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

  await supabase.auth.signOut()

  redirect('/?error=role_missing')
}
