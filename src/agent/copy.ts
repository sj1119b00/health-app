import { getLang } from '../i18n'
const copy = {
 refresh: ['분석 새로고침', 'Refresh analysis'], basic: ['기본 홈', 'Basic home'], connection: ['연결 · AI 설정', 'Connection · AI settings'], // i18n-ok: bilingual dictionary
 local: ['내 기록 요약 · AI 분석 전', 'Your records · not AI analysis'], ai: ['ChatGPT가 구성한 홈', 'Home composed by ChatGPT'], thinking: ['기록을 살펴보고 있어요', 'Reviewing your records'], // i18n-ok: bilingual dictionary
 ask: ['운동에 대해 물어보세요', 'Ask about your training'], send: ['보내기', 'Send'], evidence: ['근거 보기', 'View evidence'], start: ['운동 시작', 'Start workout'], resume: ['진행 중인 운동 이어하기', 'Resume active workout'], // i18n-ok: bilingual dictionary
 confirm: ['변경 확인 · 적용', 'Confirm and apply'], cancel: ['취소', 'Cancel'], before: ['변경 전', 'Before'], after: ['변경 후', 'After'], retained: ['루틴만 보관 처리해요. 운동 기록은 그대로 남아요.', 'Only the routine is archived. Workout records are retained.'], // i18n-ok: bilingual dictionary
 error: ['요청을 완료하지 못했어요. 다시 시도하거나 기본 홈을 이용하세요.', 'Request failed. Retry or use basic home.'], blocked: ['허용되지 않거나 오래된 요청이에요. 기록은 변경하지 않았어요.', 'Request is blocked or expired. Records were not changed.'], done: ['변경했어요. 새 기록으로 다시 분석할 수 있어요.', 'Updated. Refresh analysis using the new records.'], // i18n-ok: bilingual dictionary
 auto: ['자동 분석 켜짐', 'Automatic analysis on'], manual: ['자동 전송 꺼짐 · 새로고침으로 분석', 'Automatic transfer off · refresh to analyze'], focus: ['자세히 보기', 'Expand analysis'], hide: ['접기', 'Collapse'], routines: ['루틴', 'Routines'], history: ['기록', 'History'], settings: ['설정', 'Settings'], // i18n-ok: bilingual dictionary
 invalid: ['AI 응답을 사용할 수 없어요. 기록은 그대로예요. 다시 시도하거나 기본 홈을 이용하세요.', 'The AI response could not be used. Records are unchanged. Retry or use basic home.'], // i18n-ok: bilingual dictionary
 homeIntro: ['기록 추이와 운동 지식을 보여줘요. 루틴 변경은 AI 루틴 관리에서 해요.', 'Record trends and training knowledge. Change routines in AI routine management.'], managerIntro: ['원하는 변경을 말하면 적용 전에 변경 전후를 보여드려요.', 'Describe a change; you review before and after before it applies.'], // i18n-ok: bilingual dictionary
 myRoutines: ['내 루틴', 'My routines'], manualEdit: ['직접 편집', 'Edit manually'], rest: ['휴식', 'Rest'], seconds: ['초', 's'], // i18n-ok: bilingual dictionary
 set: ['세트', 'Set'], drop: ['드롭', 'Drop'], cleared: ['세트별·드롭 목표가 제거됩니다. 위 변경 후 목표가 적용됩니다.', 'Granular set/drop targets are cleared. The after targets above will apply.'], // i18n-ok: bilingual dictionary
 today: ['오늘', 'Today'], trend: ['추세', 'Trend'], recovery: ['회복', 'Recovery'], adherence: ['운동 기록', 'Training records'], insight: ['인사이트', 'Insight'], question: ['질문', 'Question'], // i18n-ok: bilingual dictionary
 create: ['루틴 만들기', 'Create routine'], update: ['루틴 수정', 'Update routine'], delete: ['루틴 삭제', 'Delete routine'], // i18n-ok: bilingual dictionary
 factSummary: ['기록된 운동', 'Recorded workouts'], factSummaryDetail: ['현재 제공된 기록 범위의 운동 횟수입니다.', 'Workout count within the supplied records.'], // i18n-ok: bilingual dictionary
 factEmpty: ['아직 운동 기록이 없어요', 'No workout records yet'], factEmptyDetail: ['현재 컨디션과 가능한 운동 시간을 알려주세요. 기록 없이 성과나 회복 상태를 추정하지 않습니다.', 'Tell us how you feel and how much time you have. Performance and recovery are not inferred without records.'], // i18n-ok: bilingual dictionary
 factRoutineDetail: ['등록된 운동 {n}개', '{n} registered exercises'], factCount: ['개', 'exercises'], factSessions: ['회', 'workouts'], // i18n-ok: bilingual dictionary
 factElapsed: ['마지막 기록 이후', 'Since the last record'], factElapsedDetail: ['경과 시간만 표시합니다. 회복 완료나 통증 여부는 알 수 없습니다.', 'Elapsed time only; this does not establish recovery or whether you have pain.'], factHours: ['시간', 'hours'], // i18n-ok: bilingual dictionary
 factWeek: ['최근 7일 기록', 'Records in the last 7 days'], factWeekDetail: ['실제 기록 횟수이며 계획 이행률은 아닙니다.', 'Actual record count, not a plan adherence rate.'], // i18n-ok: bilingual dictionary
 factVolume: ['기록 볼륨', 'recorded volume'], factVolumeDetail: ['완료·수정 세트의 무게 × 횟수 합계입니다. 건너뛴 세트는 제외합니다. 세트 수가 다르면 직접적인 근력 비교가 아닙니다.', 'Sum of weight × reps for completed or modified sets, excluding skipped sets. Different set counts do not directly compare strength.'], factVolumeUnit: ['kg·회', 'kg·reps'], // i18n-ok: bilingual dictionary
} as const // i18n-ok: scoped bilingual dictionary; all UI uses getLang.
export function L(key: keyof typeof copy): string { return copy[key][getLang() === 'ko' ? 0 : 1] }
