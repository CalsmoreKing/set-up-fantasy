function normalizeTeamName(value) {
  return String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk')
}

export function makeLocalTeamDraft(state, draftInput, existingTeams = []) {
  const name = String(draftInput?.name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ')
  if (!name) return { ok: false, reason: 'Назва команди обов’язкова.' }
  if (state?.localTeam || state?.localTeamDraft) return { ok: false, reason: 'У локальному профілі вже є демокоманда або чернетка.' }
  const normalizedName = normalizeTeamName(name)
  if (existingTeams.some(team => normalizeTeamName(team.name) === normalizedName)) {
    return { ok: false, reason: 'Така назва вже присутня в демокаталозі.' }
  }
  return {
    ok: true,
    state: {
      ...state,
      teamNameDraft: name,
      localTeamDraft: {
        ...draftInput,
        name,
        id: 'local-team-draft',
        short: name.slice(0, 2).toUpperCase(),
        secondary: draftInput.secondary || '#f0d28b',
        members: [],
        status: 'draft',
      },
    },
  }
}

export function confirmLocalTeamDraft(state, confirmed) {
  if (!confirmed) return { ok: false, reason: 'Потрібне окреме явне підтвердження.' }
  if (!state?.localTeamDraft) return { ok: false, reason: 'Чернетку команди не знайдено.' }
  if (state.localTeam) return { ok: false, reason: 'Локальну демокоманду вже підтверджено.' }

  const { localTeamDraft, ...rest } = state
  const team = {
    ...localTeamDraft,
    id: 'local-team',
    members: ['self'],
    status: 'private',
    confirmedLocally: true,
  }
  return {
    ok: true,
    state: {
      ...rest,
      localTeam: team,
      teamId: team.id,
      user: { ...state.user, seasonTeamId: team.id },
    },
  }
}
