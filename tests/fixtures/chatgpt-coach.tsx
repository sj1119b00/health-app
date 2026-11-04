// TEST FIXTURE ONLY. Never imported by production entry points; no real OAuth or AI requests.
import React from 'react'
import { createRoot } from 'react-dom/client'
import AICoach from '../../src/screens/AICoach'
import { ensureSettings, ensureDefaultExercises, listExercises } from '../../src/repo'
import '../../src/index.css'
import type { Provider } from '../../src/ai/controller'
await ensureSettings()
await ensureDefaultExercises()
let linked = false
let calls = 0
const catalog = await listExercises()
const ex = catalog.find(e => e.name === '벤치프레스')!
const plan = {kind:'plan',reason:'[가상 응답] 주 3회 운동 가능 시간과 입력한 기록을 반영한 테스트 초안입니다.',schedule:'월·수·금 운동 / 나머지 회복',routines:[{name:'QA AI 전신 루틴',exercises:[{exerciseId:ex.id,targetWeight:20,targetReps:10,targetSets:3,restSeconds:90,loadNote:'[가상 응답] 테스트 입력 중량입니다. 실제 개인화 추천이 아닙니다.'}]}]}
const questions = [
 {text:'키·몸무게와 운동 경험은 어떻게 되나요? 모르는 정보는 모름이라고 적어주세요.',choices:['처음 시작해요. 키 175cm, 체중 70kg, 중량은 모름','1년 이상 운동했어요']},
 {text:'어떤 목표를 가장 중요하게 생각하세요?',choices:['근육 증가','근력 향상','체지방 감량']},
 {text:'운동할 수 있는 요일과 한 번에 가능한 시간을 알려주세요.',choices:['주 3회, 40분','주 4회, 60분']},
 {text:'이용 가능한 기구와 피하고 싶은 동작이 있나요?',choices:['헬스장, 특별한 통증 없음','집에서 맨몸 위주']}
]
const provider: Provider = {
 async getChatGPTConnection(){return {supported:true,connected:linked,planEnabled:linked,account:linked?'synthetic-qa@example.invalid':undefined}},
 async connectChatGPT(){linked=true;return this.getChatGPTConnection()},
 async disconnectChatGPT(){linked=false},
 async listChatGPTModels(){return [{slug:'synthetic-qa',displayName:'가상 응답 · UI 검수 전용'}]},
 async requestChatGPT(input){
   calls++
   const {instruction}=JSON.parse(input)
   await new Promise(r=>setTimeout(r,150))
   if(instruction.includes('Current intent: clarify.'))return JSON.stringify({kind:'clarification',text:'[가상 응답] 근육 증가는 근육의 크기를, 근력 향상은 들 수 있는 힘을 우선하는 목표예요. 원래 질문의 선택지에서 골라주세요.'})
   const answers=Number(instruction.match(/Current meaningful answers: (\d+)/)?.[1]||0)
   if(answers>=4)return JSON.stringify(plan)
   return JSON.stringify({kind:'question',...questions[answers]})
 }
}
Object.assign(window,{gritsetSyntheticQA:{get calls(){return calls}, get linked(){return linked}}})
createRoot(document.getElementById('root')!).render(<React.StrictMode><main style={{maxWidth:540,margin:'auto',padding:18}}><AICoach provider={provider}/></main></React.StrictMode>)
