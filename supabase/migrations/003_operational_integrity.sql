-- Toolroom operational integrity: atomic issues/returns and item-level custody balances.
ALTER TABLE public.return_items
  ADD COLUMN IF NOT EXISTS issue_item_id uuid REFERENCES public.issue_items(id);

-- Link existing return rows to their originating issue item where the match is unambiguous.
UPDATE public.return_items ri
SET issue_item_id = (
  SELECT ii.id
  FROM public.issue_items ii
  JOIN public.returns r ON r.id = ri.return_id
  WHERE ii.issue_id = r.issue_id
    AND ii.tool_id = ri.tool_id
  ORDER BY ii.id
  LIMIT 1
)
WHERE ri.issue_item_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_return_items_issue_item_id
  ON public.return_items(issue_item_id);

CREATE OR REPLACE FUNCTION public.reconcile_toolroom_item_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_tool_id uuid;
  v_issue_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'issue_items' THEN
    v_tool_id := COALESCE(NEW.tool_id, OLD.tool_id);
    v_issue_id := COALESCE(NEW.issue_id, OLD.issue_id);
  ELSE
    SELECT ii.tool_id, ii.issue_id INTO v_tool_id, v_issue_id
    FROM public.issue_items ii
    WHERE ii.id = COALESCE(NEW.issue_item_id, OLD.issue_item_id);
  END IF;

  IF v_tool_id IS NOT NULL THEN
    -- Keep damaged and repair stock quarantined when returned from a worker.
    IF TG_TABLE_NAME = 'return_items' THEN
      UPDATE public.tools
      SET damaged_quantity = GREATEST(0, damaged_quantity
        - CASE WHEN TG_OP IN ('UPDATE','DELETE') AND OLD.condition = 'damaged' THEN OLD.quantity_returned ELSE 0 END
        + CASE WHEN TG_OP IN ('INSERT','UPDATE') AND NEW.condition = 'damaged' THEN NEW.quantity_returned ELSE 0 END),
      under_repair_quantity = GREATEST(0, under_repair_quantity
        - CASE WHEN TG_OP IN ('UPDATE','DELETE') AND OLD.condition = 'needs_repair' THEN OLD.quantity_returned ELSE 0 END
        + CASE WHEN TG_OP IN ('INSERT','UPDATE') AND NEW.condition = 'needs_repair' THEN NEW.quantity_returned ELSE 0 END)
      WHERE id = v_tool_id;
    END IF;

    UPDATE public.tools t
    SET issued_quantity = GREATEST(0, COALESCE((
      SELECT SUM(ii.quantity - COALESCE((
        SELECT SUM(ri.quantity_returned)
        FROM public.return_items ri
        WHERE ri.issue_item_id = ii.id
      ), 0))
      FROM public.issue_items ii
      JOIN public.issues i ON i.id = ii.issue_id
      WHERE ii.tool_id = t.id
        AND i.status IN ('issued', 'partially_returned', 'transferred')
    ), 0)),
    available_quantity = GREATEST(0, t.total_quantity
      - GREATEST(0, COALESCE((
        SELECT SUM(ii.quantity - COALESCE((
          SELECT SUM(ri.quantity_returned)
          FROM public.return_items ri WHERE ri.issue_item_id = ii.id
        ), 0))
        FROM public.issue_items ii
        JOIN public.issues i ON i.id = ii.issue_id
        WHERE ii.tool_id = t.id
          AND i.status IN ('issued', 'partially_returned', 'transferred')
      ), 0))
      - t.damaged_quantity - t.under_repair_quantity - t.missing_quantity),
    updated_at = now()
    WHERE t.id = v_tool_id;
  END IF;

  IF v_issue_id IS NOT NULL THEN
    UPDATE public.issues i
    SET status = CASE
      WHEN NOT EXISTS (
        SELECT 1 FROM public.issue_items ii
        WHERE ii.issue_id = i.id
          AND ii.quantity > COALESCE((
            SELECT SUM(ri.quantity_returned)
            FROM public.return_items ri WHERE ri.issue_item_id = ii.id
          ), 0)
      ) THEN 'returned'
      WHEN EXISTS (
        SELECT 1 FROM public.return_items ri
        JOIN public.issue_items ii ON ii.id = ri.issue_item_id
        WHERE ii.issue_id = i.id
      ) THEN 'partially_returned'
      ELSE 'issued'
    END
    WHERE i.id = v_issue_id;
  END IF;

  RETURN NULL;
END;
$$;

-- Drop the actual trigger names so this script can be rerun.
DROP TRIGGER IF EXISTS trg_issue_items_reconcile ON public.issue_items;
DROP TRIGGER IF EXISTS trg_return_items_reconcile ON public.return_items;

CREATE TRIGGER trg_issue_items_reconcile
AFTER INSERT OR UPDATE OR DELETE ON public.issue_items
FOR EACH ROW EXECUTE FUNCTION public.reconcile_toolroom_item_balance();

