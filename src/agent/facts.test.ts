import { describe, it, expect, vi } from 'vitest'
vi.mock('../repo',()=>({listExercises:vi.fn(),listRoutines:vi.fn(),listAllSessions:vi.fn(),listBodyMetrics:vi.fn().mockResolvedValue([]),getSettings:vi.fn().mockResolvedValue({defaultRestSeconds:90,goal:'hypertrophy'})}))
import {listExercises,listRoutines,listAllSessions} from '../repo'
import { buildAgentFacts,collectAgentContext } from './facts'
import type { Exercise, Session } from '../types'
const catalog: Exercise[] = [{id:1,name:'스쿼트',muscle:'하체',equipment:'freeweight',incrementKg:5}]
const session = (id:number, weight:number):Session => ({id,routineId:0,date:`2026-11-0${id}T10:00:00`,note:'',entries:[{exerciseId:1,targetWeight:weight,targetReps:10,targetSets:2,sets:[{status:'done',weight,reps:10},{status:'skipped',weight:999,reps:99}]}]})
describe('grounded facts',()=>{
 it('localizes labels, details and units without changing evidence',()=>{
  const routines=[{id:1,name:'Routine',order:0,exercises:[]}]
  const records=[session(1,20),session(2,25)]
  const now=new Date('2026-11-03T10:00:00')
  const previous=localStorage.getItem('health:lang')
  try {
   localStorage.setItem('health:lang','ko')
   const ko=buildAgentFacts(catalog,routines,records,now)
   expect(ko.find(f=>f.id==='summary')).toMatchObject({label:'기록된 운동',unit:'회'})
   expect(ko.find(f=>f.id==='routine-1')?.detail).toBe('등록된 운동 0개')
   localStorage.setItem('health:lang','en')
   const en=buildAgentFacts(catalog,routines,records,now)
   expect(en.find(f=>f.id==='summary')).toMatchObject({label:'Recorded workouts',unit:'workouts'})
   expect(en.find(f=>f.id==='routine-1')).toMatchObject({label:'Routine',detail:'0 registered exercises',unit:'exercises'})
   expect(en.find(f=>f.id==='elapsed')?.unit).toBe('hours')
   expect(en.find(f=>f.type==='trend')?.unit).toBe('kg·reps')
   expect(en.every(f=>!/[가-힣]/.test(f.detail+(f.unit??'')))).toBe(true)
   const evidence=(facts:ReturnType<typeof buildAgentFacts>)=>facts.map(({label:_label,detail:_detail,unit:_unit,...fact})=>fact)
   expect(evidence(en)).toEqual(evidence(ko))
   expect(buildAgentFacts([],[],[],now).find(f=>f.id==='empty')?.label).toBe('No workout records yet')
  } finally { if(previous===null)localStorage.removeItem('health:lang');else localStorage.setItem('health:lang',previous) }
 })
 it('prioritizes referenced high catalog ids and retains orphan/archive session history',async()=>{
 vi.mocked(listExercises).mockResolvedValue(Array.from({length:398},(_,i)=>({...catalog[0],id:i+1})))
 vi.mocked(listRoutines).mockResolvedValue([{id:2,name:'루틴',order:0,exercises:[{exerciseId:398,targetWeight:20,targetReps:10,targetSets:3,restSeconds:90}]}])
 const archived={...session(1,20),routineId:99,entries:session(1,20).entries.map(e=>({...e,exerciseId:397}))}
 vi.mocked(listAllSessions).mockResolvedValue([archived])
 const c=await collectAgentContext()
 expect(c.catalog.some(e=>e.id===398)).toBe(true)
 expect(c.catalog.some(e=>e.id===397)).toBe(true)
 expect(c.sessions.map(s=>s.id)).toContain(1)
 expect(c.sessions[0].routineId).toBe(99)
 expect(c.sessions[0].entries[0].exerciseId).toBe(397)
 })
 it('context routines keep per-set targets so an AI edit cannot silently drop them',async()=>{
  const setTargets=[{weight:20,reps:10,drops:[{weight:15,reps:10}]},{weight:20,reps:8}]
  vi.mocked(listExercises).mockResolvedValue(catalog)
  vi.mocked(listRoutines).mockResolvedValue([{id:2,name:'R',order:0,exercises:[{exerciseId:1,targetWeight:20,targetReps:10,targetSets:2,restSeconds:90,setTargets}]}])
  vi.mocked(listAllSessions).mockResolvedValue([])
  const c=await collectAgentContext()
  expect(c.routines[0].exercises[0].setTargets).toEqual(setTargets)
 })
 it('uses only performed sets for numerical trend and real source ids',()=>{
  const facts=buildAgentFacts(catalog,[],[session(1,20),session(2,25)],new Date('2026-11-03T10:00:00'))
  expect(facts.find(f=>f.type==='trend')?.points?.map(p=>p.value)).toEqual([200,250])
  expect(facts.find(f=>f.type==='trend')?.sourceSessionIds).toEqual([1,2])
  expect(facts.find(f=>f.type==='recovery')?.value).toBe(24)
  expect(JSON.stringify(facts)).not.toMatch(/fatigue|피로도/)
 })
 it('makes missing records explicit without invented progress',()=>{
  const facts=buildAgentFacts(catalog,[],[],new Date('2026-11-03'))
  expect(facts.some(f=>f.type==='empty')).toBe(true)
  expect(facts.some(f=>f.type==='trend')).toBe(false)
 })
})
