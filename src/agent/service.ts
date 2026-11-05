import type { Provider, Connection } from '../ai/controller'
import { loadCoach, getCoachAccessRevision } from '../ai/storage'
import { makeAgentPrompt, parseAgentReply } from './model'
import type { AgentContext, AgentReply } from './types'
import { parseBlueprint, type Blueprint, type ComposeInput } from '../home/blueprint'
import { makeBlueprintPrompt, ORDER_REPAIR } from '../home/composePrompt'
import { makeTipPrompt, parseTip } from '../home/homeTip'
import { localPlan, makePlanPrompt, makeQuestionPrompt, parsePlan, parseQuestion, scopeOf, type NextStep, type Proposal, type Turn } from '../routineChange/plan'
type History={role:'user'|'assistant';text:string}[]
/** 고칠 수 있는 검증 실패 코드면 다시 물을 때 지시문에 붙일 문장, 아니면 undefined */
type Repair=(code:string)=>string|undefined
const FORMAT_REPAIR='FORMAT_REPAIR: The previous response failed validation. Generate a fresh complete object following the original schema and user scope. No prose or Markdown; no extra keys, nulls, numeric strings or invented IDs. Use no numeric characters or percent signs in analysis, flow nodes, reason or question text; put measurements only in typed numeric fields. Check catalog sizes, unique items, array/text bounds and selected routine IDs. If setTargets are present their count must equal targetSets and their first weight/reps must equal targetWeight/targetReps. Do not invent facts, permissions or successful execution.'
const formatRepair:Repair=code=>code==='INVALID_RESPONSE'?FORMAT_REPAIR:undefined
const NO_CHANGE_REPAIR='NO_CHANGE_REPAIR: The previous response proposed no real change, but the user opened routine change because they want their routine changed. Generate a fresh complete plan following the original schema and data.scope with at least one real change: create, delete, or an update that visibly changes an exercise, weight, reps, sets or rest. Keep the changes grounded in the records and as big as the user asked for.'
/**
 * 네이티브 ChatGPT는 한 번에 호출 하나만 받는다(진행 중이면 다른 호출을 바로 거절). 서비스를 버려도 네이티브 호출은 끝까지 가므로
 * (답을 고쳐 다시 묻기·홈 구성 중 루틴 변경 등) 공급자마다 AI 작업을 하나씩 돌린다: 앞 작업의 네이티브 호출이 다시 묻기까지 모두 끝나야
 * 다음 작업이 시작하고, 그때도 유효할 때(check)만 보낸다. 공급자 → 마지막 작업이 끝나면 풀리는 약속.
 */
