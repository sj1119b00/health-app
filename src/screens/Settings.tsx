import { useEffect, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, TrainingGoal } from '../types'
import { DEFAULT_SETTINGS, TRAINING_GOAL_LABELS } from '../types'
import { getSettings, saveSettings, exportAllJson, mergeBackupSafely, undoLastImport, exportAll, listAllSessions } from '../repo'
import { parseBackup, summarizeBackup } from '../logic/backup'
import { hasPreImportSnapshot } from '../lib/importSnapshot'
import { Capacitor } from '@capacitor/core'
import { hardRefresh, reloadApp } from '../lib/refresh'
import { downloadBackupFile } from '../lib/exportFile'
import Stepper from '../components/Stepper'
import RecommendBodyLogToggles from '../components/RecommendBodyLogToggles'
import { TargetIcon, StopwatchIcon, PersonIcon, ExportIcon, ImportIcon, RefreshIcon, ShieldIcon, CloudIcon, GlobeIcon, WeightUnitIcon } from '../components/icons'
import { getLang, chooseLang, t } from '../i18n'
import { getUnit, saveUnit } from '../lib/weight'
import { endDemo } from '../lib/demo'
import { markBackedUp, getLastBackupAt, backupAgeLabel, getSnapshotAt, getDriveBackupAt, getDriveIssue } from '../lib/backupStatus'
import { isLocalSnapshotSupported } from '../lib/localSnapshot'
import { isDriveAvailable, getDriveAccount, connectDrive, disconnectDrive, preloadGis } from '../lib/googleAuth'
import { appConfirm, appAlert } from '../lib/dialog'
import { uploadDriveBackup, listDriveBackups, downloadDriveBackup, getLastDriveErrorDetail } from '../lib/driveBackup'
import type { DriveFile } from '../lib/driveApi'

// 목표별 보조 라벨(예: "72% · 10회") — 세그먼트 컨트롤의 작은 설명줄.
const GOAL_DETAIL: Record<TrainingGoal, string> = {
  hypertrophy: '72% · 10회',
  strength: '85% · 5회',
  endurance: '60% · 15회',
}

// 펼쳐지는 데이터 패널의 공통 박스
const panelBox: CSSProperties = {
  background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)',
  borderRadius: 14, padding: 14,
}

// 드라이브 백업 실패 사유를 사용자 문구로. issue가 null이면(성공/미시도) 호출부에서 부르지 않는다.
function driveIssueMessage(issue: ReturnType<typeof getDriveIssue>): string {
  if (issue === 'quota') return '드라이브 용량이 부족해요. 드라이브 공간을 비우고 다시 시도해 주세요.'
  if (issue === 'reauth') return '드라이브 연결이 풀렸어요. 다시 연결해 주세요.'
  return '백업하지 못했어요. 잠시 후 다시 시도해 주세요.'
}

