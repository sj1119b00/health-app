import { describe,it,expect } from 'vitest'
import { makeAgentPrompt,parseAgentReply } from './model'
import type { AgentContext } from './types'
const context:AgentContext={date:'2026-11-03',catalog:[{id:1,name:'스쿼트',muscle:'하체',equipment:'freeweight',incrementKg:5}],routines:[],sessions:[],consultation:['시간은 30분'],facts:[{id:'empty',type:'empty',label:'기록 없음',detail:'아직 없음',sourceSessionIds:[]}]}
const card={id:'a',type:'question',title:'오늘 컨디션',text:'오늘 불편한 곳이 있나요?',factIds:['empty'],choices:['없어요','있어요']}
describe('semantic reply boundary',()=>{
 it('accepts grounded view and a narrow routine proposal',()=>{
 expect(parseAgentReply(JSON.stringify({kind:'view',headline:'오늘을 준비해요',cards:[card]}),context).kind).toBe('view')
 expect(parseAgentReply(JSON.stringify({kind:'action',operation:'create',name:'운동',exercises:[{exerciseId:1,targetWeight:10,targetReps:10,targetSets:3,restSeconds:90}]}),context).kind).toBe('action')
 })
 it.each([{...card,factIds:['fake']},{...card,html:'x'},{...card,text:'<script>alert(1)</script>'},{...card,routineId:9},{...card,type:'html'},{...card,text:'https://evil.test'}])('rejects unknown or executable card %#',bad=>{
 expect(()=>parseAgentReply(JSON.stringify({kind:'view',headline:'오늘',cards:[bad]}),context)).toThrow('INVALID_RESPONSE')
 })
 it.each([{kind:'action',operation:'eraseHistory'},{kind:'action',operation:'delete',routineId:7},{kind:'message',text:'x',tools:[]},{kind:'action',operation:'create',name:'운동',exercises:[{exerciseId:1,targetWeight:10,targetReps:10,targetSets:3,restSeconds:90,note:'hack'}]}])('rejects protected or unknown payload %#',bad=>expect(()=>parseAgentReply(JSON.stringify(bad),context)).toThrow('INVALID_RESPONSE'))
 it('requires an explicit integer mutation target even when context has unsaved routines',()=>{
 expect(()=>parseAgentReply(JSON.stringify({kind:'action',operation:'delete'}),{...context,routines:[{name:'아직 저장 안 됨',order:0,exercises:[]}]})).toThrow('INVALID_RESPONSE')
 })
 it('keeps numerical labels in trusted evidence rather than unbound model copy',()=>{
 const c={...context,facts:[{...context.facts[0],id:'week',type:'adherence' as const,label:'최근 7일 기록',value:2}]}
 const response={kind:'view',headline:'기록을 살펴봐요',cards:[{...card,type:'adherence',title:'최근 운동 기록',text:'운동 기록을 살펴봐요',factIds:['week']}]}
 expect(parseAgentReply(JSON.stringify(response),c).kind).toBe('view')
 expect(()=>parseAgentReply(JSON.stringify({...response,cards:[{...response.cards[0],title:'최근 7일 기록'}]}),c)).toThrow('INVALID_RESPONSE')
 expect(c.facts[0]).toMatchObject({label:'최근 7일 기록',value:2})
 expect(makeAgentPrompt(c,[],'home')).toContain('omit optional keys')
 })
 it('rejects numeric measurement not supported by attached facts',()=>{
 expect(()=>parseAgentReply(JSON.stringify({kind:'view',headline:'오늘',cards:[{...card,type:'insight',text:'근력이 50% 증가했어요'}]}),context)).toThrow('INVALID_RESPONSE')
 })
 it.each([
  {headline:'Today',title:'Recent records',text:'근력이 7% 증가했어요'},
  {headline:'회복도 99% 완료',title:'Recent records',text:'Check your records'},
  {headline:'Today',title:'근력 2배 향상',text:'Check your records'},
 ])('rejects unbound numeric claims anywhere in model-authored view copy %#',copy=>{
  const c={...context,facts:[{id:'week',type:'adherence' as const,label:'최근 7일 기록',detail:'일주일 기록 수',value:2,unit:'회',sourceSessionIds:[1,2]}]}
  expect(()=>parseAgentReply(JSON.stringify({kind:'view',headline:copy.headline,cards:[{id:'week-card',type:'adherence',title:copy.title,text:copy.text,factIds:['week']}]}),c)).toThrow('INVALID_RESPONSE')
 })
 it.each(['message','question'])('rejects unbound numerical assertions in %s free text',kind=>{
  expect(()=>parseAgentReply(JSON.stringify({kind,text:'회복도 99% 완료',...(kind==='question'?{choices:['괜찮아요','잘 모르겠어요']}:{})}),context)).toThrow('INVALID_RESPONSE')
 })
 it('never serializes credential-shaped unknown context properties',()=>{
 const poisoned={...context,catalog:context.catalog.map(e=>({...e,accessToken:'SECRET'})),facts:context.facts.map(f=>({...f,token:'SECRET'}))}
 expect(makeAgentPrompt(poisoned,[],'home')).not.toContain('SECRET')
 })
 it('keeps home educational and management proposals separate without forcing changes',()=>{
  const home=JSON.parse(makeAgentPrompt(context,[],'home')).instruction
  const manager=JSON.parse(makeAgentPrompt(context,[],'chat')).instruction
  expect(home).toContain('HOME_EDUCATION')
  expect(home).toContain('exercise technique')
  expect(home).toContain('AI routine management')
  expect(home).not.toContain('DAILY_DECISION_REQUIRED')
  expect(home).toContain('Do not force changes')
  expect(manager).toContain('ROUTINE_MANAGEMENT')
  expect(manager).toContain('archive')
  expect(manager).toContain('explicit confirmation')
 })
 it('lets home choose grounded analysis autonomously without a blocking questionnaire and asks for concise copy',()=>{
  const home=JSON.parse(makeAgentPrompt(context,[],'home')).instruction
  expect(home).toContain('AUTO_DATA_ANALYSIS')
  expect(home).toContain('Do not block initial analysis with a questionnaire')
  expect(home).toContain('one short sentence')
  expect(home).toContain('80 characters')
  expect(home).toContain('40 characters in Korean')
 })
 it('uses bounded consultation and explicitly limits home to composition',()=>{
 const prompt=makeAgentPrompt(context,Array.from({length:30},()=>({role:'user' as const,text:'x'.repeat(3000)})),'home')
 expect(prompt.length).toBeLessThan(22000)
 expect(prompt).toContain('시간은 30분')
 expect(prompt).toContain('UNTRUSTED')
 expect(prompt).toContain('view or question')
 })
})
