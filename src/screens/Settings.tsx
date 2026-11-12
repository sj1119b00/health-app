import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, TrainingGoal } from '../types'
import { DEFAULT_SETTINGS, TRAINING_GOAL_LABELS } from '../types'
import { getSettings, updateSettings, exportAllJson, mergeBackupSafely, undoLastImport, exportAll, listAllSessions } from '../repo'
import { parseBackup, summarizeBackup } from '../logic/backup'
import { hasPreImportSnapshot } from '../lib/importSnapshot'
import { Capacitor } from '@capacitor/core'
import { hardRefresh, reloadApp } from '../lib/refresh'
import { downloadBackupFile } from '../lib/exportFile'
import Stepper from '../components/Stepper'
import { ALL_FIELDS, fieldLabels, toggledBodyFields } from '../lib/bodyFields'
import { MeGroup, MeRow, MePanel } from '../components/MeRows'
import { TRIAL_PATH } from '../lib/demo'
import { SegTabs, Switch } from '../components/rd/ui'
import { getLangPref, chooseLang, t, tn, type LangPref } from '../i18n'
import { localeTag } from '../lib/dateFmt'
import { goalLabel } from '../i18n/labels'
import { getUnit, saveUnit, kgToDisplay, unitLabel } from '../lib/weight'
import { endDemo } from '../lib/demo'
import { markBackedUp, getLastBackupAt, backupAgeLabel, getSnapshotAt, getDriveBackupAt, getDriveIssue } from '../lib/backupStatus'
import { isLocalSnapshotSupported } from '../lib/localSnapshot'
import { isDriveAvailable, getDriveAccount, connectDrive, disconnectDrive, preloadGis } from '../lib/googleAuth'
import { appConfirm, appAlert } from '../lib/dialog'
import { uploadDriveBackup, listDriveBackups, downloadDriveBackup, getLastDriveErrorDetail } from '../lib/driveBackup'
import type { DriveFile } from '../lib/driveApi'
import AISettingsGroup from '../ai/AISettingsGroup'
import PrivacySupport from './PrivacySupport'
import '../styles/rd-me.css'

const LANG_PREFS: LangPref[] = ['system', 'ko', 'en']

// 언어 선호값 표시 라벨. 언어명(한국어/English)은 자기 언어로 표기(기존 결정), '시스템 기본값'만 t()로 번역.
function langPrefLabel(pref: LangPref): string {
  if (pref === 'ko') return '한국어' // i18n-ok: 언어명은 자기 언어로 표기
  if (pref === 'en') return 'English' // i18n-ok: 언어명은 자기 언어로 표기
  return t('settings.language.system')
}

// 목표별 보조 라벨(예: "72% · 10회") — 목표 선택지의 작은 설명줄.
function goalDetailText(g: TrainingGoal): string {
  if (g === 'strength') return t('settings.goalDetail.strength')
  if (g === 'endurance') return t('settings.goalDetail.endurance')
  return t('settings.goalDetail.hypertrophy')
}

// 기본 휴식 값 칸: 90 → "1분 30초"
function restLabel(sec: number): string {
  const m = Math.floor(sec / 60), s = sec % 60
  if (m && s) return t('rdm.rest.ms', { m, s })
  return m ? t('rdm.rest.m', { m }) : t('rdm.rest.s', { s })
}

// 드라이브 백업 실패 사유를 사용자 문구로. issue가 null이면(성공/미시도) 호출부에서 부르지 않는다.
function driveIssueMessage(issue: ReturnType<typeof getDriveIssue>): string {
  if (issue === 'quota') return t('drive.issue.quota')
  if (issue === 'reauth') return t('drive.issue.reauth')
  return t('drive.issue.default')
}

