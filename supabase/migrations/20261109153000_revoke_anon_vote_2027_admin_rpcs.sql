-- Supabase grants EXECUTE on new functions to anon by default. Keep administrative
-- ballot RPCs callable only by authenticated users; each function also checks admin access.
REVOKE ALL ON FUNCTION public.get_rule_vote_2027_reminders() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.open_rule_vote_2027(boolean) FROM anon;
REVOKE ALL ON FUNCTION public.cast_rule_vote_2027(text,boolean,text) FROM anon;
REVOKE ALL ON FUNCTION public.pause_rule_vote_2027() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resume_rule_vote_2027() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_rule_vote_2027_reminders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_rule_vote_2027(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cast_rule_vote_2027(text,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pause_rule_vote_2027() TO authenticated;
GRANT EXECUTE ON FUNCTION public.resume_rule_vote_2027() TO authenticated;
