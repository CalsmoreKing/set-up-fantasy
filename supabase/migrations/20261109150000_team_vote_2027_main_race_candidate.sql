-- Team ballot for the 2027 main-race candidate. This migration is intentionally
-- This migration creates only the 2027 ballot schema/RPCs; opening the ballot is a separate one-time RPC action.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.rule_vote_2027 (
  id smallint PRIMARY KEY CHECK (id = 1),
  candidate_id text NOT NULL UNIQUE,
  candidate_title text NOT NULL,
  rules_text text NOT NULL,
  rules_config jsonb NOT NULL,
  candidate_hash text NOT NULL,
  roster_season_label text NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('open','paused','closed')),
  last_paused_at timestamptz,
  closed_at timestamptz,
  final_result jsonb,
  CHECK ((status IN ('open','paused') AND closed_at IS NULL AND final_result IS NULL)
      OR (status = 'closed' AND closed_at IS NOT NULL AND final_result IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.rule_vote_2027_electors (
  vote_id smallint NOT NULL REFERENCES public.rule_vote_2027(id) ON DELETE RESTRICT,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  auth_user_id uuid NOT NULL,
  player_name text NOT NULL,
  team_name text NOT NULL,
  PRIMARY KEY (vote_id, player_id),
  UNIQUE (vote_id, auth_user_id)
);

CREATE TABLE IF NOT EXISTS public.rule_vote_2027_ballots (
  vote_id smallint NOT NULL,
  player_id uuid NOT NULL,
  choice text NOT NULL CHECK (choice IN ('yes','no')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (vote_id, player_id),
  FOREIGN KEY (vote_id, player_id) REFERENCES public.rule_vote_2027_electors(vote_id, player_id) ON DELETE RESTRICT
);

ALTER TABLE public.rule_vote_2027 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_vote_2027_electors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_vote_2027_ballots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rule_vote_2027, public.rule_vote_2027_electors, public.rule_vote_2027_ballots FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_rule_vote_2027_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_vote public.rule_vote_2027%ROWTYPE;
  v_player_id uuid;
  v_team text;
  v_my_choice text;
  v_mate_id uuid;
  v_mate_name text;
  v_mate_choice text;
  v_submitted integer := 0;
  v_elector_count integer := 0;
  v_preview jsonb;
  v_issues jsonb := '[]'::jsonb;
  v_progress jsonb;
  v_count integer;
  v_team_count integer;
  v_unlinked integer;
  v_duplicate_auth integer;
  v_duplicate_names integer;
  v_bad_pairs integer;
  v_base jsonb;
BEGIN
  SELECT * INTO v_vote FROM public.rule_vote_2027 WHERE id = 1;
  IF NOT FOUND THEN
    SELECT count(*), count(DISTINCT btrim(p.team)), count(*) FILTER (WHERE p.auth_user_id IS NULL),
           (SELECT count(*) FROM (SELECT auth_user_id FROM public.players WHERE auth_user_id IS NOT NULL GROUP BY auth_user_id HAVING count(*) > 1) d),
           (SELECT count(*) FROM (SELECT lower(btrim(name)) FROM public.players GROUP BY lower(btrim(name)) HAVING count(*) > 1) n),
           (SELECT count(*) FROM (SELECT btrim(team) FROM public.players GROUP BY btrim(team) HAVING btrim(team) = '' OR btrim(team) = 'Без команди' OR count(*) <> 2) t)
      INTO v_count, v_team_count, v_unlinked, v_duplicate_auth, v_duplicate_names, v_bad_pairs
      FROM public.players p;
    SELECT coalesce(jsonb_agg(jsonb_build_object('team_name', t.team_name, 'player_count', t.player_count, 'players', t.players) ORDER BY t.team_name), '[]'::jsonb)
      INTO v_preview
      FROM (SELECT btrim(team) team_name, count(*)::integer player_count, jsonb_agg(name ORDER BY name) players
              FROM public.players GROUP BY btrim(team)) t;
    IF v_count = 0 THEN v_issues := v_issues || jsonb_build_array('У таблиці players немає учасників.'); END IF;
    IF v_unlinked > 0 THEN v_issues := v_issues || jsonb_build_array(format('%s учасників не прив’язані до auth-користувача.', v_unlinked)); END IF;
    IF v_duplicate_auth > 0 THEN v_issues := v_issues || jsonb_build_array(format('%s auth-користувачів прив’язані до кількох профілів гравців.', v_duplicate_auth)); END IF;
    IF v_duplicate_names > 0 THEN v_issues := v_issues || jsonb_build_array(format('%s повторюваних імен гравців.', v_duplicate_names)); END IF;
    IF v_bad_pairs > 0 THEN v_issues := v_issues || jsonb_build_array(format('%s команд не мають рівно двох учасників або мають некоректну назву.', v_bad_pairs)); END IF;
    v_base := jsonb_build_object('phase','not-open','is_open',false,'is_closed',false,
      'candidate_id','main-race-2027-top10-fast-lap',
      'candidate_title','Регламент основних гонок 2027: топ-10 + швидке коло');
    IF auth.uid() IS NOT NULL AND public.is_admin_user() THEN
      v_base := v_base || jsonb_build_object('roster_preview',v_preview,'roster_issues',v_issues,
        'roster_team_count',v_team_count,'roster_elector_count',v_count,
        'season_roster_ambiguous',true);
    END IF;
    RETURN v_base;
  END IF;

  SELECT count(*)::integer INTO v_elector_count FROM public.rule_vote_2027_electors WHERE vote_id = v_vote.id;
  SELECT count(*)::integer INTO v_submitted FROM public.rule_vote_2027_ballots WHERE vote_id = v_vote.id;
  SELECT e.player_id, e.team_name INTO v_player_id, v_team
    FROM public.rule_vote_2027_electors e WHERE e.vote_id = v_vote.id AND e.auth_user_id = auth.uid();
  v_base := jsonb_build_object('phase',v_vote.status,'is_open',v_vote.status='open','is_paused',v_vote.status='paused','is_closed',v_vote.status='closed',
    'candidate_id',v_vote.candidate_id,'candidate_title',v_vote.candidate_title,'candidate_hash',v_vote.candidate_hash,
    'opened_at',v_vote.opened_at,'last_paused_at',v_vote.last_paused_at,'closed_at',v_vote.closed_at,'elector_count',v_elector_count);
  IF v_vote.status = 'closed' THEN
    RETURN v_base || jsonb_build_object('final_result',v_vote.final_result,'public_result',v_vote.final_result);
  END IF;
  -- Guests receive neither live progress nor ballot participation metadata.
  IF auth.uid() IS NULL THEN RETURN v_base; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('team_name',team_name,'submitted_count',submitted_count,'elector_count',elector_count) ORDER BY team_name),'[]'::jsonb)
    INTO v_progress
    FROM (SELECT e.team_name,count(*)::integer elector_count,count(b.player_id)::integer submitted_count
      FROM public.rule_vote_2027_electors e LEFT JOIN public.rule_vote_2027_ballots b
        ON b.vote_id=e.vote_id AND b.player_id=e.player_id
      WHERE e.vote_id=v_vote.id GROUP BY e.team_name) team_counts;
  IF v_player_id IS NULL THEN
    RETURN v_base || jsonb_build_object('is_elector',false,'submitted_count',v_submitted,'team_progress',v_progress);
  END IF;
  SELECT b.choice INTO v_my_choice FROM public.rule_vote_2027_ballots b WHERE b.vote_id=v_vote.id AND b.player_id=v_player_id;
  SELECT e.player_id,e.player_name INTO v_mate_id,v_mate_name
    FROM public.rule_vote_2027_electors e
    WHERE e.vote_id=v_vote.id AND e.team_name=v_team AND e.player_id<>v_player_id LIMIT 1;
  SELECT b.choice INTO v_mate_choice FROM public.rule_vote_2027_ballots b WHERE b.vote_id=v_vote.id AND b.player_id=v_mate_id;
  RETURN v_base || jsonb_build_object('is_elector',true,'player_id',v_player_id,'team_name',v_team,
    'my_choice',v_my_choice,'teammate_name',v_mate_name,'teammate_choice',v_mate_choice,
    'team_status',CASE WHEN v_my_choice IS NULL OR v_mate_choice IS NULL THEN 'waiting'
      WHEN v_my_choice=v_mate_choice AND v_my_choice='yes' THEN 'yes'
      WHEN v_my_choice=v_mate_choice THEN 'no' ELSE 'abstain' END,
    'team_status_label',CASE WHEN v_my_choice IS NULL AND v_mate_choice IS NULL THEN 'Очікуємо голоси'
      WHEN v_my_choice IS NULL THEN 'Очікуємо ваш голос'
      WHEN v_mate_choice IS NULL THEN 'Очікуємо тімейта'
      WHEN v_my_choice=v_mate_choice AND v_my_choice='yes' THEN 'ЗА'
      WHEN v_my_choice=v_mate_choice THEN 'ПРОТИ' ELSE 'УТРИМАЛАСЯ' END,
    'submitted_count',v_submitted,'team_progress',v_progress);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_rule_vote_2027_reminders()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_vote public.rule_vote_2027%ROWTYPE;
  v_people jsonb;
  v_reminders jsonb;
  v_total integer := 0;
  v_submitted integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_vote FROM public.rule_vote_2027 WHERE id=1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('phase','not-open','participants','[]'::jsonb,'reminders','[]'::jsonb,'elector_count',0,'submitted_count',0);
  END IF;
  SELECT count(*)::integer,count(b.player_id)::integer INTO v_total,v_submitted
    FROM public.rule_vote_2027_electors e LEFT JOIN public.rule_vote_2027_ballots b
      ON b.vote_id=e.vote_id AND b.player_id=e.player_id WHERE e.vote_id=v_vote.id;
  SELECT coalesce(jsonb_agg(jsonb_build_object('player_name',e.player_name,'team_name',e.team_name,'has_voted',b.player_id IS NOT NULL) ORDER BY e.team_name,e.player_name),'[]'::jsonb),
         coalesce(jsonb_agg(jsonb_build_object('player_name',e.player_name,'team_name',e.team_name) ORDER BY e.team_name,e.player_name) FILTER (WHERE b.player_id IS NULL),'[]'::jsonb)
    INTO v_people,v_reminders
    FROM public.rule_vote_2027_electors e LEFT JOIN public.rule_vote_2027_ballots b
      ON b.vote_id=e.vote_id AND b.player_id=e.player_id WHERE e.vote_id=v_vote.id;
  RETURN jsonb_build_object('phase',v_vote.status,'participants',v_people,'reminders',v_reminders,
    'elector_count',v_total,'submitted_count',v_submitted,'closed_at',v_vote.closed_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.open_rule_vote_2027(p_confirm_2027_team_roster boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_total integer;
  v_team_count integer;
  v_missing_auth integer;
  v_duplicate_auth integer;
  v_duplicate_names integer;
  v_bad_pairs integer;
  v_rules text := $rules$Кандидат: Регламент основних гонок 2027: топ-10 + швидке коло.
Один пакет змін для основних гонок 2027; спринти, кваліфікації та інші категорії не змінюються.
Прогноз: десять різних пілотів P1-P10 та один пілот швидкого кола; швидке коло може бути серед топ-10.
Позиційні бали: точна позиція 6; похибка 1 — 3; 2 — 2; 3 — 1; 4+ або пілот поза фактичним топ-10 — 0.
Правильне офіційне швидке коло: +2 навіть якщо пілот поза топ-10. Рейтинг — сума; максимум 62. Невідомий результат залишає підсумок попереднім/неповним.
Тай-брейк гонки: рейтинг, точні позиції, похибки 1, 2, 3, правильні пілоти фактичного топ-10; повна рівність — спільне місце. Інших тай-брейків немає.
Очки чемпіонату P1-P15: 25,20,16,13,11,10,9,8,7,6,5,4,3,2,1; P16+ — 0. Спільні місця усереднюють усі зайняті позиції, включно з нульовими; наступні позиції пропускаються без округлення.
Сезонний залік: сума очок, далі кількість присвоєних P1, P2, P3 і всіх наступних місць; повна рівність — спільне місце.$rules$;
  v_config jsonb := jsonb_build_object(
    'race',jsonb_build_object('positions',10,'position_error_points',jsonb_build_array(6,3,2,1,0),'fastest_lap_bonus',2,'breakthrough',false,'failure',false,'personal_stake',false,'golden_silver',false,'joker',false,'maximum_score',62),
    'race_tie_break',jsonb_build_array('rating_desc','exact','plus1','plus2','plus3','correct_top10_inclusion','shared_place'),
    'championship_points',jsonb_build_array(25,20,16,13,11,10,9,8,7,6,5,4,3,2,1),
    'shared_place_points','exact mean of all occupied places including zero-point places',
    'season_tie_break','total championship points then assigned-place counts P1 onward; exact equality shares place',
    'scope','main races 2027 only');
  v_payload jsonb;
  v_hash text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE='42501';
  END IF;
  IF p_confirm_2027_team_roster IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'administrator must explicitly confirm players.team is the 2027 voting roster' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rule_vote_2027 WHERE id=1) THEN
    RAISE EXCEPTION 'the one candidate ballot already exists; reopening or replacement ballots are disabled' USING ERRCODE='55000';
  END IF;
  SELECT count(*)::integer,count(DISTINCT btrim(team))::integer,
    count(*) FILTER (WHERE auth_user_id IS NULL)::integer,
    (SELECT count(*) FROM (SELECT auth_user_id FROM public.players WHERE auth_user_id IS NOT NULL GROUP BY auth_user_id HAVING count(*)>1) x)::integer,
    (SELECT count(*) FROM (SELECT lower(btrim(name)) FROM public.players GROUP BY lower(btrim(name)) HAVING count(*)>1) x)::integer,
    (SELECT count(*) FROM (SELECT btrim(team) FROM public.players GROUP BY btrim(team) HAVING btrim(team)='' OR btrim(team)='Без команди' OR count(*)<>2) x)::integer
    INTO v_total,v_team_count,v_missing_auth,v_duplicate_auth,v_duplicate_names,v_bad_pairs
    FROM public.players;
  IF coalesce(v_total,0)=0 OR coalesce(v_missing_auth,0)>0 OR coalesce(v_duplicate_auth,0)>0 OR coalesce(v_duplicate_names,0)>0 OR coalesce(v_bad_pairs,0)>0 THEN
    RAISE EXCEPTION 'roster validation failed: total %, teams %, unlinked %, duplicate auth %, duplicate names %, invalid pairs %',v_total,v_team_count,v_missing_auth,v_duplicate_auth,v_duplicate_names,v_bad_pairs USING ERRCODE='22023';
  END IF;
  v_payload := jsonb_build_object('candidate_id','main-race-2027-top10-fast-lap',
    'candidate_title','Регламент основних гонок 2027: топ-10 + швидке коло','rules_text',v_rules,'config',v_config);
  v_hash := encode(extensions.digest(convert_to(v_payload::text,'UTF8'),'sha256'),'hex');
  INSERT INTO public.rule_vote_2027(id,candidate_id,candidate_title,rules_text,rules_config,candidate_hash,roster_season_label,status)
  VALUES(1,'main-race-2027-top10-fast-lap','Регламент основних гонок 2027: топ-10 + швидке коло',v_rules,v_config,v_hash,
    '2027 · explicitly confirmed current players.team roster','open');
  INSERT INTO public.rule_vote_2027_electors(vote_id,player_id,auth_user_id,player_name,team_name)
    SELECT 1,id,auth_user_id,name,btrim(team) FROM public.players ORDER BY btrim(team),name,id;
  RETURN public.get_rule_vote_2027_state();
END;
$$;

CREATE OR REPLACE FUNCTION public.cast_rule_vote_2027(
  p_choice text,
  p_confirmed_opposite boolean DEFAULT false,
  p_confirmed_teammate_choice text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_vote public.rule_vote_2027%ROWTYPE;
  v_player_id uuid;
  v_team text;
  v_mate_id uuid;
  v_mate_name text;
  v_mate_choice text;
  v_submitted integer;
  v_total integer;
  v_team_count integer;
  v_yes integer;
  v_abstain integer;
  v_no integer;
  v_threshold integer;
  v_teams jsonb;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication required' USING ERRCODE='42501'; END IF;
  IF p_choice NOT IN ('yes','no') THEN RAISE EXCEPTION 'choice must be yes or no' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_vote FROM public.rule_vote_2027 WHERE id=1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'voting has not been opened' USING ERRCODE='55000'; END IF;
  IF v_vote.status <> 'open' THEN RAISE EXCEPTION 'voting is closed; votes cannot be changed' USING ERRCODE='55000'; END IF;
  SELECT player_id,team_name INTO v_player_id,v_team FROM public.rule_vote_2027_electors
    WHERE vote_id=v_vote.id AND auth_user_id=auth.uid();
  IF v_player_id IS NULL THEN RAISE EXCEPTION 'this authenticated player is not in the frozen elector list' USING ERRCODE='42501'; END IF;
  SELECT player_id,player_name INTO v_mate_id,v_mate_name FROM public.rule_vote_2027_electors
    WHERE vote_id=v_vote.id AND team_name=v_team AND player_id<>v_player_id LIMIT 1;
  SELECT choice INTO v_mate_choice FROM public.rule_vote_2027_ballots WHERE vote_id=v_vote.id AND player_id=v_mate_id;
  IF v_mate_choice IS NOT NULL AND v_mate_choice<>p_choice AND
      (p_confirmed_opposite IS DISTINCT FROM true OR p_confirmed_teammate_choice IS DISTINCT FROM v_mate_choice) THEN
    RETURN jsonb_build_object('needs_confirmation',true,'teammate_name',v_mate_name,
      'teammate_choice',v_mate_choice,'state',public.get_rule_vote_2027_state());
  END IF;
  INSERT INTO public.rule_vote_2027_ballots(vote_id,player_id,choice)
    VALUES(v_vote.id,v_player_id,p_choice)
    ON CONFLICT(vote_id,player_id) DO UPDATE SET choice=EXCLUDED.choice,updated_at=now();
  SELECT count(*)::integer INTO v_submitted FROM public.rule_vote_2027_ballots WHERE vote_id=v_vote.id;
  SELECT count(*)::integer INTO v_total FROM public.rule_vote_2027_electors WHERE vote_id=v_vote.id;
  IF v_submitted=v_total AND v_vote.status='open' THEN
    WITH team_rollup AS (
      SELECT e.team_name,count(*)::integer AS team_size,count(b.choice)::integer AS answered,
        CASE WHEN count(b.choice)<count(*) THEN 'waiting'
          WHEN count(*) FILTER(WHERE b.choice='yes')=count(*) THEN 'yes'
          WHEN count(*) FILTER(WHERE b.choice='no')=count(*) THEN 'no'
          ELSE 'abstain' END AS status
      FROM public.rule_vote_2027_electors e
      LEFT JOIN public.rule_vote_2027_ballots b ON b.vote_id=e.vote_id AND b.player_id=e.player_id
      WHERE e.vote_id=v_vote.id GROUP BY e.team_name
    )
    SELECT count(*) FILTER(WHERE status='yes')::integer,
      count(*) FILTER(WHERE status='abstain')::integer,
      count(*) FILTER(WHERE status='no')::integer,
      count(*)::integer,
      coalesce(jsonb_agg(jsonb_build_object('team_name',team_name,'status',status)
        ORDER BY CASE status WHEN 'yes' THEN 0 WHEN 'abstain' THEN 1 WHEN 'no' THEN 2 ELSE 3 END,team_name),'[]'::jsonb)
      INTO v_yes,v_abstain,v_no,v_team_count,v_teams FROM team_rollup;
    v_threshold := floor(v_team_count/2.0)::integer+1;
    v_result := jsonb_build_object('candidate_id',v_vote.candidate_id,'candidate_hash',v_vote.candidate_hash,
      'accepted',v_yes>=v_threshold,'counts',jsonb_build_object('yes',v_yes,'abstain',v_abstain,'no',v_no),
      'required_yes',v_threshold,'team_count',v_team_count,'teams',v_teams,'closed_at',now(),
      'candidate_title',v_vote.candidate_title,'activation_status','not_activated');
    UPDATE public.rule_vote_2027 SET status='closed',closed_at=now(),final_result=v_result WHERE id=v_vote.id AND status='open';
  END IF;
  RETURN jsonb_build_object('needs_confirmation',false,'closed_now',v_submitted=v_total,
    'state',public.get_rule_vote_2027_state());
END;
$$;

CREATE OR REPLACE FUNCTION public.pause_rule_vote_2027()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE='42501';
  END IF;
  SELECT status INTO v_status FROM public.rule_vote_2027 WHERE id=1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'voting has not been opened' USING ERRCODE='55000'; END IF;
  IF v_status <> 'open' THEN RAISE EXCEPTION 'only an open ballot can be paused; current status is %',v_status USING ERRCODE='55000'; END IF;
  UPDATE public.rule_vote_2027 SET status='paused',last_paused_at=now() WHERE id=1;
  RETURN public.get_rule_vote_2027_state();
END;
$$;

CREATE OR REPLACE FUNCTION public.resume_rule_vote_2027()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE='42501';
  END IF;
  SELECT status INTO v_status FROM public.rule_vote_2027 WHERE id=1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'voting has not been opened' USING ERRCODE='55000'; END IF;
  IF v_status <> 'paused' THEN RAISE EXCEPTION 'only a paused ballot can be resumed; current status is %',v_status USING ERRCODE='55000'; END IF;
  UPDATE public.rule_vote_2027 SET status='open' WHERE id=1;
  RETURN public.get_rule_vote_2027_state();
END;
$$;

REVOKE ALL ON FUNCTION public.get_rule_vote_2027_state() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.open_rule_vote_2027(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cast_rule_vote_2027(text,boolean,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_rule_vote_2027_reminders() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.open_rule_vote_2027(boolean) FROM anon;
REVOKE ALL ON FUNCTION public.cast_rule_vote_2027(text,boolean,text) FROM anon;
REVOKE ALL ON FUNCTION public.pause_rule_vote_2027() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resume_rule_vote_2027() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_rule_vote_2027_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_rule_vote_2027_reminders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_rule_vote_2027(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cast_rule_vote_2027(text,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pause_rule_vote_2027() TO authenticated;
GRANT EXECUTE ON FUNCTION public.resume_rule_vote_2027() TO authenticated;
