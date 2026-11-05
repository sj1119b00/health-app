import type { Provider, Connection } from '../ai/controller'
import { loadCoach, getCoachAccessRevision } from '../ai/storage'
import { makeAgentPrompt, parseAgentReply } from './model'
import type { AgentContext, AgentReply } from './types'
import { checkComposition, parseBlueprint, type BlueprintItem, type ComposeRule } from '../home/blueprint'
import { makeBlueprintPrompt, newCardsRepair } from '../home/composePrompt'
import { makePlanPrompt, makeQuestionPrompt, parsePlan, parseQuestion, scopeOf, type NextStep, type Proposal, type Turn } from '../routineChange/plan'
type History={role:'user'|'assistant';text:string}[]
/** 고칠 수 있는 검증 실패 코드면 다시 물을 때 지시문에 붙일 문장, 아니면 undefined */
type Repair=(code:string)=>string|undefined
const FORMAT_REPAIR='FORMAT_REPAIR: The previous response failed validation. Generate a fresh complete object following the original schema and user scope. No prose or Markdown; no extra keys, nulls, numeric strings or invented IDs. Use no numeric characters or percent signs in analysis, flow nodes, reason or question text; put measurements only in typed numeric fields. Check catalog sizes, unique items, array/text bounds and selected routine IDs. If setTargets are present their count must equal targetSets and their first weight/reps must equal targetWeight/targetReps. Do not invent facts, permissions or successful execution.'
const formatRepair:Repair=code=>code==='INVALID_RESPONSE'?FORMAT_REPAIR:undefined
/**
 * 네이티브 ChatGPT는 한 번에 호출 하나만 받는다(진행 중이면 다른 호출을 바로 거절). 서비스를 버려도 네이티브 호출은 끝까지 가므로
 * (답을 고쳐 다시 묻기·홈 구성 중 루틴 변경 등) 공급자마다 앞 호출이 끝나길 기다렸다가, 그때도 유효할 때(check)만 보낸다.
 */
const nativeQueue=new WeakMap<Provider,Promise<unknown>>()
function nativeCall<T>(provider:Provider,check:()=>void,call:()=>Promise<T>):Promise<T>{
 const run=(nativeQueue.get(provider)??Promise.resolve()).then(()=>{check();return call()})
 nativeQueue.set(provider,run.catch(()=>undefined))
 return run
}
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
  * AI 구성 홈: 위젯 설계도만 받는다(행동·메시지 불가). 검증 실패는 INVALID_RESPONSE.
  * rule이 있으면 기본·고정 카드 말고 새 카드가 보여야 한다(사용자가 연동을 알아보게). 형식 오류든 새 카드 부족이든 같은 한 번의 재요청 안에서 고치고,
  * 그래도 못 지키면 INVALID_RESPONSE / TOO_FEW_NEW_CARDS.
  */
 composeHome(context:AgentContext,mainExercises:{id:number;name:string}[],rule?:ComposeRule):Promise<BlueprintItem[]>{
  const ids=new Set(context.catalog.map(e=>e.id).filter((id):id is number=>typeof id==='number'))
  const repair:Repair=code=>rule&&code==='TOO_FEW_NEW_CARDS'?newCardsRepair(rule):formatRepair(code)
  return this.exec(()=>makeBlueprintPrompt(context,mainExercises,rule),raw=>{const items=parseBlueprint(raw,ids);return rule?checkComposition(items,rule):items},repair)
 }
 /** 루틴 변경 인터뷰: 지금까지의 문답을 보고 그 답에 이어지는 질문 하나(버튼은 선언만), 또는 충분하면 준비 완료. */
 nextRoutineQuestion(context:AgentContext,turns:Turn[]):Promise<NextStep>{
  const snapshot=structuredClone(context),approved=structuredClone(turns)
  return this.exec(()=>makeQuestionPrompt(snapshot,approved),raw=>parseQuestion(raw,snapshot,approved.length),formatRepair)
 }
 /** 루틴 변경: 인터뷰 문답을 받아 루틴별 제안(유지·수정·삭제·새 루틴). 고른 루틴 밖은 건드리지 않는다. 실행은 trusted 실행기만. */
 planRoutines(context:AgentContext,turns:Turn[]):Promise<Proposal[]>{
  const snapshot=structuredClone(context),approved=structuredClone(turns),scope=scopeOf(approved)
  return this.exec(()=>makePlanPrompt(snapshot,approved,scope),raw=>parsePlan(raw,snapshot,scope),formatRepair)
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
  // 60초는 이 요청의 몫: 다른 서비스의 네이티브 호출을 기다린 시간(그것도 최대 60초)은 빼고, 처음 네이티브를 잡을 때 다시 잰다
  let owned=false
  const native=<R,>(call:()=>Promise<R>)=>nativeCall(this.provider,()=>{check();if(!owned){owned=true;arm()}},call)
  const work=async()=>{
   const before=await this.provider.getChatGPTConnection();check();connectionOK(before)
   const models=await native(()=>this.provider.listChatGPTModels());check()
   if(!models.some(m=>m.slug===state.model))throw new Error('MODEL_UNAVAILABLE')
   const current=await this.provider.getChatGPTConnection();check();connectionOK(current)
   if(current.account!==before.account||current.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
   let prompt=build()
   for(let attempt=0;attempt<2;attempt++){
    check();this.nativePending=true
    // Cancellation cannot abort the native bridge: retain the lock until it settles.
    let raw:string
    try {raw=await native(()=>this.provider.requestChatGPT(prompt,state.model))}finally{this.nativePending=false}
    check()
    const after=await this.provider.getChatGPTConnection();check();connectionOK(after)
    if(after.account!==before.account||after.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
    let note:string|undefined
    try{return parse(raw)}catch(error){
     // Only local validation failure is repairable, never transport/auth errors.
     note=attempt===0&&error instanceof Error?repair?.(error.message):undefined
     if(!note)throw error
    }
    const models=await native(()=>this.provider.listChatGPTModels());check()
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
  try{return await Promise.race([work(),stopped])}finally{if(timer)clearTimeout(timer);this.rejectPending=undefined;this.busy=false}
 }
}
