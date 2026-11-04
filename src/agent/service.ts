import type { Provider, Connection } from '../ai/controller'
import { loadCoach, getCoachAccessRevision } from '../ai/storage'
import { makeAgentPrompt, parseAgentReply } from './model'
import type { AgentContext, AgentReply } from './types'
import { parseBlueprint, type BlueprintItem } from '../home/blueprint'
import { makeBlueprintPrompt } from '../home/composePrompt'
import { makePlanPrompt, parsePlan, type Answers, type Proposal } from '../routineChange/plan'
type History={role:'user'|'assistant';text:string}[]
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
 /** AI 구성 홈: 위젯 설계도만 받는다(행동·메시지 불가). 검증 실패는 INVALID_RESPONSE. */
 composeHome(context:AgentContext,mainExercises:{id:number;name:string}[]):Promise<BlueprintItem[]>{
  const ids=new Set(context.catalog.map(e=>e.id).filter((id):id is number=>typeof id==='number'))
  return this.exec(()=>makeBlueprintPrompt(context,mainExercises),raw=>parseBlueprint(raw,ids),true)
 }
 /** 루틴 변경: 답변을 받아 루틴별 제안(유지·수정·삭제·새 루틴). 실행은 trusted 실행기만. */
 planRoutines(context:AgentContext,answers:Answers):Promise<Proposal[]>{
  const snapshot=structuredClone(context),approvedAnswers=structuredClone(answers)
  return this.exec(()=>makePlanPrompt(snapshot,approvedAnswers),raw=>parsePlan(raw,snapshot,approvedAnswers),true)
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
 /** Shared guards; composition/planning may regenerate once, never execute mutations. */
 private async exec<T>(build:()=>string,parse:(raw:string)=>T,repair=false):Promise<T>{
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
  const stopped=new Promise<never>((_,reject)=>{this.rejectPending=reject;timer=setTimeout(()=>{this.epoch++;reject(new Error('TIMEOUT'))},60000)})
  const work=async()=>{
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
    try{return parse(raw)}catch(error){
     // Only local validation failure is repairable, never transport/auth errors.
     if(!repair||attempt!==0||!(error instanceof Error)||error.message!=='INVALID_RESPONSE')throw error
    }
    const models=await this.provider.listChatGPTModels();check()
    if(!models.some(m=>m.slug===state.model))throw new Error('MODEL_UNAVAILABLE')
    const retryConnection=await this.provider.getChatGPTConnection();check();connectionOK(retryConnection)
    if(retryConnection.account!==before.account||retryConnection.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
    // Reuse approved input only, never feed back/log an untrusted raw reply.
    const original=JSON.parse(prompt)
    original.instruction+=' FORMAT_REPAIR: The previous response failed validation. Generate a fresh complete object following the original schema and user scope. No prose or Markdown; no extra keys, nulls, numeric strings or invented IDs. Use no numeric characters or percent signs in analysis, flow nodes or reason; put measurements only in typed numeric fields. Check catalog sizes, unique items, array/text bounds and selected routine IDs. If setTargets are present their count must equal targetSets and their first weight/reps must equal targetWeight/targetReps. Do not invent facts, permissions or successful execution.'
    prompt=JSON.stringify(original)
   }
   throw new Error('INVALID_RESPONSE')
  }
  try{return await Promise.race([work(),stopped])}finally{if(timer)clearTimeout(timer);this.rejectPending=undefined;this.busy=false}
 }
}