// 설정 = 진짜 환경설정만. 기능 진입점은 각 소속 화면(루틴 탭·기록 신체 탭)으로 옮겼다.
// 단일 페이지를 .section-title 소제목으로만 구분한다(허브·하위 화면 없음).
export default function Settings() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })
  const [lastBackup, setLastBackup] = useState<string | null>(getLastBackupAt())
  const [backupJson, setBackupJson] = useState('')
  const [goalOpen, setGoalOpen] = useState(false)
  const [dataPanel, setDataPanel] = useState<'export' | 'import' | 'snapshot' | 'drive' | null>(null)
  const [canUndo, setCanUndo] = useState(hasPreImportSnapshot)
  const [driveAccount, setDriveAccountState] = useState<string | null>(getDriveAccount())
  const [driveBackups, setDriveBackups] = useState<DriveFile[] | null>(null) // null = 목록 안 불러옴
  const [driveBusy, setDriveBusy] = useState(false)

  useEffect(() => { void getSettings().then(setS) }, [])

  // 드라이브 패널을 열면 GIS를 미리 불러둔다 — 연결 팝업이 탭 제스처 안에서 열려 차단을 피한다.
  useEffect(() => { if (dataPanel === 'drive') preloadGis() }, [dataPanel])

  // 목표 세그먼트는 누르면 바로 저장한다.
  async function selectGoal(g: TrainingGoal) {
    const next = { ...s, goal: g }
    setS(next)
    await saveSettings(next)
  }

  // 토글류는 바뀐 필드만 받아 s에 병합·저장한다(다른 설정 덮어쓰기 방지).
  function patchSettings(patch: Partial<SettingsT>) {
    const next = { ...s, ...patch }
    setS(next)
    void saveSettings(next)
  }

  async function doExport() {
    const outcome = await downloadBackupFile()
    setLastBackup(getLastBackupAt())
    // 취소는 사용자가 알고 한 일이라 조용히. 오류는 알려야 백업했다고 오해하지 않는다.
    if (outcome === 'failed') await appAlert('내보내기를 못 했어요', { message: '"복사하기"로 옮겨 주세요.' })
  }

  async function doCopyExport() {
    const json = await exportAllJson()
    try {
      await navigator.clipboard.writeText(json)
      markBackedUp()
      setLastBackup(getLastBackupAt())
      await appAlert('기록을 복사했어요', { message: '새 폰 앱의 "붙여넣기"에 넣으면 그대로 옮겨져요.' })
    } catch {
      await appAlert('복사를 못 했어요', { message: '아래 "파일로 내보내기"를 써 주세요.' })
    }
  }

  // 모든 복원(드라이브·붙여넣기·파일)은 교체가 아니라 합치기 — 폰 기록은 그대로 두고
  // 백업에만 있는 기록만 가져온다. 옛 백업을 불러와도 그 사이에 쌓은 기록이 사라지지 않는다.
  async function runMerge(json: string, onDone?: () => void) {
    let data
    try {
      data = parseBackup(json)
    } catch (err) {
      await appAlert('불러올 수 없어요', { message: (err as Error).message })
      return
    }
    const sum = summarizeBackup(data)
    const last = sum.lastSessionDate ? new Date(sum.lastSessionDate).toLocaleDateString() : '없음'
    if (!(await appConfirm('이 백업을 기록에 합칠까요?', { message: [`· 백업: 기록 ${sum.sessions}개 · 루틴 ${sum.routines}개`, `· 마지막 기록: ${last}`, '', '폰에 있는 기록은 그대로 두고,', '백업에만 있는 기록을 가져와요.'].join('\n'), confirmText: '합치기' }))) return
    try {
      await endDemo()
      const r = await mergeBackupSafely(data)
      setCanUndo(true)
      onDone?.()
      if (r.sessions > 0) await appAlert(`기록 ${r.sessions}개를 가져왔어요`, { message: '폰에 있던 기록은 그대로예요.' })
      else await appAlert('가져올 새 기록이 없어요', { message: '폰 기록이 이미 백업을 다 담고 있어요.' })
    } catch (err) {
      await appAlert('불러오기 실패', { message: (err as Error).message })
    }
  }

  async function undoImport() {
    if (!(await appConfirm('불러오기 직전 상태로 되돌릴까요?', { message: '방금 불러온 내용은 사라져요.', confirmText: '되돌리기', danger: true }))) return
    try {
      if (await undoLastImport()) {
        setCanUndo(false)
        await appAlert('직전 상태로 되돌렸어요.')
      } else {
        await appAlert('되돌릴 직전 상태가 없어요.')
      }
    } catch (err) {
      await appAlert('되돌리기 실패', { message: (err as Error).message })
    }
  }

  // 연결: 성공 시 새 폰 복원 제안 (기록이 비어 있고 백업이 있으면 — 자동 노출 철학)
  async function doConnectDrive() {
    setDriveBusy(true)
    try {
      const acct = await connectDrive()
      if (!acct) { await appAlert('연결에 실패했어요', { message: '팝업이 차단됐는지 확인해 주세요.' }); return }
      setDriveAccountState(acct.email)
      const sessions = await listAllSessions()
      if (sessions.length === 0) {
        const backups = await listDriveBackups().catch(() => [])
        if (backups.length > 0) {
          const when = backups[0].createdTime ? new Date(backups[0].createdTime).toLocaleDateString() : backups[0].name
          if (await appConfirm(`이 계정에 ${when} 백업이 있어요`, { message: '복원할까요?', confirmText: '복원' })) {
            const json = await downloadDriveBackup(backups[0].id)
            await runMerge(json)
          }
        }
      }
    } finally { setDriveBusy(false) }
  }

  async function doDriveBackupNow() {
    setDriveBusy(true)
    try {
      const json = JSON.stringify(await exportAll())
      if (await uploadDriveBackup(json, new Date(), true)) await appAlert('드라이브에 백업했어요.')
      else await appAlert(driveIssueMessage(getDriveIssue()), { message: '[진단] ' + getLastDriveErrorDetail() })
    } finally { setDriveBusy(false) }
  }

  async function doLoadDriveBackups() {
    setDriveBusy(true)
    // 목록은 최신 1개만 노출 (드라이브 보관은 3개 유지 — 표시만 단순화)
    try { setDriveBackups((await listDriveBackups()).slice(0, 1)) }
    catch (e) { await appAlert((e as Error).message) }
    finally { setDriveBusy(false) }
  }

  async function doRestoreDrive(f: DriveFile) {
    setDriveBusy(true)
    try { await runMerge(await downloadDriveBackup(f.id)) }
    catch (e) { await appAlert('불러올 수 없어요', { message: (e as Error).message }) }
    finally { setDriveBusy(false) }
  }

  async function doDisconnectDrive() {
    // 스펙: 숨김 데이터 소실 경로(드라이브 설정에서 직접 삭제)를 여기서 한 줄 안내
    if (!(await appConfirm('드라이브 연결을 해제할까요?', { message: '드라이브에 있는 기존 백업은 지워지지 않아요.\n(백업 삭제는 구글 드라이브 설정 › 앱 관리에서만 할 수 있어요)', confirmText: '해제' }))) return
    await disconnectDrive()
    setDriveAccountState(null)
    setDriveBackups(null)
  }

  async function changeLang() {
    const target = getLang() === 'ko' ? 'en' : 'ko'
    if (!(await appConfirm(t('settings.language.confirm'), { message: t('settings.language.confirmMsg'), confirmText: t('settings.change') }))) return
    chooseLang(target)
    reloadApp()
  }
  async function changeUnit() {
    const target = getUnit() === 'kg' ? 'lb' : 'kg'
    if (!(await appConfirm(t('settings.unit.confirm', { unit: target }), { message: t('settings.unit.confirmMsg'), confirmText: t('settings.change') }))) return
    saveUnit(target)
    reloadApp()
  }

  return (
    <div>
      <h1>설정</h1>

      {/* ── 운동 ─────────────────────────────────────────── */}
      <div className="section-title">운동</div>
      <div className="menu-group">
        {/* 훈련 목표 (펼침) */}
        <button className="menurow" onClick={() => setGoalOpen((o) => !o)} aria-expanded={goalOpen}>
          <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><TargetIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>훈련 목표</span>
          <span className="mr-val">{TRAINING_GOAL_LABELS[s.goal].label} {goalOpen ? '▴' : '▾'}</span>
        </button>
        {goalOpen && (
          <div>
            <div className="seg">
              {(Object.keys(TRAINING_GOAL_LABELS) as TrainingGoal[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`seg-item${s.goal === g ? ' on' : ''}`}
                  aria-pressed={s.goal === g}
                  onClick={() => void selectGoal(g)}
                  style={{ boxShadow: 'none' }}
                >
                  <span className="t">{TRAINING_GOAL_LABELS[g].label}</span>
                  <span className="s">{GOAL_DETAIL[g]}</span>
                </button>
              ))}
            </div>
            <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', margin: '8px 2px 0' }}>
              무게 제안을 이 목표에 맞춰 계산해요.
            </div>
          </div>
        )}

        <div className="menurow">
          <span className="mr-icon" style={{ background: 'var(--warn-bg)', color: 'var(--amber)' }}><StopwatchIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>기본 휴식 시간</span>
          <Stepper
            value={s.defaultRestSeconds}
            onChange={(n) => { const next = { ...s, defaultRestSeconds: n }; setS(next); void saveSettings(next) }}
            step={5}
            unit="초"
            ariaLabel="기본 휴식 시간"
          />
        </div>

        <RecommendBodyLogToggles settings={s} onPatch={patchSettings} />
      </div>

      {/* ── 프로필 ───────────────────────────────────────── */}
      <div className="section-title">프로필</div>
      <div className="menu-group">
        <button className="menurow" onClick={() => navigate('/body')}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><PersonIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">신체정보</span>
            <span className="mr-sub" style={{ display: 'block' }}>선택 · 시작 무게 추정용</span>
          </span>
          <span className="mr-chev">›</span>
        </button>
      </div>

      {/* ── 데이터 ───────────────────────────────────────── */}
      <div className="section-title">데이터</div>
      <p className="small-muted" style={{ margin: '0 2px 10px', lineHeight: 1.6 }}>
        기록은 이 폰에 저장돼요. 폰을 바꿀 땐 내보내서 새 폰에서 불러오면 그대로 옮겨져요.
      </p>
      <div className="menu-group">
        {/* 구글 드라이브 백업 (웹 전용 v1) */}
        {isDriveAvailable() && (
          <>
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'drive' ? null : 'drive'))} aria-expanded={dataPanel === 'drive'}>
              <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><CloudIcon /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="mr-label">구글 드라이브 백업</span>
                <span className="mr-sub" style={{ display: 'block' }}>
                  {driveAccount ? `마지막 백업: ${backupAgeLabel(getDriveBackupAt())}` : '폰을 잃어버려도 기록 지키기'}
                </span>
              </span>
              <span className="mr-chev">{dataPanel === 'drive' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'drive' && (
              <div style={panelBox}>
                {!driveAccount ? (
                  <>
                    <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
                      운동을 끝낼 때마다 기록을 암호화해 내 구글 드라이브에 자동 백업해요.
                      이 앱이 만든 백업만 접근하는 권한이라 드라이브의 다른 파일은 볼 수 없어요.
                    </p>
                    <button className="primary block" disabled={driveBusy} onClick={() => void doConnectDrive()}>구글 계정 연결</button>
                  </>
                ) : (
                  <>
                    <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 11px' }}>
                      연결됨 · {driveAccount}
                      {getDriveIssue() && <><br />⚠ {driveIssueMessage(getDriveIssue())}</>}
                    </p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button disabled={driveBusy} onClick={() => void doDriveBackupNow()}
                        style={{ flex: 1, textAlign: 'center', background: 'var(--ink)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--ink)', minHeight: 0 }}>지금 백업</button>
                      <button disabled={driveBusy} onClick={() => void doLoadDriveBackups()}
                        style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}>백업에서 복원</button>
                    </div>
                    {driveBackups != null && (
                      <div style={{ marginTop: 10 }}>
                        {driveBackups.length === 0 && <p className="small-muted" style={{ margin: 0 }}>아직 백업이 없어요.</p>}
                        {driveBackups.map((f) => (
                          <button key={f.id} className="block" disabled={driveBusy} onClick={() => void doRestoreDrive(f)}
                            style={{ marginTop: 6, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)', textAlign: 'left' }}>
                            {f.createdTime ? new Date(f.createdTime).toLocaleString() : f.name} · {Math.max(1, Math.round(f.size / 1024))}KB
                          </button>
                        ))}
                      </div>
                    )}
                    <button className="block" disabled={driveBusy} onClick={() => void doDisconnectDrive()}
                      style={{ marginTop: 10, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-500)' }}>
                      연결 해제
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* 자동 저장 상태 (안드로이드 앱 전용) */}
        {isLocalSnapshotSupported() && (
          <>
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'snapshot' ? null : 'snapshot'))} aria-expanded={dataPanel === 'snapshot'}>
              <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><ShieldIcon /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="mr-label">자동 저장</span>
                <span className="mr-sub" style={{ display: 'block' }}>마지막 자동 저장: {backupAgeLabel(getSnapshotAt())}</span>
              </span>
              <span className="mr-chev">{dataPanel === 'snapshot' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'snapshot' && (
              <div style={panelBox}>
                <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: 0 }}>
                  운동을 끝낼 때마다 기록 전체가 폰의 Documents/FitMate 폴더에 자동 저장돼요.
                  최근 5개를 보관해요. 복원은 "데이터 불러오기 → 파일로 불러오기"에서 하면 돼요.
                </p>
              </div>
            )}
          </>
        )}

        {/* 데이터 내보내기 (펼침) */}
        <button className="menurow" onClick={() => setDataPanel((p) => (p === 'export' ? null : 'export'))} aria-expanded={dataPanel === 'export'}>
          <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><ExportIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">데이터 내보내기</span>
            <span className="mr-sub" style={{ display: 'block' }}>마지막 백업: {backupAgeLabel(lastBackup)}</span>
          </span>
          <span className="mr-chev">{dataPanel === 'export' ? '▴' : '▾'}</span>
        </button>
        {dataPanel === 'export' && (
          <div style={panelBox}>
            <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
              내 정보·기록·루틴, 진행 중인 운동까지 통째로 내보내요.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => void doCopyExport()}
                style={{ flex: 1, textAlign: 'center', background: 'var(--ink)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--ink)', minHeight: 0 }}
              >복사하기</button>
              <button
                onClick={() => void doExport()}
                style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}
              >파일 내보내기</button>
            </div>
          </div>
        )}

        {/* 데이터 불러오기 (펼침) */}
        <button className="menurow" onClick={() => setDataPanel((p) => (p === 'import' ? null : 'import'))} aria-expanded={dataPanel === 'import'}>
          <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><ImportIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">데이터 불러오기</span>
            <span className="mr-sub" style={{ display: 'block' }}>백업 합치기 · 되돌리기 가능</span>
          </span>
          <span className="mr-chev">{dataPanel === 'import' ? '▴' : '▾'}</span>
        </button>
        {dataPanel === 'import' && (
          <div style={panelBox}>
            <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 11px' }}>
              폰에 있는 기록은 그대로 두고, 백업에만 있는 기록을 가져와요. 옛 백업을 불러와도 그 사이에 한 운동은 사라지지 않아요. 잘못됐으면 "되돌리기"로 복구할 수 있어요.
            </p>
            <textarea placeholder="백업 JSON 붙여넣기" value={backupJson}
              onChange={(e) => setBackupJson(e.target.value)}
              style={{ width: '100%', minHeight: 90, marginBottom: 8, fontSize: 14, padding: 10, borderRadius: 12, border: '1px solid var(--accent-tint-border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }} />
            <button className="block" onClick={() => { const j = backupJson.trim(); if (!j) { void appAlert('백업 JSON을 붙여넣으세요'); return } void runMerge(j, () => setBackupJson('')) }} style={{ background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)' }}>붙여넣기로 가져오기</button>
            <div className="spacer" />
            <label className="block" style={{ display: 'block' }}>
              <span className="small-muted">또는 파일로 불러오기</span>
              <input type="file" accept="application/json" style={{ marginTop: 6 }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => runMerge(t)) }} />
            </label>
            {canUndo && (
              <button className="block" onClick={() => void undoImport()}
                style={{ marginTop: 10, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}>
                ↩ 직전 상태로 되돌리기
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── 앱 ───────────────────────────────────────────── */}
      <div className="section-title">앱</div>
      <div className="menu-group">
        <button className="menurow" onClick={() => void changeLang()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><GlobeIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.language')}</span>
          <span className="mr-val">{getLang() === 'ko' ? '한국어' : 'English'}</span>
        </button>
        <button className="menurow" onClick={() => void changeUnit()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><WeightUnitIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.unit')}</span>
          <span className="mr-val">{getUnit()}</span>
        </button>
        <button className="menurow" onClick={() => void hardRefresh()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><RefreshIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">완전 새로고침</span>
            {/* 네이티브는 자산이 앱에 박혀 있어 "최신 버전 받아오기"를 할 수 없다(업데이트는 스토어로). */}
            <span className="mr-sub" style={{ display: 'block' }}>
              {Capacitor.isNativePlatform()
                ? '화면이 이상할 때 다시 불러와요 · 운동 기록은 유지돼요'
                : '업데이트가 바로 안 보일 때 · 운동 기록은 유지돼요'}
            </span>
          </span>
        </button>
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', marginTop: 18 }}>버전 {__BUILD__}</div>
    </div>
  )
}
