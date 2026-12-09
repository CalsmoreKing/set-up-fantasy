import { supabase } from './supabase'

export async function fetchVoteState() {
  const { data, error } = await supabase.rpc('get_rule_vote_2027_state')
  if (error) throw error
  return data
}

export async function castVote(choice, { confirmed = false, confirmedTeammateChoice = null } = {}) {
  const { data, error } = await supabase.rpc('cast_rule_vote_2027', {
    p_choice: choice,
    p_confirmed_opposite: confirmed,
    p_confirmed_teammate_choice: confirmedTeammateChoice,
  })
  if (error) throw error
  return data
}

export async function fetchVoteReminders() {
  const { data, error } = await supabase.rpc('get_rule_vote_2027_reminders')
  if (error) throw error
  return data
}

export async function pauseVote2027() {
  const { data, error } = await supabase.rpc('pause_rule_vote_2027')
  if (error) throw error
  return data
}

export async function resumeVote2027() {
  const { data, error } = await supabase.rpc('resume_rule_vote_2027')
  if (error) throw error
  return data
}

export async function openVote2027() {
  const { data, error } = await supabase.rpc('open_rule_vote_2027', {
    p_confirm_2027_team_roster: true,
  })
  if (error) throw error
  return data
}
