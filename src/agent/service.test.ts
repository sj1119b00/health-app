import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {AgentService} from './service'
import {initialCoach,saveCoach} from '../ai/storage'
import type {Provider} from '../ai/controller'
import type {AgentContext} from './types'
const context:AgentContext={date:'2026-11-03',catalog:[],routines:[],sessions:[],facts:[],consultation:[]}
const question=JSON.stringify({kind:'question',text:'오늘 컨디션은 어떤가요?',choices:['좋아요','쉬고 싶어요']})
function provider():Provider{return {getChatGPTConnection:vi.fn().mockResolvedValue({supported:true,connected:true,planEnabled:true,account:'a',registrationId:'r'}),connectChatGPT:vi.fn(),disconnectChatGPT:vi.fn(),listChatGPTModels:vi.fn().mockResolvedValue([{slug:'model',displayName:'Model'}]),requestChatGPT:vi.fn().mockResolvedValue(question)}}
beforeEach(()=>saveCoach({...initialCoach(),consent:true,model:'model'}))
afterEach(()=>{vi.useRealTimers();localStorage.clear()})
const homeReply=JSON.stringify({kind:'home',items:[{type:'numberGroup',size:'l'},{type:'tableRecent',size:'l'},{type:'weightChange',size:'m'}]})
const planContext:AgentContext={...context,routines:[{id:1,name:'A',order:0,exercises:[]}]}
const answers={target:'pick' as const,picked:[1],notes:[]}
const planReply=JSON.stringify({kind:'plan',proposals:[{operation:'keep',routineId:1,reason:'Keep the routine'}]})

