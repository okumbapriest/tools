-- Allow the server-side Supabase service-role client to create and roll back
-- Toolroom profile rows during administrator-managed account provisioning.
-- This does not grant profile access to anon or authenticated users.
GRANT USAGE ON SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.users
TO service_role;
