# GritSet optional ChatGPT subscription routine coach

## Confirmed user request (Korean)
- ChatGPT 구독 연결 방식만 사용. 별도 API 결제/키 입력으로 대체하지 않는다.
- 미연동 사용자는 기존 루틴/기록 기능을 그대로 사용한다.
- 사용자가 '머메이드'라고 부른 것은 다이어그램이 아니라 AI가 앞 답변을 보고 후속 질문을 바꾸는 상담이다. 약 4~5개 질문, 선택지와 자유 입력, 질문에 대한 되묻기 지원. 설명 요청은 답변으로 세지 않는다.
- 기존 사용자는 운동/신체/루틴/세트 기록 전체를 추천에 활용. 개인정보/인증/백업데이터 무차별 전송 금지. 전송 동의 전에는 요청하지 않는다. 큰 기록을 조용히 잘라 보내지 않는다.
- 첫 사용자: 키/체중/경험/알고 있는 종목 중량과 횟수, 모름 지원. 체중만으로 중량 확정/1RM 시험 금지.
- 제안 루틴은 이유와 주간 일정, 종목/세트/횟수/중량/휴식 포함. 대화로 수정 후 명시적 적용만 저장. 기존 루틴 덮어쓰기 금지.
- 연결/상담/초안은 재실행에도 유지. 오늘 추천은 새 기록/날짜/컨디션에 맞춰 갱신, 매번 설문 다시 시작하지 않음. 자동 요청은 별도 opt-in. 실패/한도/해제시 기본 사용과 기존 기록 보존.

## Scope and release gate
Development in isolated worktree C:/bmai/gritset-chatgpt-subscription; do not edit C:/health-app. Do not deploy, push, purchase, use existing user OAuth credentials, or alter gateways/global agent configs. Existing tracked uncommitted changes copied into this worktree are baseline, preserve them. Web/PWA may show unsupported-native explanation but must not attempt server-stored subscription OAuth or a fake connected state. Current official OSS flow requires local HTTP 127.0.0.1 callback and local protected credentials. Commercial/hosted eligibility/approval is UNVERIFIED; no claiming store-ready support. Production subscription activation must remain gated pending confirmation, while local Android debug development may exercise official flow. iOS not claimed implemented.

## Shared TypeScript bridge contract (native worker owns src/lib/chatgptNative.ts)
```ts
export interface ChatGPTConnection {
  supported: boolean;
  connected: boolean;
  planEnabled: boolean;
  account?: string;
  reason?: string;
}
export interface ChatGPTModel { slug: string; displayName: string }
export async function getChatGPTConnection(): Promise<ChatGPTConnection>;
export async function connectChatGPT(): Promise<ChatGPTConnection>;
export async function disconnectChatGPT(): Promise<void>;
export async function listChatGPTModels(): Promise<ChatGPTModel[]>;
export async function requestChatGPT(input: string, model: string): Promise<string>;
```
The native implementation keeps credentials outside JS. requestChatGPT returns text ONLY after response.completed; all error/incomplete/interrupted streams fail. Only official auth.openai.com and api.openai.com endpoints. Responses store=false stream=true. No fake production/demo provider. UI tests may inject/mock this contract and must label evidence as mocked.

## Ownership
Native implementer: src/lib/chatgptNative.ts and its test; android/** ONLY, plus docs/native-chatgpt.md; do not edit package.json or UI/domain files. Register plugin in MainActivity. Own native secure storage, OAuth/refresh, JWKS validation, model list and streaming requests. Add focused native tests where possible. No secrets in logs.
App implementer: src/ai/**, src/screens/AICoach*, src/components/AI*, App.tsx, Home.tsx, Settings.tsx, Routines.tsx and scoped i18n additions if needed. Do not edit native worker files, android/**, package*.json. Add scoped CSS file instead of changing existing index.css. Existing repo.ts/db/types are readable; if new integration needed prefer src/ai/storage.ts. Use Dexie transactions for applying new routines. UI bilingual KO/EN using own localized AI copy module is acceptable without touching global i18n. Build bridge import against above interface without creating its file.

## Development/verification
Strict TDD vertical slices: first add focused test, run to confirm expected missing behavior, implement minimal change, rerun. Save RED/GREEN commands/results in own docs evidence. Test unlinked no network, consent, branching follow-up, clarification not consuming an answer, draft revise/apply preserving existing routines, resume, invalid AI output not saved, limits/errors, auto opt-in dedupe and disconnect no data loss. Validate AI JSON schema including catalog exercise IDs, finite positive rep/set/rest ranges and conservative no unsupported load claims. Cancellation/unmount/account changes must not let old requests overwrite new state. No fabricated external success.

Official references verified in parent session:
https://developers.openai.com/siwc/token-sharing-open-source
https://developers.openai.com/siwc/token-sharing-open-source/sign-in
https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference
https://openai.com/policies/sign-in-with-chatgpt-terms/
