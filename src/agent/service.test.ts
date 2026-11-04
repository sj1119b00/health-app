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
