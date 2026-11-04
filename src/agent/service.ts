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
  return this.exec(()=>makeBlueprintPrompt(context,mainExercises),raw=>parseBlueprint(raw,ids))
 }
 /** 루틴 변경: 답변을 받아 루틴별 제안(유지·수정·삭제·새 루틴). 실행은 trusted 실행기만. */
 planRoutines(context:AgentContext,answers:Answers):Promise<Proposal[]>{
  return this.exec(()=>makePlanPrompt(context,answers),raw=>parsePlan(raw,context,answers))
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
 /** 연결·동의·모델·계정 확인을 앞뒤로 하고 한 번의 구독 요청을 보낸다. 같은 안전장치를 모든 AI 용도가 공유한다. */
 private async exec<T>(build:()=>string,parse:(raw:string)=>T):Promise<T>{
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
   const prompt=build()
   check();this.nativePending=true
   // Cancellation cannot abort the native bridge: retain the lock until it settles.
   let raw:string
   try {raw=await this.provider.requestChatGPT(prompt,state.model)}finally{this.nativePending=false}
   check()
   const after=await this.provider.getChatGPTConnection();check();connectionOK(after)
   if(after.account!==before.account||after.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
   return parse(raw)
  }
  try{return await Promise.race([work(),stopped])}finally{if(timer)clearTimeout(timer);this.rejectPending=undefined;this.busy=false}
 }
}
