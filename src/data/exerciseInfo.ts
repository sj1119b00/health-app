import { getLang } from '../i18n'

// 운동별 한 줄 설명. 운동 고르기에서 비슷한 운동을 구분하도록 보여준다.
// 카탈로그의 정확한 이름을 키로 쓴다(없는 운동은 부위·장비만 표시). 확실한 것만 적었고 점차 보강 가능.
export const EXERCISE_INFO: Record<string, string> = {
  // 가슴
  '벤치프레스': '바벨로 가슴 전체를 미는 대표 가슴 운동',
  '인클라인 벤치프레스': '경사 벤치에서 윗가슴 위주로 미는 운동',
  '디클라인 벤치프레스': '하향 벤치에서 아랫가슴 위주로 미는 운동',
  '덤벨 벤치프레스': '덤벨로 가동범위 넓게 미는 가슴 운동',
  '인클라인 덤벨 프레스': '경사에서 덤벨로 윗가슴 자극',
  '체스트 프레스 머신': '머신에 앉아 미는 가슴 운동(초보 안정적)',
  '덤벨 플라이': '팔을 벌렸다 모으며 가슴 바깥쪽을 늘려 자극',
  '펙덱 플라이': '머신에서 팔을 모아 가슴 안쪽 자극(초보 쉬움)',
  '케이블 크로스오버': '케이블을 가운데로 모아 가슴 안쪽·아랫가슴 자극',
  '딥스': '몸을 내렸다 올려 아랫가슴·삼두 자극(맨몸)',
  '푸쉬업': '엎드려 미는 기본 맨몸 가슴 운동',
  // 등
  '데드리프트': '바닥의 바벨을 들어올리는 전신 후면 운동(등·하체)',
  '바벨 로우': '상체 숙여 바벨을 당겨 등 두께 키우기',
  '덤벨 로우': '한 팔씩 덤벨을 당겨 등을 자극',
  '랫풀다운': '바를 위에서 아래로 당겨 등 너비(광배) 자극',
  '와이드 그립 랫풀다운': '넓게 잡아 광배 바깥쪽을 더 자극',
  '시티드 케이블 로우': '앉아서 케이블을 당겨 등 중앙 자극',
  '풀업': '매달려 몸을 끌어올리는 맨몸 등 운동',
  '친업': '손바닥을 몸쪽으로 잡는 풀업(이두 개입 ↑)',
  '바벨 슈러그': '어깨를 으쓱 들어 승모근 자극',
  // 어깨
  '오버헤드 프레스(바벨)': '바벨을 머리 위로 미는 대표 어깨 운동',
  '덤벨 숄더 프레스': '덤벨을 머리 위로 미는 어깨 운동',
  '아놀드 프레스': '돌려 올리며 어깨 앞·옆을 두루 자극',
  '사이드 레터럴 레이즈': '팔을 옆으로 들어 어깨 측면(넓이) 자극',
  '프론트 레이즈': '팔을 앞으로 들어 어깨 전면 자극',
  '벤트오버 리어 델트 레이즈': '상체 숙여 팔을 벌려 어깨 후면 자극',
  '페이스풀': '얼굴 쪽으로 당겨 어깨 후면·자세 교정',
  // 이두
  '바벨 컬': '바벨을 들어올려 이두 전체 자극',
  '덤벨 컬': '덤벨을 들어올려 이두 자극',
  '해머 컬': '세로로 잡고 들어 이두·전완 자극',
  '프리처 컬': '팔을 고정해 이두 아래쪽을 집중 자극',
  '컨센트레이션 컬': '한 팔씩 집중해서 이두 봉우리 자극',
  // 삼두
  '클로즈그립 벤치프레스': '좁게 잡은 벤치프레스로 삼두 자극',
  '라잉 트라이셉스 익스텐션': '누워서 팔을 펴 삼두 자극(스컬크러셔)',
  '오버헤드 덤벨 익스텐션': '머리 뒤에서 팔을 펴 삼두 장두 자극',
  '케이블 푸쉬다운': '케이블을 아래로 눌러 삼두 자극',
  '로프 푸쉬다운': '로프를 벌리며 눌러 삼두 바깥쪽 자극',
  '벤치 딥스': '벤치를 잡고 몸을 내려 삼두 자극(맨몸)',
  // 하체
  '백스쿼트': '바벨을 메고 앉았다 일어서는 대표 하체 운동',
  '프론트 스쿼트': '바벨을 앞에 메 앞허벅지를 더 자극',
  '고블릿 스쿼트': '덤벨 하나로 하는 초보 친화 스쿼트',
  '루마니안 데드리프트': '무릎 살짝 굽힌 채 엉덩이를 빼 햄스트링·엉덩이 자극',
  '런지': '한 발 앞으로 내딛어 허벅지·엉덩이 자극',
  '불가리안 스플릿 스쿼트': '뒷발을 올려 한 다리에 집중하는 스쿼트',
  '힙 쓰러스트': '엉덩이를 들어올려 둔근을 집중 자극',
  '레그 프레스': '머신에 누워 다리로 미는 하체 운동(안정적)',
  '핵 스쿼트': '머신으로 안정적으로 앞허벅지 자극',
  '레그 익스텐션': '앉아서 무릎을 펴 앞허벅지(대퇴사두) 자극',
  '레그 컬': '무릎을 굽혀 뒤허벅지(햄스트링) 자극',
  '카프 레이즈': '발뒤꿈치를 들어 종아리 자극',
  '맨몸 스쿼트': '맨몸으로 하는 기본 하체 운동',
  // 복근
  '플랭크': '엎드려 버티며 코어 전체 자극(맨몸)',
  '크런치': '상체를 말아 윗배 자극',
  '레그 레이즈': '다리를 들어올려 아랫배 자극',
  '행잉 레그 레이즈': '매달려 다리를 올려 아랫배 강하게 자극',
  '러시안 트위스트': '좌우로 비틀어 옆구리(복사근) 자극',
  '케이블 크런치': '케이블 무게로 윗배를 강하게 자극',
}

