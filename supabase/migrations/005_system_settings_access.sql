GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.system_settings
TO authenticated;

CREATE POLICY storekeepers_read_system_settings
  ON public.system_settings
  FOR SELECT
  USING (
    auth.uid() IN (
      SELECT ur.user_id
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.status = 'active' AND r.name = 'storekeeper'
    )
  );
