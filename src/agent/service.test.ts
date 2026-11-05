import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {AgentService} from './service'
import {initialCoach,saveCoach} from '../ai/storage'
import type {Provider} from '../ai/controller'
import type {AgentContext} from './types'
import type {Turn} from '../routineChange/plan'
import {DEFAULT_ORDER} from '../home/blueprint'
const context:AgentContext={date:'2026-11-03',catalog:[],routines:[],sessions:[],facts:[],consultation:[]}
const question=JSON.stringify({kind:'question',text:'오늘 컨디션은 어떤가요?',choices:['좋아요','쉬고 싶어요']})
function provider():Provider{return {getChatGPTConnection:vi.fn().mockResolvedValue({supported:true,connected:true,planEnabled:true,account:'a',registrationId:'r'}),connectChatGPT:vi.fn(),disconnectChatGPT:vi.fn(),listChatGPTModels:vi.fn().mockResolvedValue([{slug:'model',displayName:'Model'}]),requestChatGPT:vi.fn().mockResolvedValue(question)}}
/** 모델에 보낸 프롬프트들(JSON) */
const sent=(p:Provider)=>vi.mocked(p.requestChatGPT).mock.calls.map(c=>JSON.parse(c[0]))
beforeEach(()=>saveCoach({...initialCoach(),consent:true,model:'model'}))
afterEach(()=>{vi.useRealTimers();localStorage.clear()})
const homeReply=JSON.stringify({kind:'home',order:DEFAULT_ORDER,fills:{partSets:{analysis:'Legs are light lately'}}})
const planContext:AgentContext={...context,routines:[{id:1,name:'A',order:0,exercises:[]}]}
// 인터뷰에서 루틴 A(1)만 골랐다 → 범위는 A만
const answers:Turn[]=[{q:{text:'Which routine?',multi:true,choices:[{label:'A',routineId:1},{label:'B',routineId:2}]},picked:[0],note:'',skipped:false}]
// 루틴 변경 결과는 늘 실제 변경 하나 이상이어야 한다(유지만 있는 답은 NO_CHANGE)
const planReply=JSON.stringify({kind:'plan',proposals:[{operation:'delete',routineId:1,reason:'Archive the routine'}]})
const keepReply=JSON.stringify({kind:'plan',proposals:[{operation:'keep',routineId:1,reason:'Keep the routine'}]})

describe('routine change never ends with "nothing to change"',()=>{
 const ex=(exerciseId:number)=>({exerciseId,targetWeight:40,targetReps:10,targetSets:3,restSeconds:90})
 const c:AgentContext={...planContext,catalog:[1,2,3].map(id=>({id,name:`e${id}`,muscle:'가슴',equipment:'freeweight',incrementKg:2.5})) as AgentContext['catalog'],routines:[{id:1,name:'A',order:0,exercises:[ex(1),ex(2)]}]} // i18n-ok: 테스트 데이터
 it('asks once more with the reason when the model proposes no change, and uses that change',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValueOnce(keepReply).mockResolvedValueOnce(planReply)
  expect(await new AgentService(p).planRoutines(c,answers)).toEqual([{operation:'delete',routineId:1,reason:'Archive the routine'}])
  const [first,second]=sent(p)
  expect(second.data).toEqual(first.data)
  expect(second.instruction).toContain('NO_CHANGE_REPAIR')
  expect(second.instruction).not.toContain('FORMAT_REPAIR')
 })
 it('falls back to a record-based local change when the retry still changes nothing',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue(keepReply)
  const out=await new AgentService(p).planRoutines(c,answers)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  expect(out).toHaveLength(1)
  expect(out[0]).toMatchObject({operation:'update',routineId:1,local:true})
  expect(out[0].exercises!.map(e=>e.exerciseId)).toEqual([1,3])
 })
 it.each(['NETWORK','TIMEOUT'])('does not hide AI error %s behind a local plan',async code=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValueOnce(keepReply).mockRejectedValueOnce(new Error(code))
  await expect(new AgentService(p).planRoutines(c,answers)).rejects.toThrow(code)
 })
})

