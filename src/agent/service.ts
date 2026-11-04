import type { Provider, Connection } from '../ai/controller'
import { loadCoach, getCoachAccessRevision } from '../ai/storage'
import { makeAgentPrompt, parseAgentReply } from './model'
import type { AgentContext, AgentReply } from './types'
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
 cancel():void {this.epoch++;this.rejectPending?.(new Error('CANCELLED'))}
 dispose():void {this.disposed=true;this.cancel()}
 private async run(context:AgentContext,history:History,intent:'home'|'chat'):Promise<AgentReply>{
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
   const prompt=makeAgentPrompt(context,history,intent)
   check();this.nativePending=true
   // Cancellation cannot abort the native bridge: retain the lock until it settles.
   let raw:string
   try {raw=await this.provider.requestChatGPT(prompt,state.model)}finally{this.nativePending=false}
   check()
   const after=await this.provider.getChatGPTConnection();check();connectionOK(after)
   if(after.account!==before.account||after.registrationId!==before.registrationId)throw new Error('ACCOUNT_CHANGED')
   const reply=parseAgentReply(raw,context)
   if(intent==='home'&&reply.kind!=='view'&&reply.kind!=='question')throw new Error('INVALID_RESPONSE')
   return reply
  }
  try{return await Promise.race([work(),stopped])}finally{if(timer)clearTimeout(timer);this.rejectPending=undefined;this.busy=false}
 }
}