CREATE TRIGGER trg_return_items_reconcile
AFTER INSERT OR UPDATE OR DELETE ON public.return_items
FOR EACH ROW EXECUTE FUNCTION public.reconcile_toolroom_item_balance();

CREATE OR REPLACE FUNCTION public.create_tool_issue(p_issue jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_issue public.issues;
  v_item jsonb;
  v_ref text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'storekeeper'
  ) THEN
    RAISE EXCEPTION 'Only an active storekeeper can issue tools';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one tool is required';
  END IF;

  v_ref := COALESCE(
    NULLIF(p_issue->>'reference',''),
    'ISSUE-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))
  );

  INSERT INTO public.issues(
    reference, worker_id, storekeeper_id, site_id, work_area,
    expected_return_date, purpose, status
  )
  VALUES (
    v_ref,
    (p_issue->>'worker_id')::uuid,
    v_user,
    NULLIF(p_issue->>'site_id','')::uuid,
    NULLIF(p_issue->>'work_area',''),
    NULLIF(p_issue->>'expected_return_date','')::date,
    NULLIF(p_issue->>'purpose',''),
    'issued'
  )
  RETURNING * INTO v_issue;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF COALESCE((v_item->>'quantity')::integer,0) <= 0 THEN
      RAISE EXCEPTION 'Tool quantities must be greater than zero';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.tools t
      WHERE t.id = (v_item->>'tool_id')::uuid
        AND t.available_quantity >= (v_item->>'quantity')::integer
    ) THEN
      RAISE EXCEPTION 'Insufficient available stock for tool %', v_item->>'tool_id';
    END IF;

    INSERT INTO public.issue_items(issue_id, tool_id, quantity)
    VALUES (
      v_issue.id,
      (v_item->>'tool_id')::uuid,
      (v_item->>'quantity')::integer
    );
  END LOOP;

  RETURN to_jsonb(v_issue);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_tool_return(
  p_issue_id uuid,
  p_items jsonb,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_issue public.issues;
  v_return public.returns;
  v_item record;
  v_remaining integer;
  v_total integer := 0;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user
      AND ur.status = 'active'
      AND r.name = 'storekeeper'
  ) THEN
    RAISE EXCEPTION 'Only an active storekeeper can record returns';
  END IF;

  SELECT * INTO v_issue
  FROM public.issues
  WHERE id = p_issue_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Issue record not found'; END IF;

  IF v_issue.status NOT IN ('issued','partially_returned') THEN
    RAISE EXCEPTION 'This issue has no outstanding tools';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Select at least one item to return';
  END IF;

  INSERT INTO public.returns(
    reference, issue_id, worker_id, storekeeper_id, notes, inspected_by
  )
  VALUES (
    'RETURN-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
    v_issue.id,
    v_issue.worker_id,
    v_user,
    p_notes,
    v_user
  )
  RETURNING * INTO v_return;

  FOR v_item IN
    SELECT *
    FROM jsonb_to_recordset(p_items) AS x(
      issue_item_id uuid,
      quantity_returned integer,
      condition text,
      inspection_notes text
    )
  LOOP
    SELECT ii.quantity - COALESCE((
      SELECT SUM(ri.quantity_returned)
      FROM public.return_items ri
      WHERE ri.issue_item_id = ii.id
    ), 0)
    INTO v_remaining
    FROM public.issue_items ii
    WHERE ii.id = v_item.issue_item_id
      AND ii.issue_id = v_issue.id
    FOR UPDATE OF ii;

    IF v_remaining IS NULL THEN
      RAISE EXCEPTION 'Return item does not belong to this issue';
    END IF;

    IF v_item.quantity_returned IS NULL
       OR v_item.quantity_returned <= 0
       OR v_item.quantity_returned > v_remaining THEN
      RAISE EXCEPTION 'Return quantity exceeds outstanding quantity';
    END IF;

    IF v_item.condition NOT IN ('good','damaged','needs_repair','incomplete') THEN
      RAISE EXCEPTION 'Invalid returned tool condition';
    END IF;

    INSERT INTO public.return_items(
      return_id, issue_item_id, tool_id, quantity_returned, condition, inspection_notes
    )
    SELECT
      v_return.id,
      ii.id,
      ii.tool_id,
      v_item.quantity_returned,
      v_item.condition,
      v_item.inspection_notes
    FROM public.issue_items ii
    WHERE ii.id = v_item.issue_item_id;

    v_total := v_total + v_item.quantity_returned;
  END LOOP;

  IF v_total = 0 THEN RAISE EXCEPTION 'No return quantities recorded'; END IF;

  RETURN to_jsonb(v_return);
END;
$$;

-- The original activity trigger cast CURRENT_USER ('authenticated') to UUID,
-- which fails for normal signed-in users and blocks issue/return transactions.
CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.activity_logs (action, user_id, target_table, target_id, details)
  VALUES (
    TG_ARGV[0]::public.activity_action,
    auth.uid(),
    TG_TABLE_NAME,
    NEW.id,
    to_jsonb(NEW)
  );

  RETURN NEW;
END;
$$;