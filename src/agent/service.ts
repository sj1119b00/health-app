import type { Provider, Connection } from '../ai/controller'
import type { ChatGPTProgress } from '../lib/chatgptNative'
import { loadCoach, getCoachAccessRevision } from '../ai/storage'
import { makeAgentPrompt, parseAgentReply } from './model'
import type { AgentContext, AgentReply } from './types'
import { parseBlueprint, type Blueprint, type ComposeInput } from '../home/blueprint'
import { makeBlueprintPrompt, ORDER_REPAIR } from '../home/composePrompt'
import { makeTipPrompt, parseTip } from '../home/homeTip'
import { localPlan, makePlanPrompt, makeQuestionPrompt, parsePlan, parseQuestion, scopeOf, type NextStep, type Proposal, type Turn } from '../routineChange/plan'
type History={role:'user'|'assistant';text:string}[]
/** 고칠 수 있는 검증 실패 코드면 다시 물을 때 지시문에 붙일 문장, 아니면 undefined */
export type Repair=(code:string)=>string|undefined
/** 네이티브 줄에 선 AI 작업의 이름 — 채팅 대기 카드가 "앞선 AI 작업(홈 분석) 마무리 기다리는 중"처럼 실제 앞 작업을 보여 준다 */
export type JobLabel='home'|'tip'|'routines'|'chat'|'meal'
/** 코드가 실제로 들어간 단계(스펙 5.2). 앞 작업이 아직 안 끝났을 때만 queue가 온다. repair = 형식 수리 재요청을 실제로 보낼 때 */
export type CallPhase={kind:'queue';ahead:JobLabel}|{kind:'connect'}|{kind:'send'}|{kind:'parse'}|{kind:'repair'}
/**
 * 호출별 예산(스펙 5.3). budgetMs = 차례가 온 뒤(연결 확인부터) 이 작업이 쓸 시간, maxBudgetMs = 연장을 더한 총 상한,
 * queueMs = 앞 작업을 기다리는 최대 시간(이 시간은 예산에서 빼고 따로 잰다), minRepairMs = 형식 수리 재요청을 보낼 최소 남은 예산.
 */
export interface CallOptions{label:JobLabel;
 /** 함께 보낼 사진 한 장(JPEG base64) — 식단 사진 추정 전용 */
 image?:string;budgetMs?:number;maxBudgetMs?:number;queueMs?:number;minRepairMs?:number;onPhase?:(p:CallPhase)=>void;onProgress?:(e:ChatGPTProgress)=>void;
 /** 이 호출에 쓸 모델을 연결된 목록에서 고른다(없으면 설정의 모델). 채팅 모델 선택을 한 곳(src/chat/model.ts)에 모으려고. */
 pickModel?:(models:{slug:string;displayName:string}[],current:string)=>string}
const FORMAT_REPAIR='FORMAT_REPAIR: The previous response failed validation. Generate a fresh complete object following the original schema and user scope. No prose or Markdown; no extra keys, nulls, numeric strings or invented IDs. Use no numeric characters or percent signs in analysis, flow nodes, reason or question text; put measurements only in typed numeric fields. Check catalog sizes, unique items, array/text bounds and selected routine IDs. If setTargets are present their count must equal targetSets and their first weight/reps must equal targetWeight/targetReps. Do not invent facts, permissions or successful execution.'
const formatRepair:Repair=code=>code==='INVALID_RESPONSE'?FORMAT_REPAIR:undefined
const NO_CHANGE_REPAIR='NO_CHANGE_REPAIR: The previous response proposed no real change, but the user opened routine change because they want their routine changed. Generate a fresh complete plan following the original schema and data.scope with at least one real change: create, delete, or an update that visibly changes an exercise, weight, reps, sets or rest. Keep the changes grounded in the records and as big as the user asked for.'
/**
 * 네이티브 ChatGPT는 한 번에 호출 하나만 받는다(진행 중이면 다른 호출을 바로 거절). 그래서 공급자마다 AI 작업을 하나씩 돌린다:
 * 앞 작업의 네이티브 호출이 다시 묻기까지 모두 끝나야 다음 작업이 시작하고, 그때도 유효할 때(check)만 보낸다.
 * 앞 작업을 취소하면 네이티브 요청도 실제로 끊어(cancelChatGPT) 줄이 곧 빈다. 끊을 수 없는 옛 앱이면 그 호출이 끝날 때까지 기다린다.
 */