// EXERCISE_INFO의 영어 번역. 키 집합은 EXERCISE_INFO와 동일해야 한다(completeness 테스트 참고).
export const EXERCISE_INFO_EN: Record<string, string> = {
  // 가슴
  '벤치프레스': 'The classic chest press — a barbell push that works the whole chest',
  '인클라인 벤치프레스': 'An incline press that emphasizes the upper chest',
  '디클라인 벤치프레스': 'A decline press that emphasizes the lower chest',
  '덤벨 벤치프레스': 'A dumbbell press with a deeper range of motion for the chest',
  '인클라인 덤벨 프레스': 'Dumbbell press on an incline to target the upper chest',
  '체스트 프레스 머신': 'A seated machine press for the chest (stable for beginners)',
  '덤벨 플라이': 'Open and close the arms to stretch and target the outer chest',
  '펙덱 플라이': 'Machine fly that brings the arms together for the inner chest (beginner-friendly)',
  '케이블 크로스오버': 'Cross cables toward the center to hit the inner and lower chest',
  '딥스': 'Lower and press back up to target the lower chest and triceps (bodyweight)',
  '푸쉬업': 'The classic bodyweight chest press from the floor',
  // 등
  '데드리프트': 'Lift a barbell from the floor — a full posterior-chain move for back and legs',
  '바벨 로우': 'Hinge forward and row a barbell to build back thickness',
  '덤벨 로우': 'Row a dumbbell one arm at a time to target the back',
  '랫풀다운': 'Pull a bar down from overhead to target back width (lats)',
  '와이드 그립 랫풀다운': 'A wide grip that emphasizes the outer lats',
  '시티드 케이블 로우': 'Seated cable row that targets the mid-back',
  '풀업': 'Hang and pull yourself up — a bodyweight back staple',
  '친업': 'A pull-up with palms facing you (more biceps involvement)',
  '바벨 슈러그': 'Shrug the shoulders up to target the traps',
  // 어깨
  '오버헤드 프레스(바벨)': 'The classic shoulder press — pressing a barbell overhead',
  '덤벨 숄더 프레스': 'Press dumbbells overhead for the shoulders',
  '아놀드 프레스': 'A rotating press that hits the front and side delts',
  '사이드 레터럴 레이즈': 'Raise the arms out to the side to target the side delts (width)',
  '프론트 레이즈': 'Raise the arms forward to target the front delts',
  '벤트오버 리어 델트 레이즈': 'Hinge forward and raise the arms out to target the rear delts',
  '페이스풀': 'Pull toward the face to hit the rear delts and improve posture',
  // 이두
  '바벨 컬': 'Curl a barbell to target the whole biceps',
  '덤벨 컬': 'Curl dumbbells to target the biceps',
  '해머 컬': 'A neutral-grip curl that targets the biceps and forearms',
  '프리처 컬': 'Arm braced on a pad to isolate the lower biceps',
  '컨센트레이션 컬': 'A focused one-arm curl for the biceps peak',
  // 삼두
  '클로즈그립 벤치프레스': 'A close-grip bench press that targets the triceps',
  '라잉 트라이셉스 익스텐션': 'Lying extension that targets the triceps (skull crusher)',
  '오버헤드 덤벨 익스텐션': 'Extend overhead to target the long head of the triceps',
  '케이블 푸쉬다운': 'Push a cable down to target the triceps',
  '로프 푸쉬다운': 'Spread the rope apart while pushing down to hit the outer triceps',
  '벤치 딥스': 'Lower yourself between benches to target the triceps (bodyweight)',
  // 하체
  '백스쿼트': 'The classic squat — bar on your back, sit down and stand up',
  '프론트 스쿼트': 'Bar racked in front to emphasize the quads',
  '고블릿 스쿼트': 'A beginner-friendly squat holding a single dumbbell',
  '루마니안 데드리프트': 'Hips back with a soft knee bend to target hamstrings and glutes',
  '런지': 'Step forward to target the thighs and glutes',
  '불가리안 스플릿 스쿼트': 'Rear foot elevated to focus the work on one leg',
  '힙 쓰러스트': 'Drive the hips up to isolate the glutes',
  '레그 프레스': 'A seated machine leg press (stable)',
  '핵 스쿼트': 'A stable machine squat that targets the quads',
  '레그 익스텐션': 'Seated knee extension that targets the quads',
  '레그 컬': 'Curl the knee to target the hamstrings',
  '카프 레이즈': 'Raise the heels to target the calves',
  '맨몸 스쿼트': 'The basic bodyweight squat',
  // 복근
  '플랭크': 'Hold a plank to brace the whole core (bodyweight)',
  '크런치': 'Curl the torso to target the upper abs',
  '레그 레이즈': 'Raise the legs to target the lower abs',
  '행잉 레그 레이즈': 'Hang and raise the legs for intense lower-ab work',
  '러시안 트위스트': 'Twist side to side to target the obliques',
  '케이블 크런치': 'Cable-loaded crunch for intense upper-ab work',
}

/** 픽커 보조설명. en 번역이 없으면 숨기는 대신 ko를 보여준다(정보 손실 방지). */
export function exInfo(name: string): string | undefined {
  if (getLang() === 'en') return EXERCISE_INFO_EN[name] ?? EXERCISE_INFO[name]
  return EXERCISE_INFO[name]
}
