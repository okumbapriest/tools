'use server'

import { redirect } from 'next/navigation'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createServerSupabaseClient()
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) redirect('/?error=invalid_credentials')

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/?error=invalid_credentials')

  const { data: userRole } = await supabase
    .from('user_roles')
    .select('roles(name)')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  const role = (userRole as any)?.roles?.name
  if (role === 'admin') redirect('/admin/dashboard')
  if (role === 'storekeeper') redirect('/storekeeper/dashboard')

  await supabase.auth.signOut()
  redirect('/?error=role_missing')
}

/** Creates a login and appoints it as the single active storekeeper. */
export async function createStorekeeperAccount(formData: FormData) {
  const supabase = await createServerSupabaseClient()
  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (!adminUser) return { error: 'You must be signed in as an administrator.' }

  const { data: adminRole } = await supabase
    .from('user_roles')
    .select('roles(name)')
    .eq('user_id', adminUser.id)
    .eq('status', 'active')
    .single()
  if ((adminRole as any)?.roles?.name !== 'admin') {
    return { error: 'Only an active administrator can create a storekeeper account.' }
  }

  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const fullName = String(formData.get('full_name') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' }
  if (password.length < 10) return { error: 'The temporary password must be at least 10 characters.' }
  if (fullName.length > 200) return { error: 'The name must be 200 characters or fewer.' }

  let adminClient: ReturnType<typeof createSupabaseAdminClient>
  try {
    adminClient = createSupabaseAdminClient()
  } catch {
    return { error: 'Storekeeper account creation is not configured. Check the Cloudflare SUPABASE_SERVICE_ROLE_KEY secret.' }
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : {},
  })
  if (createError || !created.user) {
    return { error: createError?.message ?? 'Unable to create the authentication account.' }
  }

  const userId = created.user.id
  // The auth.users INSERT trigger creates public.users automatically.
  // Update the trigger-created profile instead of inserting the same UUID again.
  const { error: profileError } = await adminClient
    .from('users')
    .update({
      email,
      full_name: fullName || created.user.user_metadata?.full_name || null,
      is_active: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)

  if (profileError) {
    await adminClient.auth.admin.deleteUser(userId)
    return { error: `The Toolroom profile could not be updated: ${profileError.message}` }
  }

  const { error: appointmentError } = await supabase.rpc('appoint_storekeeper', { p_user_id: userId })
  if (appointmentError) {
    await adminClient.from('users').delete().eq('id', userId)
    await adminClient.auth.admin.deleteUser(userId)
    return { error: `The account could not be appointed as storekeeper: ${appointmentError.message}` }
  }

  return { success: `${email} has been created and appointed as the active storekeeper. They can change the temporary password after signing in.` }
}

/** Allows a signed-in active storekeeper to change only their own password. */
export async function changeStorekeeperPassword(formData: FormData) {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Your session has expired. Sign in again.' }

  const { data: roleData } = await supabase
    .from('user_roles')
    .select('roles(name)')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  if ((roleData as any)?.roles?.name !== 'storekeeper') {
    return { error: 'Only the active storekeeper can change a storekeeper password here.' }
  }

  const password = String(formData.get('new_password') ?? '')
  const confirmation = String(formData.get('confirm_password') ?? '')
  if (password.length < 10) return { error: 'Your new password must be at least 10 characters.' }
  if (password !== confirmation) return { error: 'The password confirmation does not match.' }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: error.message }
  return { success: 'Your password has been changed successfully.' }
}