type QueueEntry={done:Promise<void>;label:JobLabel;settled:boolean}
/** 루틴 변경 대기 화면의 "계속 기다리기"가 실제로 늘릴 수 있게(최대 총 240초). 기본 예산 60초는 그대로. */
const ROUTINES:CallOptions={label:'routines',maxBudgetMs:240000}
const nativeQueue=new WeakMap<Provider,QueueEntry>()
function connectionOK(c:Connection):void {if(!c.supported)throw new Error('UNSUPPORTED');if(!c.connected)throw new Error('NOT_CONNECTED');if(!c.planEnabled)throw new Error('PLAN_REQUIRED');if(!c.account&&!c.registrationId)throw new Error('IDENTITY_REQUIRED')}
/** Subscription bridge only. No execution, fixture fallback or credentials in JS. */
export class AgentService {
 private epoch=0
 private disposed=false
 private busy=false
 private nativePending=false
 /** 이 작업의 네이티브 취소를 이미 보냈나(시간 초과 뒤 dispose가 또 보내지 않게) */
 private cancelSent=false
 private rejectPending?: (error:Error)=>void
 private control?:{extend:(ms:number)=>boolean;canExtend:(ms:number)=>boolean;remaining:()=>number}
 private readonly provider:Provider
 /** 마지막 멈추기·시간 초과가 네이티브 요청을 실제로 끊었나(옛 앱이면 false). 아직 모르면 undefined */
 lastCancelReachedNative:boolean|undefined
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
  return this.exec(()=>makeBlueprintPrompt(context,mainExercises,input),raw=>parseBlueprint(raw,(type,id)=>input?!!input.exercises[type]?.includes(id):ids.has(id)),repair,{label:'home'})
 }
 /** 홈 운동 시작 아래 한두 줄 분석: 기록 사실만 보고 문장 하나(숫자·URL·마크업 금지). 형식이 틀리면 한 번 다시 묻는다. */
 homeTip(context:AgentContext,lang:'ko'|'en'):Promise<string>{
  return this.exec(()=>makeTipPrompt(context,lang),parseTip,formatRepair,{label:'tip'})
 }
 /** 루틴 변경 인터뷰: 지금까지의 문답을 보고 그 답에 이어지는 질문 하나(버튼은 선언만), 또는 충분하면 준비 완료. */
 nextRoutineQuestion(context:AgentContext,turns:Turn[]):Promise<NextStep>{
  const snapshot=structuredClone(context),approved=structuredClone(turns)
  return this.exec(()=>makeQuestionPrompt(snapshot,approved),raw=>parseQuestion(raw,snapshot,approved.length),formatRepair,ROUTINES)
 }
 /**
  * 루틴 변경: 인터뷰 문답을 받아 루틴별 제안(수정·삭제·새 루틴). 고른 루틴 밖은 건드리지 않는다. 실행은 trusted 실행기만.
  * 사용자는 바꾸려고 들어왔으므로 결과는 늘 실제 변경 하나 이상: 변경 없는 답(NO_CHANGE)은 이유를 붙여 한 번 다시 묻고,
  * 그래도 없으면 기록 규칙(localPlan)으로 만든다. 연결·시간 초과·형식 오류 같은 AI 오류는 그대로 던진다(숨기지 않는다).
  */
 async planRoutines(context:AgentContext,turns:Turn[]):Promise<Proposal[]>{
  const snapshot=structuredClone(context),approved=structuredClone(turns),scope=scopeOf(approved)
  const repair:Repair=code=>code==='NO_CHANGE'?NO_CHANGE_REPAIR:formatRepair(code)
  try{return await this.exec(()=>makePlanPrompt(snapshot,approved,scope),raw=>parsePlan(raw,snapshot,scope),repair,ROUTINES)}
  catch(error){if(error instanceof Error&&error.message==='NO_CHANGE')return localPlan(snapshot,scope);throw error}
 }
 /** AI 상담 같은 새 기능의 공용 진입점: 같은 안전장치(동의·계정·모델·줄 서기·취소)에 호출별 예산·단계·진행 이벤트를 더한다. */
 consult<T>(build:()=>string,parse:(raw:string)=>T,repair:Repair|undefined,opts:CallOptions):Promise<T>{return this.exec(build,parse,repair,opts)}
 /** 진행 중인 작업의 마감을 실제로 ms만큼 늘린다(스펙 5.3 "계속 기다리기"). 총 상한을 넘거나 아직 차례 전이면 false. */
 extend(ms:number):boolean{return this.control?.extend(ms)??false}
 /** 지금 ms를 더 늘릴 수 있나(총 상한 안인가) — "계속 기다리기" 버튼을 보일지 */
 canExtend(ms:number):boolean{return this.control?.canExtend(ms)??false}
 /** 진행 중인 작업의 남은 예산(ms). 차례 전이면 예산 전체, 작업이 없으면 0. */
 remainingMs():number{return this.control?.remaining()??0}
 cancel():void {this.epoch++;this.abortNative();this.rejectPending?.(new Error('CANCELLED'))}
 dispose():void {this.disposed=true;this.cancel()}
 /** 내 요청이 네이티브에 걸려 있을 때만 실제로 끊는다(다른 화면의 짧은 호출은 건드리지 않는다). */
 private abortNative():void {
  if(!this.nativePending||this.cancelSent)return
  this.cancelSent=true
  if(!this.provider.cancelChatGPT){this.lastCancelReachedNative=false;return}
  this.provider.cancelChatGPT().then(ok=>{this.lastCancelReachedNative=ok},()=>{this.lastCancelReachedNative=false})
 }
 private run(context:AgentContext,history:History,intent:'home'|'chat'):Promise<AgentReply>{
  return this.exec(()=>makeAgentPrompt(context,history,intent),raw=>{
   const reply=parseAgentReply(raw,context)
   if(intent==='home'&&reply.kind!=='view'&&reply.kind!=='question')throw new Error('INVALID_RESPONSE')
   return reply
  },undefined,{label:intent==='home'?'home':'chat'})
 }
 /** Shared guards; composition/planning may regenerate once (repair gives the note for a repairable local validation code), never execute mutations. */
 private async exec<T>(build:()=>string,parse:(raw:string)=>T,repair:Repair|undefined,opts:CallOptions):Promise<T>{
  if(this.disposed)throw new Error('DISPOSED')
  if(this.busy||this.nativePending)throw new Error('BUSY')
  const state=loadCoach()
  const accessRevision=getCoachAccessRevision()
  if(!state.consent)throw new Error('CONSENT_REQUIRED')
  if(!state.model)throw new Error('MODEL_REQUIRED')
  this.busy=true
  const epoch=++this.epoch
  const budget=opts.budgetMs??60000,cap=Math.max(budget,opts.maxBudgetMs??budget),queueMs=opts.queueMs??60000
  let timer:ReturnType<typeof setTimeout>|undefined,deadline=0,granted=budget,started=false
  const check=()=>{if(this.disposed||epoch!==this.epoch)throw new Error('CANCELLED');const current=loadCoach();if(!current.consent)throw new Error('CONSENT_REQUIRED');if(current.model!==state.model)throw new Error('MODEL_CHANGED');if(getCoachAccessRevision()!==accessRevision)throw new Error('ACCESS_CHANGED')}
  let stop!:(error:Error)=>void
  const stopped=new Promise<never>((_,reject)=>{stop=reject;this.rejectPending=reject})
  const armAt=(at:number)=>{clearTimeout(timer);deadline=at;timer=setTimeout(()=>{this.epoch++;this.abortNative();stop(new Error('TIMEOUT'))},Math.max(0,at-Date.now()))}
  this.lastCancelReachedNative=undefined
  this.cancelSent=false
  this.control={
   extend:ms=>{if(!started||granted+ms>cap)return false;granted+=ms;armAt(deadline+ms);return true},
   canExtend:ms=>started&&granted+ms<=cap,
   remaining:()=>started?Math.max(0,deadline-Date.now()):budget,
  }
  // 앞 작업이 끝나길 기다린다(최대 queueMs). 기다린 시간은 이 작업의 예산에서 빼고, 차례가 오면 예산을 잰다.
  armAt(Date.now()+queueMs)
  const prev=nativeQueue.get(this.provider)
  let release!:()=>void
  const entry:QueueEntry={done:new Promise<void>(r=>{release=r}),label:opts.label,settled:false}
  nativeQueue.set(this.provider,entry)
  const work=async()=>{
   if(prev&&!prev.settled){opts.onPhase?.({kind:'queue',ahead:prev.label});await prev.done}
   check();started=true;armAt(Date.now()+budget)
   opts.onPhase?.({kind:'connect'})
   const before=await this.provider.getChatGPTConnection();check();connectionOK(before)
   const models=await this.provider.listChatGPTModels();check()
   const model=opts.pickModel?opts.pickModel(models,state.model):state.model
   if(!models.some(m=>m.slug===model))throw new Error('MODEL_UNAVAILABLE')
   const current=await this.provider.getChatGPTConnection();check();connectionOK(current)
   if(current.account!==before.account||current.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
   let prompt=build()
   for(let attempt=0;attempt<2;attempt++){
    check();this.nativePending=true
    opts.onPhase?.({kind:attempt?'repair':'send'})
    // 네이티브 취소(cancelChatGPT)가 없는 옛 앱이면 이 호출은 끝날 때까지 간다: 그때까지 줄을 잡고 있는다.
    let raw:string
    try {raw=await (opts.onProgress||opts.image?this.provider.requestChatGPT(prompt,model,{onProgress:opts.onProgress,image:opts.image}):this.provider.requestChatGPT(prompt,model))}finally{this.nativePending=false}
    check()
    const after=await this.provider.getChatGPTConnection();check();connectionOK(after)
    if(after.account!==before.account||after.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
    let note:string|undefined
    opts.onPhase?.({kind:'parse'})
    try{return parse(raw)}catch(error){
     // Only local validation failure is repairable, never transport/auth errors. 남은 예산이 모자라면 다시 묻지 않는다(수십 초 걸린다).
     note=attempt===0&&error instanceof Error?repair?.(error.message):undefined
     if(!note||(opts.minRepairMs!==undefined&&this.remainingMs()<opts.minRepairMs))throw error
    }
    const models=await this.provider.listChatGPTModels();check()
    if(!models.some(m=>m.slug===model))throw new Error('MODEL_UNAVAILABLE')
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
  const settle=()=>{entry.settled=true;release()}
  job.then(settle,settle) // 취소·시간 초과로 먼저 돌아가도 이 작업의 네이티브 호출이 끝나야 다음 작업 차례
  try{return await Promise.race([job,stopped])}finally{if(timer)clearTimeout(timer);this.rejectPending=undefined;this.control=undefined;this.busy=false}
 }
}