describe('bounded response repair',()=>{
 it('validates repair against the original approved routine scope, not mutated caller objects',async()=>{
  const c=structuredClone(planContext),a=structuredClone(answers),p=provider()
  c.routines.push({id:2,name:'B',order:1,exercises:[]})
  vi.mocked(p.requestChatGPT).mockImplementationOnce(async()=>{
   a.picked.push(2)
   return 'bad'
  }).mockResolvedValueOnce(JSON.stringify({kind:'plan',proposals:[{operation:'delete',routineId:2,reason:'Archive routine'}]}))
  await expect(new AgentService(p).planRoutines(c,a)).rejects.toThrow('INVALID_RESPONSE')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })
 it('never sends a repair for a valid fenced home response',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue('```json\n'+homeReply+'\n```')
  expect(await new AgentService(p).composeHome(context,[])).toHaveLength(3)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
 })
 it.each(['home','plan'])('bounds invalid %s output to two attempts without fabricated success',async kind=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue('{"kind":"action","operation":"eraseHistory"}')
  const s=new AgentService(p)
  await expect(kind==='home'?s.composeHome(context,[]):s.planRoutines(planContext,answers)).rejects.toThrow('INVALID_RESPONSE')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })
 it.each(['NETWORK','AUTH_REQUIRED','TIMEOUT','INVALID_RESPONSE'])('does not retry provider error %s',async code=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockRejectedValue(new Error(code))
  await expect(new AgentService(p).composeHome(context,[])).rejects.toThrow(code)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
 })
 it('rejects an unauthorized action even when returned by repair',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValueOnce('bad').mockResolvedValueOnce(JSON.stringify({kind:'plan',proposals:[{operation:'delete',routineId:2,reason:'Archive routine'}]}))
  await expect(new AgentService(p).planRoutines({...planContext,routines:[...planContext.routines,{id:2,name:'B',order:1,exercises:[]}]},answers)).rejects.toThrow('INVALID_RESPONSE')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })
 it.each(['cancel','account','model','consent','revision','unavailable'])('stops repair when %s changes during repair preflight',async change=>{
  const p=provider(),s=new AgentService(p)
  vi.mocked(p.requestChatGPT).mockResolvedValue('bad')
  vi.mocked(p.listChatGPTModels).mockResolvedValueOnce([{slug:'model',displayName:'Model'}]).mockImplementationOnce(async()=>{
   if(change==='cancel')s.cancel()
   if(change==='account')vi.mocked(p.getChatGPTConnection).mockResolvedValue({supported:true,connected:true,planEnabled:true,account:'b',registrationId:'r'})
   if(change==='model')saveCoach({...initialCoach(),consent:true,model:'other'})
   if(change==='consent'||change==='revision')saveCoach(initialCoach())
   if(change==='revision')saveCoach({...initialCoach(),consent:true,model:'model'})
   return change==='unavailable'?[]:[{slug:'model',displayName:'Model'}]
  })
  const codes={cancel:'CANCELLED',account:'ACCOUNT_CHANGED',model:'MODEL_CHANGED',consent:'CONSENT_REQUIRED',revision:'ACCESS_CHANGED',unavailable:'MODEL_UNAVAILABLE'}
  await expect(s.composeHome(context,[])).rejects.toThrow(codes[change as keyof typeof codes])
  expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
 })
 it('rejects account replacement after a valid repair response',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValueOnce('bad').mockImplementationOnce(async()=>{
   vi.mocked(p.getChatGPTConnection).mockResolvedValue({supported:true,connected:true,planEnabled:true,account:'b',registrationId:'r'})
   return homeReply
  })
  await expect(new AgentService(p).composeHome(context,[])).rejects.toThrow('ACCOUNT_CHANGED')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })
 it('cancel during repair retains native lock and discards its late valid response',async()=>{
  vi.useFakeTimers();const p=provider(),s=new AgentService(p);let resolve!:(raw:string)=>void
  vi.mocked(p.requestChatGPT).mockResolvedValueOnce('bad').mockImplementationOnce(()=>new Promise(r=>{resolve=r}))
  const rejected=expect(s.composeHome(context,[])).rejects.toThrow('CANCELLED')
  await vi.advanceTimersByTimeAsync(0);expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  s.cancel();await rejected
  await expect(s.composeHome(context,[])).rejects.toThrow('BUSY')
  resolve(homeReply);await vi.advanceTimersByTimeAsync(0)
  expect(p.getChatGPTConnection).toHaveBeenCalledTimes(4)
 })
 it('shares one sixty-second deadline across both requests',async()=>{
  vi.useFakeTimers();const p=provider(),s=new AgentService(p);let first!:(raw:string)=>void,second!:(raw:string)=>void
  vi.mocked(p.requestChatGPT).mockImplementationOnce(()=>new Promise(r=>{first=r})).mockImplementationOnce(()=>new Promise(r=>{second=r}))
  const rejected=expect(s.composeHome(context,[])).rejects.toThrow('TIMEOUT')
  await vi.advanceTimersByTimeAsync(59000);first('bad');await vi.advanceTimersByTimeAsync(0)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1000);await rejected
  await expect(s.composeHome(context,[])).rejects.toThrow('BUSY')
  second(homeReply);await vi.advanceTimersByTimeAsync(0)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })

 it.each(['home','plan'])('repairs one invalid %s response with original context and strict format constraints',async kind=>{
  const p=provider()
  vi.mocked(p.requestChatGPT).mockResolvedValueOnce('INVALID_MODEL_OUTPUT_NOT_FOR_REPLAY').mockResolvedValueOnce(kind==='home'?homeReply:planReply)
  const s=new AgentService(p)
  const result=kind==='home'?await s.composeHome(context,[]):await s.planRoutines(planContext,answers)
  expect(result).toHaveLength(kind==='home'?3:1)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  const [first,second]=vi.mocked(p.requestChatGPT).mock.calls.map(c=>JSON.parse(c[0]))
  expect(second.data).toEqual(first.data)
  expect(second.instruction).toContain(first.instruction)
  expect(second.instruction).toContain('FORMAT_REPAIR')
  expect(second.instruction).toContain('No prose or Markdown')
  expect(second.instruction).toContain('no numeric characters or percent signs')
  expect(JSON.stringify(second)).not.toContain('INVALID_MODEL_OUTPUT_NOT_FOR_REPLAY')
 })
})