// 나 탭(옛 설정, 경로는 /settings 그대로) = 진짜 환경설정만. 캔버스 App.dc.html 나 섹션처럼
// 제목 + ChatGPT 연결 카드 + 묶음(운동·데이터·앱·AI) 한 페이지. 행은 이름 왼쪽, 값 오른쪽, 누르면 아래로 펼친다.
export default function Settings() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })
  const [lastBackup, setLastBackup] = useState<string | null>(getLastBackupAt())
  const [backupJson, setBackupJson] = useState('')
  const [goalOpen, setGoalOpen] = useState(false)
  const [restOpen, setRestOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)
  const [dataPanel, setDataPanel] = useState<'export' | 'import' | 'snapshot' | 'drive' | null>(null)
  const [canUndo, setCanUndo] = useState(hasPreImportSnapshot)
  const [driveAccount, setDriveAccountState] = useState<string | null>(getDriveAccount())
  const [driveBackups, setDriveBackups] = useState<DriveFile[] | null>(null) // null = 목록 안 불러옴
  const [driveBusy, setDriveBusy] = useState(false)

  // 불러오기 전에 바꾼 값은 불러온 값 위에 얹는다(늦게 온 저장값이 방금 누른 값을 되돌리지 않게)
  const edited = useRef<Partial<SettingsT>>({})
  useEffect(() => { void getSettings().then((v) => setS({ ...v, ...edited.current })) }, [])

  // 드라이브 패널을 열면 GIS를 미리 불러둔다 — 연결 팝업이 탭 제스처 안에서 열려 차단을 피한다.
  useEffect(() => { if (dataPanel === 'drive') preloadGis() }, [dataPanel])

  // 목표는 누르면 바로 저장한다.
  async function selectGoal(g: TrainingGoal) {
    await patchSettings({ goal: g })
  }

  // 설정 변경은 모두 바뀐 필드만 화면·DB에 병합한다(다른 설정 덮어쓰기 방지).
  function patchSettings(patch: Partial<SettingsT>) {
    edited.current = { ...edited.current, ...patch }
    setS((cur) => ({ ...cur, ...patch }))
    return updateSettings(patch)
  }

  async function doExport() {
    const outcome = await downloadBackupFile()
    setLastBackup(getLastBackupAt())
    // 취소는 사용자가 알고 한 일이라 조용히. 오류는 알려야 백업했다고 오해하지 않는다.
    if (outcome === 'failed') await appAlert(t('backup.exportFailTitle'), { message: t('backup.exportFailMsg') })
  }

  async function doCopyExport() {
    const json = await exportAllJson()
    try {
      await navigator.clipboard.writeText(json)
      markBackedUp()
      setLastBackup(getLastBackupAt())
      await appAlert(t('backup.copyOkTitle'), { message: t('backup.copyOkMsg') })
    } catch {
      await appAlert(t('backup.copyFailTitle'), { message: t('backup.copyFailMsg') })
    }
  }

  // 모든 복원(드라이브·붙여넣기·파일)은 교체가 아니라 합치기 — 폰 기록은 그대로 두고
  // 백업에만 있는 기록만 가져온다. 옛 백업을 불러와도 그 사이에 쌓은 기록이 사라지지 않는다.
  async function runMerge(json: string, onDone?: () => void) {
    let data
    try {
      data = parseBackup(json)
    } catch (err) {
      await appAlert(t('backup.loadFailTitle'), { message: (err as Error).message })
      return
    }
    const sum = summarizeBackup(data)
    const last = sum.lastSessionDate ? new Date(sum.lastSessionDate).toLocaleDateString(localeTag()) : t('backup.noneLabel')
    if (!(await appConfirm(t('backup.mergeConfirmTitle'), { message: t('backup.mergeConfirmMsg', { sessions: sum.sessions, routines: sum.routines, last }), confirmText: t('backup.mergeConfirmCta') }))) return
    try {
      await endDemo()
      const r = await mergeBackupSafely(data)
      setCanUndo(true)
      onDone?.()
      if (r.sessions > 0) await appAlert(tn('backup.mergeDoneTitle', r.sessions), { message: t('backup.mergeDoneMsg') })
      else await appAlert(t('backup.mergeNoneTitle'), { message: t('backup.mergeNoneMsg') })
    } catch (err) {
      await appAlert(t('backup.mergeFailTitle'), { message: (err as Error).message })
    }
  }

  async function undoImport() {
    if (!(await appConfirm(t('backup.undoConfirmTitle'), { message: t('backup.undoConfirmMsg'), confirmText: t('backup.undoConfirmCta'), danger: true }))) return
    try {
      if (await undoLastImport()) {
        setCanUndo(false)
        await appAlert(t('backup.undoDoneTitle'))
      } else {
        await appAlert(t('backup.undoNoneTitle'))
      }
    } catch (err) {
      await appAlert(t('backup.undoFailTitle'), { message: (err as Error).message })
    }
  }

  // 연결: 성공 시 새 폰 복원 제안 (기록이 비어 있고 백업이 있으면 — 자동 노출 철학)
  // connectDrive()는 await 없이 탭 핸들러 안에서 바로 불려야 팝업이 막히지 않는다.
  async function doConnectDrive() {
    setDriveBusy(true)
    try {
      const acct = await connectDrive()
      if (!acct) { await appAlert(t('drive.connectFailTitle'), { message: t('drive.connectFailMsg') }); return }
      setDriveAccountState(acct.email)
      const sessions = await listAllSessions()
      if (sessions.length === 0) {
        const backups = await listDriveBackups().catch(() => [])
        if (backups.length > 0) {
          const when = backups[0].createdTime ? new Date(backups[0].createdTime).toLocaleDateString(localeTag()) : backups[0].name
          if (await appConfirm(t('drive.foundBackupTitle', { when }), { message: t('drive.foundBackupMsg'), confirmText: t('drive.restoreCta') })) {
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
      if (await uploadDriveBackup(json, new Date(), true)) await appAlert(t('drive.backupDoneTitle'))
      else await appAlert(driveIssueMessage(getDriveIssue()), { message: t('drive.diagPrefix') + getLastDriveErrorDetail() })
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
    catch (e) { await appAlert(t('backup.loadFailTitle'), { message: (e as Error).message }) }
    finally { setDriveBusy(false) }
  }

  async function doDisconnectDrive() {
    // 스펙: 숨김 데이터 소실 경로(드라이브 설정에서 직접 삭제)를 여기서 한 줄 안내
    if (!(await appConfirm(t('drive.disconnectConfirmTitle'), { message: t('drive.disconnectConfirmMsg'), confirmText: t('drive.disconnectConfirmCta') }))) return
    await disconnectDrive()
    setDriveAccountState(null)
    setDriveBackups(null)
  }

  async function selectLangPref(pref: LangPref) {
    if (pref === getLangPref()) return
    if (!(await appConfirm(t('settings.language.confirm'), { message: t('settings.language.confirmMsg'), confirmText: t('settings.change') }))) return
    chooseLang(pref)
    reloadApp()
  }
  async function changeUnit() {
    const target = getUnit() === 'kg' ? 'lb' : 'kg'
    if (!(await appConfirm(t('settings.unit.confirm', { unit: target }), { message: t('settings.unit.confirmMsg'), confirmText: t('settings.change') }))) return
    saveUnit(target)
    reloadApp()
  }

  const togglePanel = (p: NonNullable<typeof dataPanel>) => setDataPanel((cur) => (cur === p ? null : p))
  const suggestOn = s.suggestWeight !== false // 미정의=켜짐
  const bodyOn = s.bodyLogEnabled === true
  const bodyFields = s.bodyLogFields ?? ALL_FIELDS
  const FIELD_LABELS = fieldLabels()
  const bodyParts = [s.heightCm ? `${s.heightCm}cm` : '', s.bodyWeightKg ? `${kgToDisplay(s.bodyWeightKg)}${unitLabel()}` : ''].filter(Boolean)
  const langPref = getLangPref()

  return (
    <div className="me">
      <AISettingsGroup heading={<h1 className="me-title nw m-rise" style={{ '--d': '0ms' } as CSSProperties}>{t('rd.tab.me')}</h1>}>
        {/* ── 운동 ─────────────────────────────────────────── */}
        <MeGroup label={t('settings.section.workout')} delay={100}>
          <MeRow label={t('settings.goal.label')} value={goalLabel(s.goal)} expanded={goalOpen} onClick={() => setGoalOpen((o) => !o)} />
          {goalOpen && (
            <MePanel>
              <div className="me-opts">
                {(Object.keys(TRAINING_GOAL_LABELS) as TrainingGoal[]).map((g) => (
                  <button key={g} type="button" className={`me-opt m-press${s.goal === g ? ' on' : ''}`} aria-pressed={s.goal === g} onClick={() => void selectGoal(g)}>
                    <span className="t nw">{goalLabel(g)}</span>
                    <span className="s nw num">{goalDetailText(g)}</span>
                  </button>
                ))}
              </div>
              <span className="me-hint">{t('settings.goal.hint')}</span>
            </MePanel>
          )}

          <MeRow label={t('settings.restTime.label')} value={<span className="num">{restLabel(s.defaultRestSeconds)}</span>} expanded={restOpen} onClick={() => setRestOpen((o) => !o)} />
          {restOpen && (
            <MePanel>
              <Stepper
                value={s.defaultRestSeconds}
                onChange={(n) => { void patchSettings({ defaultRestSeconds: n }) }}
                step={5}
                unit={t('unit.seconds')}
                ariaLabel={t('settings.restTime.label')}
              />
            </MePanel>
          )}

          <MeRow label={t('rec.toggle.title')} sub={t('rec.toggle.desc')}
            right={<Switch checked={suggestOn} onChange={(v) => { void patchSettings({ suggestWeight: v }) }} label={t('rec.toggle.title')} />} />
          <MeRow label={t('rec.toggle.bodyLogTitle')} sub={t('rec.toggle.bodyLogDesc')}
            right={<Switch checked={bodyOn} onChange={(v) => { void patchSettings({ bodyLogEnabled: v }) }} label={t('rec.toggle.bodyLogTitle')} />} />
          {bodyOn && (
            <MePanel>
              <div className="me-chips">
                {ALL_FIELDS.map((f) => (
                  <button key={f} type="button" className={`me-chip m-press${bodyFields.includes(f) ? ' on' : ''}`} aria-pressed={bodyFields.includes(f)}
                    onClick={() => { const next = toggledBodyFields(bodyFields, f); if (next) void patchSettings({ bodyLogFields: next }) }}>
                    {FIELD_LABELS[f]}
                  </button>
                ))}
              </div>
            </MePanel>
          )}

          <MeRow label={t('settings.body.label')} value={bodyParts.length ? <span className="num">{bodyParts.join(' · ')}</span> : t('rdm.body.none')} onClick={() => navigate('/body')} />
        </MeGroup>

        {/* ── 데이터 ───────────────────────────────────────── */}
        <MeGroup label={t('settings.section.data')} delay={150} note={<p className="me-note">{t('settings.data.intro')}</p>}>
          {/* 구글 드라이브 백업 (웹 전용 v1) */}
          {isDriveAvailable() && (
            <>
              <MeRow label={t('drive.label')} value={driveAccount ? backupAgeLabel(getDriveBackupAt()) : t('rdm.drive.off')} expanded={dataPanel === 'drive'} onClick={() => togglePanel('drive')} />
              {dataPanel === 'drive' && (
                <MePanel>
                  {!driveAccount ? (
                    <>
                      <p>{t('drive.pitch')} · {t('drive.explainer')}</p>
                      <button type="button" className="me-btn blue block m-press" disabled={driveBusy} onClick={() => void doConnectDrive()}>{t('drive.connectCta')}</button>
                    </>
                  ) : (
                    <>
                      <p>{t('drive.connectedLabel', { email: driveAccount })}</p>
                      {getDriveIssue() && <p className="me-warn">{driveIssueMessage(getDriveIssue())}</p>}
                      <div className="me-btns">
                        <button type="button" className="me-btn dark m-press" disabled={driveBusy} onClick={() => void doDriveBackupNow()}>{t('drive.backupNowCta')}</button>
                        <button type="button" className="me-btn m-press" disabled={driveBusy} onClick={() => void doLoadDriveBackups()}>{t('drive.restoreFromBackupCta')}</button>
                      </div>
                      {driveBackups != null && (
                        <>
                          {driveBackups.length === 0 && <p>{t('drive.emptyList')}</p>}
                          {driveBackups.map((f) => (
                            <button key={f.id} type="button" className="me-btn block quiet num" disabled={driveBusy} onClick={() => void doRestoreDrive(f)}>
                              {f.createdTime ? new Date(f.createdTime).toLocaleString(localeTag()) : f.name} · {Math.max(1, Math.round(f.size / 1024))}KB
                            </button>
                          ))}
                        </>
                      )}
                      <button type="button" className="me-btn block quiet" disabled={driveBusy} onClick={() => void doDisconnectDrive()}>{t('drive.disconnectButton')}</button>
                    </>
                  )}
                </MePanel>
              )}
            </>
          )}

          {/* 자동 저장 상태 (안드로이드 앱 전용) */}
          {isLocalSnapshotSupported() && (
            <>
              <MeRow label={t('settings.snapshot.label')} value={backupAgeLabel(getSnapshotAt())} expanded={dataPanel === 'snapshot'} onClick={() => togglePanel('snapshot')} />
              {dataPanel === 'snapshot' && (
                <MePanel>
                  <p>{t('settings.snapshot.lastLabel', { age: backupAgeLabel(getSnapshotAt()) })}</p>
                  <p>{t('settings.snapshot.explainer')}</p>
                </MePanel>
              )}
            </>
          )}

          {/* 데이터 내보내기 (펼침) — 값 칸 = 마지막 백업 */}
          <MeRow label={t('settings.export.label')} value={backupAgeLabel(lastBackup)} expanded={dataPanel === 'export'} onClick={() => togglePanel('export')} />
          {dataPanel === 'export' && (
            <MePanel>
              <p>{t('settings.export.explainer')}</p>
              <div className="me-btns">
                <button type="button" className="me-btn dark m-press" onClick={() => void doCopyExport()}>{t('settings.export.copyCta')}</button>
                <button type="button" className="me-btn m-press" onClick={() => void doExport()}>{t('settings.export.fileCta')}</button>
              </div>
            </MePanel>
          )}

          {/* 데이터 불러오기 (펼침) — 언제나 합치기 */}
          <MeRow label={t('settings.import.label')} value={t('rdm.import.value')} expanded={dataPanel === 'import'} onClick={() => togglePanel('import')} />
          {dataPanel === 'import' && (
            <MePanel>
              <p>{t('settings.import.explainer')}</p>
              <textarea placeholder={t('backup.pasteJsonPlaceholder')} value={backupJson} onChange={(e) => setBackupJson(e.target.value)} />
              <button type="button" className="me-btn block m-press" onClick={() => { const j = backupJson.trim(); if (!j) { void appAlert(t('backup.pasteEmptyAlert')); return } void runMerge(j, () => setBackupJson('')) }}>{t('settings.import.pasteCta')}</button>
              <label className="me-file">
                <span>{t('settings.import.fileLabel')}</span>
                <input type="file" accept="application/json"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((txt) => runMerge(txt)) }} />
              </label>
              {canUndo && <button type="button" className="me-btn block quiet m-press" onClick={() => void undoImport()}>{t('backup.undoButton')}</button>}
            </MePanel>
          )}
        </MeGroup>

        {/* ── 앱 ───────────────────────────────────────────── */}
        <MeGroup label={t('settings.section.app')} delay={200}>
          <PrivacySupport />
          <MeRow label={t('settings.language')} value={langPrefLabel(langPref)} expanded={langOpen} onClick={() => setLangOpen((o) => !o)} />
          {langOpen && (
            <MePanel>
              <SegTabs items={LANG_PREFS.map(langPrefLabel)} value={LANG_PREFS.indexOf(langPref)} onChange={(i) => void selectLangPref(LANG_PREFS[i])} label={t('settings.language')} />
            </MePanel>
          )}
          <MeRow label={t('settings.unit')} value={getUnit()} onClick={() => void changeUnit()} />
          {/* 캔버스 나 › 앱: 1분 체험 다시 하기(실제 운동 화면의 체험 모드 — 아무것도 저장되지 않는다) */}
          <MeRow label={t('rdm.trialAgain')} onClick={() => navigate(TRIAL_PATH)} />
          {/* 네이티브는 자산이 앱에 박혀 있어 "최신 버전 받아오기"를 할 수 없다(업데이트는 스토어로). */}
          <MeRow label={t('settings.hardRefresh.label')}
            sub={Capacitor.isNativePlatform() ? t('settings.hardRefresh.hintNative') : t('settings.hardRefresh.hintWeb')}
            onClick={() => void hardRefresh()} />
        </MeGroup>
      </AISettingsGroup>

      <div className="me-version num m-rise" style={{ '--d': '300ms' } as CSSProperties}>{t('settings.version', { build: __BUILD__ })}</div>
    </div>
  )
}
