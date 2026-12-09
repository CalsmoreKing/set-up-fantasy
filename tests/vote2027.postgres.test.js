import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import EmbeddedPostgres from 'embedded-postgres'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'

const migration = await readFile(new URL('../supabase/migrations/20261109150000_team_vote_2027_main_race_candidate.sql', import.meta.url), 'utf8')
const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12,'0')}`

async function findFreePort() {
  const probe = createServer()
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve))
  const {port} = probe.address()
  await new Promise((resolve,reject) => probe.close(error => error ? reject(error) : resolve()))
  return port
}

async function makeIsolatedDb() {
  const databaseDir = await mkdtemp(join(tmpdir(),'vote2027-postgres-'))
  const port = await findFreePort()
  const server = new EmbeddedPostgres({databaseDir,user:'postgres',password:'test-only',port,persistent:false,autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}})
  await server.initialise()
  await server.start()
  const db = server.getPgClient('postgres','127.0.0.1')
  await db.connect()
  await db.query(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
    CREATE SCHEMA auth;
    CREATE SCHEMA extensions;
    CREATE TABLE public.players (
      id uuid PRIMARY KEY,
      name text NOT NULL,
      team text NOT NULL,
      is_admin boolean DEFAULT false,
      auth_user_id uuid
    );
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
    CREATE FUNCTION public.is_admin_user() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
      SELECT coalesce((SELECT is_admin FROM public.players WHERE auth_user_id=auth.uid()),false)
    $$;
  `)
  for(let team=0;team<10;team++) for(let member=0;member<2;member++) {
    const i=team*2+member+1
    await db.query('INSERT INTO public.players(id,name,team,is_admin,auth_user_id) VALUES($1,$2,$3,$4,$5)',[
      uuid(i),`Synth player ${String(i).padStart(2,'0')}`,`Synth team ${String(team).padStart(2,'0')}`,i===1,uuid(i+100),
    ])
  }
  await db.query(migration)
  return {db,server}
}

async function asUser(db, userId, role='authenticated') {
  await db.query('RESET ROLE')
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[userId || ''])
  await db.query(`SET ROLE ${role}`)
}
async function rpc(db, name, args={}) {
  const params=Object.keys(args)
  const sql=`SELECT public.${name}(${params.map((key,i)=>`$${i+1}`).join(',')}) AS result`
  const values=params.map(key=>args[key])
  try { return (await db.query(sql,values)).rows[0].result }
  catch(error) { throw new Error(`${name}(${JSON.stringify(args)}) failed: ${error.message}`,{cause:error}) }
}

