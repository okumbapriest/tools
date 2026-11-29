CREATE TABLE IF NOT EXISTS public.system_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL,
  updated_by uuid REFERENCES public.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY admins_manage_system_settings
  ON public.system_settings
  FOR ALL
  USING (
    auth.uid() IN (
      SELECT ur.user_id
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.status = 'active' AND r.name = 'admin'
    )
  )
  WITH CHECK (
    auth.uid() IN (
      SELECT ur.user_id
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.status = 'active' AND r.name = 'admin'
    )
  );

CREATE OR REPLACE FUNCTION public.appoint_storekeeper(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_role_id uuid;
  v_assignment public.user_roles;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'admin'
  ) THEN
    RAISE EXCEPTION 'Only an active admin can appoint a storekeeper';
  END IF;

  SELECT id INTO v_role_id FROM public.roles WHERE name = 'storekeeper';
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Storekeeper role is not configured'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Selected user does not exist';
  END IF;

  UPDATE public.user_roles
  SET status = 'removed'
  WHERE role_id = v_role_id AND status = 'active' AND user_id <> p_user_id;

  INSERT INTO public.user_roles (user_id, role_id, appointed_by, status, appointed_at)
  VALUES (p_user_id, v_role_id, v_user, 'active', now())
  ON CONFLICT (user_id, role_id) DO UPDATE
  SET appointed_by = EXCLUDED.appointed_by,
      status = 'active',
      appointed_at = EXCLUDED.appointed_at
  RETURNING * INTO v_assignment;

  INSERT INTO public.activity_logs (action, user_id, target_table, target_id, details)
  VALUES ('storekeeper_changed', v_user, 'user_roles', v_assignment.id, jsonb_build_object('user_id', p_user_id));

  RETURN to_jsonb(v_assignment);
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_storekeeper(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_role_id uuid;
  v_assignment public.user_roles;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'admin'
  ) THEN
    RAISE EXCEPTION 'Only an active admin can remove storekeeper access';
  END IF;

  SELECT id INTO v_role_id FROM public.roles WHERE name = 'storekeeper';
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Storekeeper role is not configured'; END IF;

  UPDATE public.user_roles
  SET status = 'removed'
  WHERE user_id = p_user_id AND role_id = v_role_id AND status = 'active'
  RETURNING * INTO v_assignment;

  IF NOT FOUND THEN RAISE EXCEPTION 'User does not have active storekeeper access'; END IF;

  INSERT INTO public.activity_logs (action, user_id, target_table, target_id, details)
  VALUES ('storekeeper_changed', v_user, 'user_roles', v_assignment.id, jsonb_build_object('user_id', p_user_id, 'status', 'removed'));

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_tool_transfer(
  p_issue_id uuid,
  p_to_worker_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_issue public.issues;
  v_item record;
  v_remaining integer;
  v_transfers jsonb := '[]'::jsonb;
  v_transfer public.transfers;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'storekeeper'
  ) THEN
    RAISE EXCEPTION 'Only an active storekeeper can create transfers';
  END IF;

  SELECT * INTO v_issue
  FROM public.issues
  WHERE id = p_issue_id
  FOR UPDATE;

  IF NOT FOUND OR v_issue.status NOT IN ('issued', 'partially_returned') THEN
    RAISE EXCEPTION 'Issue has no transferable tools';
  END IF;

  IF p_to_worker_id = v_issue.worker_id OR NOT EXISTS (
    SELECT 1 FROM public.workers
    WHERE id = p_to_worker_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Select a different active worker as the new holder';
  END IF;

  FOR v_item IN
    SELECT ii.id, ii.quantity, ii.tool_id
    FROM public.issue_items ii
    WHERE ii.issue_id = v_issue.id
    ORDER BY ii.id
    FOR UPDATE
  LOOP
    SELECT v_item.quantity - COALESCE(SUM(ri.quantity_returned), 0)
    INTO v_remaining
    FROM public.return_items ri
    WHERE ri.issue_item_id = v_item.id;

    IF v_remaining > 0 THEN
      IF EXISTS (
        SELECT 1 FROM public.transfers t
        WHERE t.issue_item_id = v_item.id
          AND t.acknowledged_by_new_holder_at IS NULL
      ) THEN
        RAISE EXCEPTION 'This issue already has a transfer awaiting acknowledgement';
      END IF;

      INSERT INTO public.transfers (
        reference, issue_item_id, from_worker_id, to_worker_id, site_id,
        transfer_reason, confirmed_by_storekeeper_at
      )
      SELECT
        'TRANSFER-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
        v_item.id,
        v_issue.worker_id,
        p_to_worker_id,
        w.assigned_site_id,
        NULLIF(trim(p_reason), ''),
        now()
      FROM public.workers w
      WHERE w.id = p_to_worker_id
      RETURNING * INTO v_transfer;

      v_transfers := v_transfers || jsonb_build_array(to_jsonb(v_transfer));
    END IF;
  END LOOP;

  IF jsonb_array_length(v_transfers) = 0 THEN
    RAISE EXCEPTION 'Issue has no outstanding items to transfer';
  END IF;

  RETURN v_transfers;
END;
$$;

CREATE OR REPLACE FUNCTION public.acknowledge_tool_transfer(p_transfer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_transfer public.transfers;
  v_issue_id uuid;
  v_acknowledged_at timestamptz := now();
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'storekeeper'
  ) THEN
    RAISE EXCEPTION 'Only an active storekeeper can record a witnessed acknowledgement';
  END IF;

  SELECT t.* INTO v_transfer
  FROM public.transfers t
  JOIN public.issue_items ii ON ii.id = t.issue_item_id
  WHERE t.id = p_transfer_id
  FOR UPDATE OF t;

  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer record not found'; END IF;
  IF v_transfer.confirmed_by_storekeeper_at IS NULL THEN
    RAISE EXCEPTION 'Transfer must be confirmed by the storekeeper first';
  END IF;
  IF v_transfer.acknowledged_by_new_holder_at IS NOT NULL THEN
    RAISE EXCEPTION 'Transfer has already been acknowledged';
  END IF;

  SELECT ii.issue_id INTO v_issue_id
  FROM public.issue_items ii
  WHERE ii.id = v_transfer.issue_item_id;

  PERFORM 1 FROM public.issues WHERE id = v_issue_id FOR UPDATE;

  UPDATE public.transfers t
  SET acknowledged_by_new_holder_at = v_acknowledged_at
  WHERE t.acknowledged_by_new_holder_at IS NULL
    AND t.from_worker_id = v_transfer.from_worker_id
    AND t.to_worker_id = v_transfer.to_worker_id
    AND t.issue_item_id IN (
      SELECT ii.id FROM public.issue_items ii WHERE ii.issue_id = v_issue_id
    );

  UPDATE public.issues
  SET worker_id = v_transfer.to_worker_id,
      site_id = COALESCE(v_transfer.site_id, site_id)
  WHERE id = v_issue_id;

  SELECT * INTO v_transfer FROM public.transfers WHERE id = p_transfer_id;

  INSERT INTO public.activity_logs (action, user_id, target_table, target_id, details)
  VALUES (
    'tool_transferred',
    v_user,
    'transfers',
    v_transfer.id,
    jsonb_build_object('reference', v_transfer.reference, 'from_worker_id', v_transfer.from_worker_id, 'to_worker_id', v_transfer.to_worker_id)
  );

  RETURN to_jsonb(v_transfer);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_damage_report(
  p_tool_id uuid,
  p_worker_id uuid,
  p_site_id uuid,
  p_description text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_record public.damage_records;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'storekeeper'
  ) THEN
    RAISE EXCEPTION 'Only an active storekeeper can report damage';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.tools WHERE id = p_tool_id) THEN
    RAISE EXCEPTION 'Tool not found';
  END IF;

  INSERT INTO public.damage_records (
    tool_id, reported_by, worker_id, site_id, damage_description
  )
  VALUES (
    p_tool_id, v_user, p_worker_id, p_site_id, NULLIF(trim(p_description), '')
  )
  RETURNING * INTO v_record;

  INSERT INTO public.activity_logs (action, user_id, target_table, target_id, details)
  VALUES (
    'damage_reported',
    v_user,
    'damage_records',
    v_record.id,
    jsonb_build_object('tool_id', p_tool_id, 'description', p_description)
  );

  RETURN to_jsonb(v_record);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_damage_status(
  p_damage_record_id uuid,
  p_status public.damage_status
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_record public.damage_records;
  v_repair public.repairs;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'storekeeper'
  ) THEN
    RAISE EXCEPTION 'Only an active storekeeper can update damage status';
  END IF;

  UPDATE public.damage_records
  SET status = p_status
  WHERE id = p_damage_record_id
  RETURNING * INTO v_record;

  IF NOT FOUND THEN RAISE EXCEPTION 'Damage record not found'; END IF;

  IF p_status = 'under_repair' THEN
    SELECT * INTO v_repair
    FROM public.repairs
    WHERE damage_record_id = p_damage_record_id
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.repairs
      SET status = 'in_progress', started_at = COALESCE(started_at, now())
      WHERE id = v_repair.id;
    ELSE
      INSERT INTO public.repairs (damage_record_id, tool_id, issue_type, status, reported_by, started_at)
      VALUES (v_record.id, v_record.tool_id, v_record.damage_description, 'in_progress', v_record.reported_by, now());
    END IF;
  ELSIF p_status = 'resolved' THEN
    UPDATE public.repairs
    SET status = 'completed', completed_at = COALESCE(completed_at, now())
    WHERE damage_record_id = p_damage_record_id AND status <> 'completed';
  ELSIF p_status = 'written_off' THEN
    UPDATE public.repairs
    SET status = 'cancelled'
    WHERE damage_record_id = p_damage_record_id AND status IN ('pending', 'in_progress');
  END IF;

  RETURN to_jsonb(v_record);
END;
$$;