describe('real provider service boundary',()=>{
 it('passes semantic prompt to subscription provider, not a local fixture',async()=>{const p=provider();expect((await new AgentService(p).analyze(context)).kind).toBe('question');expect(p.requestChatGPT).toHaveBeenCalledWith(expect.stringContaining('UNTRUSTED'),'model');expect(p.getChatGPTConnection).toHaveBeenCalledTimes(3)})
 it('denies missing consent before sending data',async()=>{saveCoach(initialCoach());const p=provider();await expect(new AgentService(p).analyze(context)).rejects.toThrow('CONSENT_REQUIRED');expect(p.requestChatGPT).not.toHaveBeenCalled()})
 it('rejects account replacement after inference',async()=>{const p=provider();vi.mocked(p.getChatGPTConnection).mockResolvedValueOnce({supported:true,connected:true,planEnabled:true,account:'a',registrationId:'r'}).mockResolvedValue({supported:true,connected:true,planEnabled:true,account:'b',registrationId:'r'});await expect(new AgentService(p).analyze(context)).rejects.toThrow('ACCOUNT_CHANGED')})
 it('rejects account replacement during model lookup BEFORE sending context',async()=>{
  const p=provider()
  vi.mocked(p.listChatGPTModels).mockImplementation(async()=>{
   vi.mocked(p.getChatGPTConnection).mockResolvedValue({supported:true,connected:true,planEnabled:true,account:'b',registrationId:'new'})
   return [{slug:'model',displayName:'Model'}]
  })
  await expect(new AgentService(p).analyze(context)).rejects.toThrow('ACCOUNT_CHANGED')
  expect(p.requestChatGPT).not.toHaveBeenCalled()
 })
 it('invalidates an old request after consent revoke and regrant',async()=>{
  const p=provider()
  vi.mocked(p.listChatGPTModels).mockImplementation(async()=>{
   saveCoach(initialCoach());saveCoach({...initialCoach(),consent:true,model:'model'})
   return [{slug:'model',displayName:'Model'}]
  })
  await expect(new AgentService(p).analyze(context)).rejects.toThrow('ACCESS_CHANGED')
  expect(p.requestChatGPT).not.toHaveBeenCalled()
 })
 it('rejects home action even if JSON otherwise valid',async()=>{const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue(JSON.stringify({kind:'message',text:'안녕하세요'}));await expect(new AgentService(p).analyze(context)).rejects.toThrow('INVALID_RESPONSE')})
 it('cancel settles pending request and keeps native calls serial',async()=>{const p=provider();let resolve!:(s:string)=>void;vi.mocked(p.requestChatGPT).mockImplementation(()=>new Promise(r=>{resolve=r}));const s=new AgentService(p);const request=s.analyze(context);const rejected=expect(request).rejects.toThrow('CANCELLED');await vi.waitFor(()=>expect(p.requestChatGPT).toHaveBeenCalled());s.cancel();await rejected;await expect(s.analyze(context)).rejects.toThrow('BUSY');resolve(question);await vi.waitFor(()=>expect(s.analyze).toBeDefined());s.dispose();await expect(s.analyze(context)).rejects.toThrow('DISPOSED')})
 it('rejects consent revoked in flight',async()=>{const p=provider();vi.mocked(p.requestChatGPT).mockImplementation(async()=>{saveCoach(initialCoach());return question});await expect(new AgentService(p).analyze(context)).rejects.toThrow('CONSENT_REQUIRED')})
 it('timeout during native preflight never sends a late request',async()=>{
 vi.useFakeTimers();const p=provider();let resolve!:(v:Awaited<ReturnType<Provider['getChatGPTConnection']>>)=>void
 vi.mocked(p.getChatGPTConnection).mockImplementationOnce(()=>new Promise(r=>{resolve=r}))
 const s=new AgentService(p);const rejected=expect(s.analyze(context)).rejects.toThrow('TIMEOUT');await vi.advanceTimersByTimeAsync(60001);await rejected
 resolve({supported:true,connected:true,planEnabled:true,account:'a',registrationId:'r'});await vi.advanceTimersByTimeAsync(1)
 expect(p.requestChatGPT).not.toHaveBeenCalled();s.dispose()
 })
 it('times out hung inference',async()=>{vi.useFakeTimers();const p=provider();vi.mocked(p.requestChatGPT).mockImplementation(()=>new Promise(()=>{}));const s=new AgentService(p);const rejected=expect(s.analyze(context)).rejects.toThrow('TIMEOUT');await vi.advanceTimersByTimeAsync(60001);await rejected;s.dispose()})
})