describe('bounded response repair',()=>{
 it('validates repair against the original approved routine scope, not mutated caller objects',async()=>{
  const c=structuredClone(planContext),a=structuredClone(answers),p=provider()
  c.routines.push({id:2,name:'B',order:1,exercises:[]})
  vi.mocked(p.requestChatGPT).mockImplementationOnce(async()=>{
   a[0].picked.push(1)
   return 'bad'
  }).mockResolvedValueOnce(JSON.stringify({kind:'plan',proposals:[{operation:'delete',routineId:2,reason:'Archive routine'}]}))
  await expect(new AgentService(p).planRoutines(c,a)).rejects.toThrow('INVALID_RESPONSE')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })
 it('never sends a repair for a valid fenced home response',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue('```json\n'+homeReply+'\n```')
  expect((await new AgentService(p).composeHome(context,[])).order).toHaveLength(25)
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
  expect(kind==='home'?(result as {order:unknown[]}).order:result).toHaveLength(kind==='home'?25:1)
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  const [first,second]=sent(p)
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
// 요청(2026-11-05 개정): 홈은 25종을 늘 모두 보이고 AI는 순서·채움만 — 빠지거나 겹친 순서는 이유를 알려 한 번만 다시 묻는다
describe('home composition ranks every card and the routine interview',()=>{
 const input={ready:[...DEFAULT_ORDER],exercises:{lineEx:[1],beforeAfter:[]},pinned:[],hidden:[]}
 const reply=(order:readonly string[],fills:object={})=>JSON.stringify({kind:'home',order,fills})
 it('asks once more when the order drops a card, with the same approved data and the order repair note',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValueOnce(reply(DEFAULT_ORDER.slice(1))).mockResolvedValueOnce(reply(DEFAULT_ORDER,{lineEx:{exerciseId:1}}))
  const out=await new AgentService(p).composeHome(context,[],input)
  expect(out.order).toEqual(DEFAULT_ORDER);expect(out.fills.lineEx).toEqual({exerciseId:1})
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  const [first,second]=sent(p)
  expect(first.instruction).not.toContain('HOME_REPAIR')
  expect(second.instruction).toContain('FORMAT_REPAIR');expect(second.instruction).toContain('HOME_REPAIR');expect(second.data).toEqual(first.data)
 })
 it('only lets a card pick an exercise the app can draw for it; never more than two requests',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue(reply(DEFAULT_ORDER,{beforeAfter:{exerciseId:1}}))
  await expect(new AgentService(p).composeHome(context,[],input)).rejects.toThrow('INVALID_RESPONSE');expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
 })
 it('routine interview: a malformed question is repaired once instead of stopping the interview',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValueOnce(JSON.stringify({kind:'question',text:'주 3회 할까요?',choices:[{label:'네'},{label:'아니요'}]})).mockResolvedValueOnce(JSON.stringify({kind:'question',text:'얼마나 할까요?',choices:[{label:'주 3회'},{label:'주 4회'}]}))
  expect(await new AgentService(p).nextRoutineQuestion(context,[])).toMatchObject({kind:'question',question:{text:'얼마나 할까요?'}})
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  expect(sent(p)[1].instruction).toContain('question text')
 })
 it('routine interview: one question per call, built from the answers so far',async()=>{
  const p=provider();vi.mocked(p.requestChatGPT).mockResolvedValue(JSON.stringify({kind:'question',text:'무엇을 원해요?',choices:[{label:'근육'},{label:'힘'}]}))
  const turns=[{q:{text:'첫 질문',multi:false,choices:[{label:'가'},{label:'나'}]},picked:[1],note:'',skipped:false}]
  expect(await new AgentService(p).nextRoutineQuestion(context,turns)).toEqual({kind:'question',question:{text:'무엇을 원해요?',multi:false,choices:[{label:'근육'},{label:'힘'}]}})
  expect(sent(p)[0].data.interview).toEqual([{question:'첫 질문',choices:[{label:'가'},{label:'나'}],answer:['나']}])
 })
})
// 회귀(리뷰 2026-11-05): 네이티브는 한 번에 하나만 받는다 — 버린 서비스의 호출이 남아 있으면 새 서비스는 실패하지 말고 기다린다
describe('native bridge takes one call at a time across services',()=>{
 const next=JSON.stringify({kind:'question',text:'무엇을 원해요?',choices:[{label:'근육'},{label:'힘'}]})
 /** 네이티브 클라이언트처럼: 목록·요청이 진행 중이면 다른 목록·요청을 바로 거절한다 */
 function locked(){
  const p=provider(),pending:((raw:string)=>void)[]=[];let busy=false
  const lock=<T,>(f:()=>Promise<T>)=>async()=>{if(busy)throw new Error('Another ChatGPT operation is already in progress.');busy=true;try{return await f()}finally{busy=false}}
  vi.mocked(p.listChatGPTModels).mockImplementation(lock(async()=>[{slug:'model',displayName:'Model'}]))
  vi.mocked(p.requestChatGPT).mockImplementation(lock(()=>new Promise<string>(r=>{pending.push(r)})))
  return {p,pending}
 }
 const tick=()=>new Promise(r=>setTimeout(r,10))
 it('a new service waits for the call an abandoned one left in the bridge, then asks',async()=>{
  const {p,pending}=locked()
  const first=new AgentService(p),abandoned=expect(first.nextRoutineQuestion(context,[])).rejects.toThrow('CANCELLED')
  await vi.waitFor(()=>expect(pending).toHaveLength(1));first.dispose();await abandoned
  const second=new AgentService(p).nextRoutineQuestion(context,[])
  await tick();expect(p.listChatGPTModels).toHaveBeenCalledTimes(1) // 앞 요청이 아직 네이티브에 있다
  pending[0](next)
  await vi.waitFor(()=>expect(pending).toHaveLength(2));pending[1](next)
  await expect(second).resolves.toMatchObject({kind:'question'})
 })
 it('never sends a queued call whose service was dropped while waiting',async()=>{
  const {p,pending}=locked()
  const first=new AgentService(p).nextRoutineQuestion(context,[])
  await vi.waitFor(()=>expect(pending).toHaveLength(1))
  const waiting=new AgentService(p),dropped=expect(waiting.nextRoutineQuestion(context,[])).rejects.toThrow('CANCELLED')
  await tick();waiting.dispose();await dropped
  pending[0](next);await expect(first).resolves.toMatchObject({kind:'question'})
  await tick();expect(p.listChatGPTModels).toHaveBeenCalledTimes(1);expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
 })
 it('one job finishes on the bridge, its repair retry included, before the next service starts',async()=>{
  const {p,pending}=locked()
  const a=new AgentService(p).nextRoutineQuestion(context,[]),b=new AgentService(p).nextRoutineQuestion(context,[])
  await vi.waitFor(()=>expect(pending).toHaveLength(1));pending[0]('not json') // A의 첫 답은 형식 오류 → 한 번 다시
  await vi.waitFor(()=>expect(pending).toHaveLength(2))
  expect(p.listChatGPTModels).toHaveBeenCalledTimes(2) // 둘 다 A — B는 A의 다시 묻기 사이에 끼어들지 않는다
  pending[1](next);await expect(a).resolves.toMatchObject({kind:'question'})
  await vi.waitFor(()=>expect(pending).toHaveLength(3));pending[2](next)
  await expect(b).resolves.toMatchObject({kind:'question'})
 })
 it('time spent waiting for another call does not eat into the 60s budget',async()=>{
  vi.useFakeTimers()
  const {p,pending}=locked()
  const first=new AgentService(p),abandoned=expect(first.nextRoutineQuestion(context,[])).rejects.toThrow('CANCELLED')
  await vi.waitFor(()=>expect(pending).toHaveLength(1));first.dispose();await abandoned
  const second=new AgentService(p).nextRoutineQuestion(context,[])
  await vi.advanceTimersByTimeAsync(55000);pending[0](next) // 버린 요청이 55초 뒤에 끝나고
  await vi.waitFor(()=>expect(pending).toHaveLength(2))
  await vi.advanceTimersByTimeAsync(35000);pending[1](next) // 이 요청 몫은 35초 — 기다린 시간을 빼면 60초 안
  await expect(second).resolves.toMatchObject({kind:'question'})
 })
 it('gives up without sending anything when the bridge stays busy past the budget',async()=>{
  vi.useFakeTimers()
  const {p,pending}=locked()
  const first=new AgentService(p),abandoned=expect(first.nextRoutineQuestion(context,[])).rejects.toThrow('CANCELLED')
  await vi.waitFor(()=>expect(pending).toHaveLength(1));first.dispose();await abandoned
  const second=expect(new AgentService(p).nextRoutineQuestion(context,[])).rejects.toThrow('TIMEOUT')
  await vi.advanceTimersByTimeAsync(60001);await second
  pending[0](next);await vi.advanceTimersByTimeAsync(10)
  expect(p.listChatGPTModels).toHaveBeenCalledTimes(1);expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
 })
})