// The tests execute the actual migration and SECURITY DEFINER RPC bodies in isolated
// PostgreSQL sessions with synthetic identities only. No production Supabase.
test('actual PostgreSQL migration/RPCs enforce roster, privacy, reminders, pause, ballot and one-time finalization',async()=>{
  const {db,server}=await makeIsolatedDb()
  try {
    const adminAuth=uuid(101)
    const reminderAcl=await db.query("SELECT has_function_privilege('anon','public.get_rule_vote_2027_reminders()','EXECUTE') AS anon_can_remind,has_function_privilege('authenticated','public.get_rule_vote_2027_reminders()','EXECUTE') AS authenticated_can_remind")
    assert.equal(reminderAcl.rows[0].anon_can_remind,false)
    assert.equal(reminderAcl.rows[0].authenticated_can_remind,true)
    await asUser(db,adminAuth)
    const readiness=await rpc(db,'get_rule_vote_2027_state')
    assert.equal(readiness.roster_team_count,10)
    assert.equal(readiness.roster_elector_count,20)
    assert.deepEqual(readiness.roster_issues,[])
    await assert.rejects(rpc(db,'open_rule_vote_2027',{p_confirm_2027_team_roster:false}),/explicitly confirm/)

    await asUser(db,null,'anon')
    assert.equal((await rpc(db,'get_rule_vote_2027_state')).phase,'not-open')
    await assert.rejects(rpc(db,'get_rule_vote_2027_reminders'),/permission denied/)
    await assert.rejects(rpc(db,'open_rule_vote_2027',{p_confirm_2027_team_roster:true}),/permission denied/)

    await asUser(db,uuid(102))
    await assert.rejects(rpc(db,'open_rule_vote_2027',{p_confirm_2027_team_roster:true}),/administrator access required/)
    await assert.rejects(rpc(db,'get_rule_vote_2027_reminders'),/administrator access required/)
    await assert.rejects(rpc(db,'cast_rule_vote_2027',{p_choice:'yes',p_confirmed_opposite:false,p_confirmed_teammate_choice:null}),/not been opened/)

    await asUser(db,adminAuth)
    const opened=await rpc(db,'open_rule_vote_2027',{p_confirm_2027_team_roster:true})
    assert.equal(opened.phase,'open')
    assert.equal(opened.elector_count,20)
    await db.query('RESET ROLE')
    assert.equal((await db.query('SELECT count(*)::int n FROM public.rule_vote_2027_electors')).rows[0].n,20)
    await assert.rejects(rpc(db,'open_rule_vote_2027',{p_confirm_2027_team_roster:true}),/already exists/)

    // Changes to the live player/team table after opening cannot mutate the ballot snapshot.
    await db.query('RESET ROLE')
    await db.query("UPDATE public.players SET name='Edited after snapshot',team='Other team' WHERE id=$1",[uuid(1)])
    assert.equal((await db.query('SELECT player_name,team_name FROM public.rule_vote_2027_electors WHERE player_id=$1',[uuid(1)])).rows[0].team_name,'Synth team 00')
    assert.equal((await db.query('SELECT player_name FROM public.rule_vote_2027_electors WHERE player_id=$1',[uuid(1)])).rows[0].player_name,'Synth player 01')

    await asUser(db,adminAuth)
    let reminders=await rpc(db,'get_rule_vote_2027_reminders')
    assert.equal(reminders.participants.length,20)
    assert.equal(reminders.reminders.length,20)
    assert.equal(reminders.participants[0].has_voted,false)
    assert.equal(JSON.stringify(reminders).includes('choice'),false)

    await asUser(db,uuid(101))
    await assert.rejects(db.query('SELECT choice FROM public.rule_vote_2027_ballots'),/permission denied/)

    // Two independent PostgreSQL sessions race opposite choices for one team. The row lock
    // serializes them: one ballot is accepted, while the other requires explicit confirmation.
    const firstClient=server.getPgClient('postgres','127.0.0.1')
    const secondClient=server.getPgClient('postgres','127.0.0.1')
    try {
      await Promise.all([firstClient.connect(),secondClient.connect()])
      await Promise.all([
        firstClient.query('SET ROLE authenticated'),secondClient.query('SET ROLE authenticated'),
        firstClient.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uuid(101)]),
        secondClient.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uuid(102)]),
      ])
      const sql="SELECT public.cast_rule_vote_2027($1,false,NULL) AS result"
      const [firstReply,secondReply]=await Promise.all([firstClient.query(sql,['yes']),secondClient.query(sql,['no'])])
      const replies=[firstReply.rows[0].result,secondReply.rows[0].result]
      assert.equal(replies.filter(result=>result.needs_confirmation).length,1)
      assert.equal(replies.filter(result=>!result.needs_confirmation).length,1)
      const challengedIndex=replies.findIndex(result=>result.needs_confirmation)
      const challengedClient=challengedIndex===0?firstClient:secondClient
      const challenge=replies[challengedIndex]
      assert.ok(['yes','no'].includes(challenge.teammate_choice))
      const challengedChoice=challengedIndex===0?'yes':'no'
      const confirmed=await challengedClient.query(
        'SELECT public.cast_rule_vote_2027($1,true,$2) AS result',[challengedChoice,challenge.teammate_choice])
      assert.equal(confirmed.rows[0].result.needs_confirmation,false)
    } finally {
      await Promise.all([firstClient.end().catch(()=>{}),secondClient.end().catch(()=>{})])
    }

    await asUser(db,uuid(101))
    let ownState=await rpc(db,'get_rule_vote_2027_state')
    assert.equal(ownState.my_choice,'yes')
    assert.equal(ownState.teammate_choice,'no')
    assert.equal(ownState.submitted_count,2)
    assert.equal(ownState.team_progress.length,10)
    assert.deepEqual(ownState.team_progress[0],{team_name:'Synth team 00',submitted_count:2,elector_count:2})
    assert.equal(Object.hasOwn(ownState,'teams'),false)
    assert.equal(ownState.team_status,'abstain')

    // A teammate sees only their own ballot and the other member of that same team.
    await asUser(db,uuid(102))
    const teammateState=await rpc(db,'get_rule_vote_2027_state')
    assert.equal(teammateState.my_choice,'no')
    assert.equal(teammateState.teammate_choice,'yes')
    assert.equal(teammateState.submitted_count,2)
    assert.equal(JSON.stringify(teammateState.team_progress).includes('yes'),false)

    // An unlisted authenticated account cannot vote; guests see no pre-final progress.
    await asUser(db,uuid(999))
    await assert.rejects(rpc(db,'cast_rule_vote_2027',{p_choice:'yes',p_confirmed_opposite:false,p_confirmed_teammate_choice:null}),/not in the frozen elector list/)
    await asUser(db,null,'anon')
    const guestState=await rpc(db,'get_rule_vote_2027_state')
    assert.equal(Object.hasOwn(guestState,'submitted_count'),false)
    assert.equal(Object.hasOwn(guestState,'team_progress'),false)

    // Administrator can pause/resume, but pause preserves existing ballots and stops new writes.
    await asUser(db,adminAuth)
    let paused=await rpc(db,'pause_rule_vote_2027')
    assert.equal(paused.phase,'paused')
    await db.query('RESET ROLE')
    assert.equal((await db.query('SELECT count(*)::int n FROM public.rule_vote_2027_ballots')).rows[0].n,2)
    await asUser(db,uuid(105))
    await assert.rejects(rpc(db,'cast_rule_vote_2027',{p_choice:'yes',p_confirmed_opposite:false,p_confirmed_teammate_choice:null}),/closed; votes cannot be changed/)
    await asUser(db,adminAuth)
    const resumed=await rpc(db,'resume_rule_vote_2027')
    assert.equal(resumed.phase,'open')

    // Make team 00 unanimous yes by changing only the second elector's own ballot.
    await asUser(db,uuid(102))
    await rpc(db,'cast_rule_vote_2027',{p_choice:'yes',p_confirmed_opposite:false,p_confirmed_teammate_choice:null})
    await rpc(db,'cast_rule_vote_2027',{p_choice:'yes',p_confirmed_opposite:false,p_confirmed_teammate_choice:null})
    await db.query('RESET ROLE')
    assert.equal((await db.query("SELECT count(*)::int n FROM public.rule_vote_2027_ballots WHERE player_id=$1",[uuid(2)])).rows[0].n,1)

    // Six unanimous YES teams, two explicitly confirmed split teams, two NO teams.
    for(let team=1;team<10;team++) {
      const choices=team<6?['yes','yes']:team<8?['yes','no']:['no','no']
      const firstId=uuid(team*2+101), secondId=uuid(team*2+102)
      await asUser(db,firstId)
      let first=await rpc(db,'cast_rule_vote_2027',{p_choice:choices[0],p_confirmed_opposite:false,p_confirmed_teammate_choice:null})
      assert.equal(first.needs_confirmation,false)
      await asUser(db,secondId)
      let second=await rpc(db,'cast_rule_vote_2027',{p_choice:choices[1],p_confirmed_opposite:false,p_confirmed_teammate_choice:null})
      if(second.needs_confirmation) {
        assert.equal(choices[0]!==choices[1],true)
        second=await rpc(db,'cast_rule_vote_2027',{p_choice:choices[1],p_confirmed_opposite:true,p_confirmed_teammate_choice:choices[0]})
      }
      assert.equal(second.needs_confirmation,false)
    }

    await asUser(db,uuid(120))
    const finalState=await rpc(db,'get_rule_vote_2027_state')
    assert.equal(finalState.phase,'closed')
    assert.equal(finalState.final_result.accepted,true)
    assert.deepEqual(finalState.final_result.counts,{yes:6,abstain:2,no:2})
    assert.equal(finalState.final_result.required_yes,6)
    assert.deepEqual(finalState.final_result.teams.map(row=>row.status),[...Array(6).fill('yes'),...Array(2).fill('abstain'),...Array(2).fill('no')])
    const closedTeams=finalState.final_result.teams
    assert.deepEqual(closedTeams.slice(0,6).map(row=>row.team_name),['Synth team 00','Synth team 01','Synth team 02','Synth team 03','Synth team 04','Synth team 05'])
    assert.equal(JSON.stringify(finalState.final_result).includes('player_name'),false)
    await db.query('RESET ROLE')
    const closedPublic=await rpc(db,'get_rule_vote_2027_state')
    assert.equal(closedPublic.final_result.candidate_hash.length,64)
    await assert.rejects(rpc(db,'cast_rule_vote_2027',{p_choice:'no',p_confirmed_opposite:false,p_confirmed_teammate_choice:null}),/closed; votes cannot be changed/)
    await asUser(db,adminAuth)
    await assert.rejects(rpc(db,'pause_rule_vote_2027'),/only an open ballot can be paused/)
    await db.query('RESET ROLE')
    assert.equal((await db.query('SELECT count(*)::int n FROM public.rule_vote_2027_ballots')).rows[0].n,20)

    await asUser(db,adminAuth)
    reminders=await rpc(db,'get_rule_vote_2027_reminders')
    assert.equal(reminders.reminders.length,0)
    assert.equal(reminders.submitted_count,20)
    assert.equal(JSON.stringify(reminders).includes('choice'),false)
  } finally {
    await db.end()
    await server.stop()
  }
})
