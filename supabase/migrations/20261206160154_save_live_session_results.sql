CREATE OR REPLACE FUNCTION public.save_live_session_results(
  p_session_id uuid,
  p_results jsonb,
  p_fl_pilot text DEFAULT '',
  p_ov_pilot text DEFAULT ''
)
RETURNS public.sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_session public.sessions%ROWTYPE;
  v_previous public.sessions%ROWTYPE;
  v_key text;
  v_value jsonb;
  v_pilot text;
  v_seen_pilots text[] := ARRAY[]::text[];
  v_max_position integer;
  v_results jsonb := COALESCE(p_results, '{}'::jsonb);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authenticated user required' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(v_results) <> 'object' THEN
    RAISE EXCEPTION 'session results must be a JSON object';
  END IF;

  SELECT s.* INTO v_session
  FROM public.sessions AS s
  JOIN public.stages AS st ON st.id = s.stage_id
  WHERE s.id = p_session_id
    AND s.committed IS NOT TRUE
    AND st.sort_order >= 10
  FOR UPDATE OF s;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'active, uncommitted session not found';
  END IF;

  v_max_position := CASE v_session.type
    WHEN 'race' THEN 10
    WHEN 'sprint' THEN 5
    WHEN 'qual' THEN 22
    ELSE NULL
  END;
  IF v_max_position IS NULL THEN
    RAISE EXCEPTION 'unsupported session type';
  END IF;

  FOR v_key, v_value IN SELECT key, value FROM jsonb_each(v_results) LOOP
    IF v_key !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'result position is outside the allowed range';
    END IF;
    IF length(v_key) > 2 OR v_key::integer > v_max_position THEN
      RAISE EXCEPTION 'result position is outside the allowed range';
    END IF;
    IF jsonb_typeof(v_value) <> 'string'
       OR btrim(v_value #>> '{}') = ''
       OR length(v_value #>> '{}') > 100 THEN
      RAISE EXCEPTION 'result entries must be non-empty pilot names';
    END IF;
    v_pilot := lower(btrim(v_value #>> '{}'));
    IF v_pilot = ANY(v_seen_pilots) THEN
      RAISE EXCEPTION 'a pilot cannot be listed in more than one result position';
    END IF;
    v_seen_pilots := array_append(v_seen_pilots, v_pilot);
  END LOOP;

  v_previous := v_session;

  UPDATE public.sessions
  SET results = v_results,
      fl_pilot = COALESCE(p_fl_pilot, ''),
      ov_pilot = COALESCE(p_ov_pilot, '')
  WHERE id = p_session_id
  RETURNING * INTO v_session;

  INSERT INTO public.audit_log(action, actor, details)
  VALUES (
    'save_results',
    auth.uid()::text,
    jsonb_build_object(
      'session_id', v_session.id,
      'stage_id', v_session.stage_id,
      'type', v_session.type,
      'source', 'shared_live_results_editor',
      'previous', jsonb_build_object('results', v_previous.results, 'fl_pilot', v_previous.fl_pilot, 'ov_pilot', v_previous.ov_pilot),
      'next', jsonb_build_object('results', v_session.results, 'fl_pilot', v_session.fl_pilot, 'ov_pilot', v_session.ov_pilot)
    )
  );

  RETURN v_session;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_live_session_results(uuid, jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_live_session_results(uuid, jsonb, text, text) TO authenticated;

DO $publication$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'sessions'
     ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.sessions';
  END IF;
END;
$publication$;