const nativeQueue=new WeakMap<Provider,Promise<void>>()
function connectionOK(c:Connection):void {if(!c.supported)throw new Error('UNSUPPORTED');if(!c.connected)throw new Error('NOT_CONNECTED');if(!c.planEnabled)throw new Error('PLAN_REQUIRED');if(!c.account&&!c.registrationId)throw new Error('IDENTITY_REQUIRED')}
/** Subscription bridge only. No execution, fixture fallback or credentials in JS. */
export class AgentService {
 private epoch=0
 private disposed=false
 private busy=false
 private nativePending=false
 private rejectPending?: (error:Error)=>void
 private readonly provider:Provider
 constructor(provider:Provider){this.provider=provider}
 analyze(context:AgentContext,history:History=[]):Promise<AgentReply>{return this.run(context,history,'home')}
 chat(context:AgentContext,text:string,history:History=[]):Promise<AgentReply>{
  if(typeof text!=='string'||!text.trim()||text.length>2000)return Promise.reject(new Error('INVALID_INPUT'))
  return this.run(context,[...history,{role:'user',text:text.trim()}],'chat')
 }
 /**
  * AI 홈: 위젯 25종 전부의 순서와 위젯별 채움(대상 운동·흐름도·분석 문장)만 받는다(행동·메시지·카드 빼기 불가).
  * 검증 실패(빠진·중복·모르는 키, 고를 수 없는 운동, 숫자 든 문장)는 응답 전체 거부 → 한 번만 다시 묻고, 그래도 틀리면 INVALID_RESPONSE.
  * input이 없으면(테스트 등) 운동 선택지는 운동 목록 전체.
  */
 composeHome(context:AgentContext,mainExercises:{id:number;name:string}[],input?:ComposeInput):Promise<Blueprint>{
  const ids=new Set(context.catalog.map(e=>e.id).filter((id):id is number=>typeof id==='number'))
  const repair:Repair=code=>code==='INVALID_RESPONSE'?`${FORMAT_REPAIR} ${ORDER_REPAIR}`:undefined
  return this.exec(()=>makeBlueprintPrompt(context,mainExercises,input),raw=>parseBlueprint(raw,(type,id)=>input?!!input.exercises[type]?.includes(id):ids.has(id)),repair)
 }
 /** 홈 운동 시작 아래 한두 줄 분석: 기록 사실만 보고 문장 하나(숫자·URL·마크업 금지). 형식이 틀리면 한 번 다시 묻는다. */
 homeTip(context:AgentContext,lang:'ko'|'en'):Promise<string>{
  return this.exec(()=>makeTipPrompt(context,lang),parseTip,formatRepair)
 }
 /** 루틴 변경 인터뷰: 지금까지의 문답을 보고 그 답에 이어지는 질문 하나(버튼은 선언만), 또는 충분하면 준비 완료. */
 nextRoutineQuestion(context:AgentContext,turns:Turn[]):Promise<NextStep>{
  const snapshot=structuredClone(context),approved=structuredClone(turns)
  return this.exec(()=>makeQuestionPrompt(snapshot,approved),raw=>parseQuestion(raw,snapshot,approved.length),formatRepair)
 }
 /**
  * 루틴 변경: 인터뷰 문답을 받아 루틴별 제안(수정·삭제·새 루틴). 고른 루틴 밖은 건드리지 않는다. 실행은 trusted 실행기만.
  * 사용자는 바꾸려고 들어왔으므로 결과는 늘 실제 변경 하나 이상: 변경 없는 답(NO_CHANGE)은 이유를 붙여 한 번 다시 묻고,
  * 그래도 없으면 기록 규칙(localPlan)으로 만든다. 연결·시간 초과·형식 오류 같은 AI 오류는 그대로 던진다(숨기지 않는다).
  */
 async planRoutines(context:AgentContext,turns:Turn[]):Promise<Proposal[]>{
  const snapshot=structuredClone(context),approved=structuredClone(turns),scope=scopeOf(approved)
  const repair:Repair=code=>code==='NO_CHANGE'?NO_CHANGE_REPAIR:formatRepair(code)
  try{return await this.exec(()=>makePlanPrompt(snapshot,approved,scope),raw=>parsePlan(raw,snapshot,scope),repair)}
  catch(error){if(error instanceof Error&&error.message==='NO_CHANGE')return localPlan(snapshot,scope);throw error}
 }
 cancel():void {this.epoch++;this.rejectPending?.(new Error('CANCELLED'))}
 dispose():void {this.disposed=true;this.cancel()}
 private run(context:AgentContext,history:History,intent:'home'|'chat'):Promise<AgentReply>{
  return this.exec(()=>makeAgentPrompt(context,history,intent),raw=>{
   const reply=parseAgentReply(raw,context)
   if(intent==='home'&&reply.kind!=='view'&&reply.kind!=='question')throw new Error('INVALID_RESPONSE')
   return reply
  })
 }
 /** Shared guards; composition/planning may regenerate once (repair gives the note for a repairable local validation code), never execute mutations. */
 private async exec<T>(build:()=>string,parse:(raw:string)=>T,repair?:Repair):Promise<T>{
  if(this.disposed)throw new Error('DISPOSED')
  if(this.busy||this.nativePending)throw new Error('BUSY')
  const state=loadCoach()
  const accessRevision=getCoachAccessRevision()
  if(!state.consent)throw new Error('CONSENT_REQUIRED')
  if(!state.model)throw new Error('MODEL_REQUIRED')
  this.busy=true
  const epoch=++this.epoch
  let timer:ReturnType<typeof setTimeout>|undefined
  const check=()=>{if(this.disposed||epoch!==this.epoch)throw new Error('CANCELLED');const current=loadCoach();if(!current.consent)throw new Error('CONSENT_REQUIRED');if(current.model!==state.model)throw new Error('MODEL_CHANGED');if(getCoachAccessRevision()!==accessRevision)throw new Error('ACCESS_CHANGED')}
  let stop!:(error:Error)=>void
  const stopped=new Promise<never>((_,reject)=>{stop=reject;this.rejectPending=reject})
  const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>{this.epoch++;stop(new Error('TIMEOUT'))},60000)}
  arm()
  // 앞 작업이 끝나길 기다린다(최대 60초). 기다린 시간은 이 작업의 60초에서 빼고, 차례가 오면 60초를 다시 잰다
  const prev=nativeQueue.get(this.provider)??Promise.resolve()
  let release!:()=>void
  nativeQueue.set(this.provider,new Promise<void>(r=>{release=r}))
  const work=async()=>{
   await prev;check();arm()
   const before=await this.provider.getChatGPTConnection();check();connectionOK(before)
   const models=await this.provider.listChatGPTModels();check()
   if(!models.some(m=>m.slug===state.model))throw new Error('MODEL_UNAVAILABLE')
   const current=await this.provider.getChatGPTConnection();check();connectionOK(current)
   if(current.account!==before.account||current.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
   let prompt=build()
   for(let attempt=0;attempt<2;attempt++){
    check();this.nativePending=true
    // Cancellation cannot abort the native bridge: retain the lock until it settles.
    let raw:string
    try {raw=await this.provider.requestChatGPT(prompt,state.model)}finally{this.nativePending=false}
    check()
    const after=await this.provider.getChatGPTConnection();check();connectionOK(after)
    if(after.account!==before.account||after.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
    let note:string|undefined
    try{return parse(raw)}catch(error){
     // Only local validation failure is repairable, never transport/auth errors.
     note=attempt===0&&error instanceof Error?repair?.(error.message):undefined
     if(!note)throw error
    }
    const models=await this.provider.listChatGPTModels();check()
    if(!models.some(m=>m.slug===state.model))throw new Error('MODEL_UNAVAILABLE')
    const retryConnection=await this.provider.getChatGPTConnection();check();connectionOK(retryConnection)
    if(retryConnection.account!==before.account||retryConnection.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
    // Reuse approved input only, never feed back/log an untrusted raw reply.
    const original=JSON.parse(prompt)
    original.instruction+=' '+note
    prompt=JSON.stringify(original)
   }
   throw new Error('INVALID_RESPONSE')
  }
  const job=work()
  job.then(release,release) // 취소·시간 초과로 먼저 돌아가도 이 작업의 네이티브 호출이 끝나야 다음 작업 차례
  try{return await Promise.race([job,stopped])}finally{if(timer)clearTimeout(timer);this.rejectPending=undefined;this.busy=false}
 }
}
