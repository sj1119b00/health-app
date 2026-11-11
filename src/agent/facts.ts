import { L } from './copy'
import { listExercises, listRoutines, listAllSessions, listBodyMetrics, getSettings } from '../repo'
import { loadCoach } from '../ai/storage'
import { setVolume, type Exercise, type Routine, type Session } from '../types'
import type { AgentBody, AgentContext, AgentFact } from './types'
export function localDate(now:Date):string { return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}` }
export function buildAgentFacts(catalog:Exercise[], routines:Routine[], sessions:Session[], now=new Date()):AgentFact[] {
 const valid=sessions.filter(s=>Number.isFinite(Date.parse(s.date)) && Date.parse(s.date)<=now.getTime()).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
 const ids=(ss:Session[])=>ss.flatMap(s=>s.id===undefined?[]:[s.id])
 const facts:AgentFact[]=[{id:'summary',type:'summary',label:L('factSummary'),detail:L('factSummaryDetail'),value:valid.length,unit:L('factSessions'),sourceSessionIds:ids(valid)}]
 if (!valid.length) facts.push({id:'empty',type:'empty',label:L('factEmpty'),detail:L('factEmptyDetail'),sourceSessionIds:[]})
 for(const r of routines) if(r.id!==undefined) facts.push({id:`routine-${r.id}`,type:'routine',label:r.name,detail:L('factRoutineDetail').replace('{n}', String(r.exercises.length)),value:r.exercises.length,unit:L('factCount'),routineId:r.id,sourceSessionIds:[]})
 const last=valid.at(-1)
 if(last) facts.push({id:'elapsed',type:'recovery',label:L('factElapsed'),detail:L('factElapsedDetail'),value:Math.floor((now.getTime()-Date.parse(last.date))/3600000),unit:L('factHours'),sourceSessionIds:ids([last])})
 const recent=valid.filter(s=>now.getTime()-Date.parse(s.date)<7*86400000)
 facts.push({id:'week',type:'adherence',label:L('factWeek'),detail:L('factWeekDetail'),value:recent.length,unit:L('factSessions'),sourceSessionIds:ids(recent)})
 for(const e of catalog) {
  const points=valid.flatMap(s=>{ const sets=s.entries.filter(x=>x.exerciseId===e.id).flatMap(x=>x.sets).filter(t=>t.status!=='skipped' && Number.isFinite(setVolume(t)) && t.weight>=0 && t.reps>0); return sets.length?[{label:localDate(new Date(s.date)),value:sets.reduce((a,t)=>a+setVolume(t),0),...(s.id===undefined?{}:{sessionId:s.id})}]:[] }).slice(-12)
  if(points.length>=2) facts.push({id:`volume-${e.id}`,type:'trend',label:`${e.name} ${L('factVolume')}`,detail:L('factVolumeDetail'),unit:L('factVolumeUnit'),exerciseId:e.id,points,sourceSessionIds:points.flatMap(p=>p.sessionId===undefined?[]:[p.sessionId])})
 }
 return facts
}
/**
 * 신체 정보: 사용자가 적어 둔 프로필(성별·키·몸무게·골격근량·나이·목표)과 최근 체성분 기록 12개. 아무것도 없으면 undefined(보내지 않음).
 * 사용자 결정(2026-11-05): 데이터가 있으면 모든 AI 기능에 신체 정보를 함께 보낸다 — 동의 화면 문구도 이에 맞춘다.
 */
export async function collectBody():Promise<AgentBody|undefined> {
 const [s,metrics]=await Promise.all([getSettings(),listBodyMetrics()])
 const profile:NonNullable<AgentBody['profile']>={}
 for(const k of ['sex','heightCm','bodyWeightKg','skeletalMuscleKg','ageYears'] as const) if(s[k]!==undefined&&s[k]!==null) (profile as Record<string,unknown>)[k]=s[k]
 const hasBody=Object.keys(profile).length>0
 if(hasBody&&s.goal) profile.goal=s.goal
 const recent=metrics.filter(m=>Number.isFinite(Date.parse(m.date))&&(m.weightKg!=null||m.skeletalMuscleKg!=null||m.bodyFatPct!=null)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,12).reverse()
  .map(m=>({date:localDate(new Date(m.date)),...(m.weightKg!=null?{weightKg:m.weightKg}:{}),...(m.skeletalMuscleKg!=null?{skeletalMuscleKg:m.skeletalMuscleKg}:{}),...(m.bodyFatPct!=null?{bodyFatPct:m.bodyFatPct}:{})}))
 if(!hasBody&&!recent.length) return undefined
 return {...(hasBody?{profile}:{}),...(recent.length?{metrics:recent}:{})}
}
/** Fitness allowlist + 신체 정보(있을 때만). 설정의 나머지 값·인증 정보는 읽지 않는다. */
export async function collectAgentContext():Promise<AgentContext> {
 const [allCatalog,allRoutines,allSessions,body]=await Promise.all([listExercises(),listRoutines(),listAllSessions(),collectBody()])
 const recentSessions=allSessions.filter(s=>Number.isFinite(Date.parse(s.date))).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,30)
 const referenced=new Set([...allRoutines.slice(0,20).flatMap(r=>r.exercises.map(e=>e.exerciseId)),...recentSessions.flatMap(s=>s.entries.map(e=>e.exerciseId))])
 const catalog=allCatalog.filter(e=>e.id!==undefined).sort((a,b)=>Number(referenced.has(b.id!))-Number(referenced.has(a.id!))).slice(0,500).map(e=>({id:e.id,name:e.name.slice(0,100),muscle:e.muscle,equipment:e.equipment,incrementKg:e.incrementKg,...(e.isolation===undefined?{}:{isolation:e.isolation})}))
 const allowed=new Set(catalog.map(e=>e.id))
 // 세트별 목표·드롭도 함께 — 빠지면 AI가 그 루틴을 고칠 때 세트별 설정이 조용히 지워진다(스펙 3장 6)
 const routines=allRoutines.slice(0,20).map(r=>({id:r.id,name:r.name.slice(0,100),order:r.order,exercises:r.exercises.filter(e=>allowed.has(e.exerciseId)).slice(0,20).map(e=>({exerciseId:e.exerciseId,targetWeight:e.targetWeight,targetReps:e.targetReps,targetSets:e.targetSets,restSeconds:e.restSeconds,...(e.setTargets?.length?{setTargets:e.setTargets}:{})}))}))
 const sessions=recentSessions.map(s=>({id:s.id,routineId:s.routineId,date:s.date,note:s.note.slice(0,200),entries:s.entries.filter(e=>allowed.has(e.exerciseId)).slice(0,20).map(e=>({exerciseId:e.exerciseId,targetWeight:e.targetWeight,targetReps:e.targetReps,targetSets:e.targetSets,sets:e.sets.slice(0,20).map(t=>({status:t.status,weight:t.weight,reps:t.reps,...(t.drops?{drops:t.drops.slice(0,5).map(d=>({weight:d.weight,reps:d.reps}))}:{})}))}))}))
 const now=new Date()
 return {date:localDate(now),catalog,routines,sessions,facts:buildAgentFacts(catalog,routines,sessions,now),consultation:loadCoach().messages.slice(-8).map(m=>`${m.role}: ${m.text.slice(0,600)}`),...(body?{body}:{})}
}
