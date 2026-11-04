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
import RecommendBodyLogToggles from '../components/RecommendBodyLogToggles'
import { TargetIcon, StopwatchIcon, PersonIcon, ExportIcon, ImportIcon, RefreshIcon, ShieldIcon, CloudIcon, GlobeIcon, WeightUnitIcon } from '../components/icons'
import { getLangPref, chooseLang, t, tn, type LangPref } from '../i18n'
import { localeTag } from '../lib/dateFmt'
import { goalLabel } from '../i18n/labels'
import { getUnit, saveUnit } from '../lib/weight'
import { endDemo } from '../lib/demo'
import { markBackedUp, getLastBackupAt, backupAgeLabel, getSnapshotAt, getDriveBackupAt, getDriveIssue } from '../lib/backupStatus'
import { isLocalSnapshotSupported } from '../lib/localSnapshot'
import { isDriveAvailable, getDriveAccount, connectDrive, disconnectDrive, preloadGis } from '../lib/googleAuth'
import { appConfirm, appAlert } from '../lib/dialog'
import { uploadDriveBackup, listDriveBackups, downloadDriveBackup, getLastDriveErrorDetail } from '../lib/driveBackup'
import type { DriveFile } from '../lib/driveApi'
import AISettingsGroup from '../ai/AISettingsGroup'

// 언어 선호값 표시 라벨. 언어명(한국어/English)은 자기 언어로 표기(기존 결정), '시스템 기본값'만 t()로 번역.
function langPrefLabel(pref: LangPref): string {
  if (pref === 'ko') return '한국어' // i18n-ok: 언어명은 자기 언어로 표기
  if (pref === 'en') return 'English' // i18n-ok: 언어명은 자기 언어로 표기
  return t('settings.language.system')
}

// 목표별 보조 라벨(예: "72% · 10회") — 세그먼트 컨트롤의 작은 설명줄.
function goalDetailText(g: TrainingGoal): string {
  if (g === 'strength') return t('settings.goalDetail.strength')
  if (g === 'endurance') return t('settings.goalDetail.endurance')
  return t('settings.goalDetail.hypertrophy')
}

// 펼쳐지는 데이터 패널의 공통 박스
const panelBox: CSSProperties = {
  background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)',
  borderRadius: 14, padding: 14,
}

// 드라이브 백업 실패 사유를 사용자 문구로. issue가 null이면(성공/미시도) 호출부에서 부르지 않는다.
function driveIssueMessage(issue: ReturnType<typeof getDriveIssue>): string {
  if (issue === 'quota') return t('drive.issue.quota')
  if (issue === 'reauth') return t('drive.issue.reauth')
  return t('drive.issue.default')
}

// 설정 = 진짜 환경설정만. 기능 진입점은 각 소속 화면(루틴 탭·기록 신체 탭)으로 옮겼다.
// 단일 페이지를 .section-title 소제목으로만 구분한다(허브·하위 화면 없음).
export default function Settings() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })
  const [lastBackup, setLastBackup] = useState<string | null>(getLastBackupAt())
  const [backupJson, setBackupJson] = useState('')
  const [goalOpen, setGoalOpen] = useState(false)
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

  // 목표 세그먼트는 누르면 바로 저장한다.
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

  return (
    <div>
      <h1>{t('settings.pageTitle')}</h1>

      {/* ── 운동 ─────────────────────────────────────────── */}
      <div className="section-title">{t('settings.section.workout')}</div>
      <div className="menu-group">
        {/* 훈련 목표 (펼침) */}
        <button className="menurow" onClick={() => setGoalOpen((o) => !o)} aria-expanded={goalOpen}>
          <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><TargetIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.goal.label')}</span>
          <span className="mr-val">{goalLabel(s.goal)} {goalOpen ? '▴' : '▾'}</span>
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
                  <span className="t">{goalLabel(g)}</span>
                  <span className="s">{goalDetailText(g)}</span>
                </button>
              ))}
            </div>
            <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', margin: '8px 2px 0' }}>
              {t('settings.goal.hint')}
            </div>
          </div>
        )}

        <div className="menurow">
          <span className="mr-icon" style={{ background: 'var(--warn-bg)', color: 'var(--amber)' }}><StopwatchIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.restTime.label')}</span>
          <Stepper
            value={s.defaultRestSeconds}
            onChange={(n) => { void patchSettings({ defaultRestSeconds: n }) }}
            step={5}
            unit={t('unit.seconds')}
            ariaLabel={t('settings.restTime.label')}
          />
        </div>

        <RecommendBodyLogToggles settings={s} onPatch={patchSettings} />
      </div>

      <AISettingsGroup />

      {/* ── 프로필 ───────────────────────────────────────── */}
      <div className="section-title">{t('settings.section.profile')}</div>
      <div className="menu-group">
        <button className="menurow" onClick={() => navigate('/body')}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><PersonIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('settings.body.label')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{t('settings.body.hint')}</span>
          </span>
          <span className="mr-chev">›</span>
        </button>
      </div>

      {/* ── 데이터 ───────────────────────────────────────── */}
      <div className="section-title">{t('settings.section.data')}</div>
      <p className="small-muted" style={{ margin: '0 2px 10px', lineHeight: 1.6 }}>
        {t('settings.data.intro')}
      </p>
      <div className="menu-group">
        {/* 구글 드라이브 백업 (웹 전용 v1) */}
        {isDriveAvailable() && (
          <>
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'drive' ? null : 'drive'))} aria-expanded={dataPanel === 'drive'}>
              <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><CloudIcon /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="mr-label">{t('drive.label')}</span>
                <span className="mr-sub" style={{ display: 'block' }}>
                  {driveAccount ? t('backup.lastBackupLabel', { age: backupAgeLabel(getDriveBackupAt()) }) : t('drive.pitch')}
                </span>
              </span>
              <span className="mr-chev">{dataPanel === 'drive' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'drive' && (
              <div style={panelBox}>
                {!driveAccount ? (
                  <>
                    <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
                      {t('drive.explainer')}
                    </p>
                    <button className="primary block" disabled={driveBusy} onClick={() => void doConnectDrive()}>{t('drive.connectCta')}</button>
                  </>
                ) : (
                  <>
                    <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 11px' }}>
                      {t('drive.connectedLabel', { email: driveAccount })}
                      {getDriveIssue() && <><br />⚠ {driveIssueMessage(getDriveIssue())}</>}
                    </p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button disabled={driveBusy} onClick={() => void doDriveBackupNow()}
                        style={{ flex: 1, textAlign: 'center', background: 'var(--ink)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--ink)', minHeight: 0 }}>{t('drive.backupNowCta')}</button>
                      <button disabled={driveBusy} onClick={() => void doLoadDriveBackups()}
                        style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}>{t('drive.restoreFromBackupCta')}</button>
                    </div>
                    {driveBackups != null && (
                      <div style={{ marginTop: 10 }}>
                        {driveBackups.length === 0 && <p className="small-muted" style={{ margin: 0 }}>{t('drive.emptyList')}</p>}
                        {driveBackups.map((f) => (
                          <button key={f.id} className="block" disabled={driveBusy} onClick={() => void doRestoreDrive(f)}
                            style={{ marginTop: 6, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)', textAlign: 'left' }}>
                            {f.createdTime ? new Date(f.createdTime).toLocaleString(localeTag()) : f.name} · {Math.max(1, Math.round(f.size / 1024))}KB
                          </button>
                        ))}
                      </div>
                    )}
                    <button className="block" disabled={driveBusy} onClick={() => void doDisconnectDrive()}
                      style={{ marginTop: 10, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-500)' }}>
                      {t('drive.disconnectButton')}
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
                <span className="mr-label">{t('settings.snapshot.label')}</span>
                <span className="mr-sub" style={{ display: 'block' }}>{t('settings.snapshot.lastLabel', { age: backupAgeLabel(getSnapshotAt()) })}</span>
              </span>
              <span className="mr-chev">{dataPanel === 'snapshot' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'snapshot' && (
              <div style={panelBox}>
                <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: 0 }}>
                  {t('settings.snapshot.explainer')}
                </p>
              </div>
            )}
          </>
        )}

        {/* 데이터 내보내기 (펼침) */}
        <button className="menurow" onClick={() => setDataPanel((p) => (p === 'export' ? null : 'export'))} aria-expanded={dataPanel === 'export'}>
          <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><ExportIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('settings.export.label')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{t('backup.lastBackupLabel', { age: backupAgeLabel(lastBackup) })}</span>
          </span>
          <span className="mr-chev">{dataPanel === 'export' ? '▴' : '▾'}</span>
        </button>
        {dataPanel === 'export' && (
          <div style={panelBox}>
            <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
              {t('settings.export.explainer')}
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => void doCopyExport()}
                style={{ flex: 1, textAlign: 'center', background: 'var(--ink)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--ink)', minHeight: 0 }}
              >{t('settings.export.copyCta')}</button>
              <button
                onClick={() => void doExport()}
                style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}
              >{t('settings.export.fileCta')}</button>
            </div>
          </div>
        )}

        {/* 데이터 불러오기 (펼침) */}
        <button className="menurow" onClick={() => setDataPanel((p) => (p === 'import' ? null : 'import'))} aria-expanded={dataPanel === 'import'}>
          <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><ImportIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('settings.import.label')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{t('settings.import.subLabel')}</span>
          </span>
          <span className="mr-chev">{dataPanel === 'import' ? '▴' : '▾'}</span>
        </button>
        {dataPanel === 'import' && (
          <div style={panelBox}>
            <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 11px' }}>
              {t('settings.import.explainer')}
            </p>
            <textarea placeholder={t('backup.pasteJsonPlaceholder')} value={backupJson}
              onChange={(e) => setBackupJson(e.target.value)}
              style={{ width: '100%', minHeight: 90, marginBottom: 8, fontSize: 14, padding: 10, borderRadius: 12, border: '1px solid var(--accent-tint-border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }} />
            <button className="block" onClick={() => { const j = backupJson.trim(); if (!j) { void appAlert(t('backup.pasteEmptyAlert')); return } void runMerge(j, () => setBackupJson('')) }} style={{ background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)' }}>{t('settings.import.pasteCta')}</button>
            <div className="spacer" />
            <label className="block" style={{ display: 'block' }}>
              <span className="small-muted">{t('settings.import.fileLabel')}</span>
              <input type="file" accept="application/json" style={{ marginTop: 6 }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => runMerge(t)) }} />
            </label>
            {canUndo && (
              <button className="block" onClick={() => void undoImport()}
                style={{ marginTop: 10, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}>
                {t('backup.undoButton')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── 앱 ───────────────────────────────────────────── */}
      <div className="section-title">{t('settings.section.app')}</div>
      <div className="menu-group">
        <button className="menurow" onClick={() => setLangOpen((o) => !o)} aria-expanded={langOpen}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><GlobeIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.language')}</span>
          <span className="mr-val">{langPrefLabel(getLangPref())} {langOpen ? '▴' : '▾'}</span>
        </button>
        {langOpen && (
          <div className="seg" style={{ padding: '0 2px 10px' }}>
            {(['system', 'ko', 'en'] as LangPref[]).map((pref) => (
              <button
                key={pref}
                type="button"
                className={`seg-item${getLangPref() === pref ? ' on' : ''}`}
                aria-pressed={getLangPref() === pref}
                onClick={() => void selectLangPref(pref)}
                style={{ boxShadow: 'none' }}
              >
                <span className="t">{langPrefLabel(pref)}</span>
              </button>
            ))}
          </div>
        )}
        <button className="menurow" onClick={() => void changeUnit()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><WeightUnitIcon /></span>
          <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.unit')}</span>
          <span className="mr-val">{getUnit()}</span>
        </button>
        <button className="menurow" onClick={() => void hardRefresh()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><RefreshIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('settings.hardRefresh.label')}</span>
            {/* 네이티브는 자산이 앱에 박혀 있어 "최신 버전 받아오기"를 할 수 없다(업데이트는 스토어로). */}
            <span className="mr-sub" style={{ display: 'block' }}>
              {Capacitor.isNativePlatform()
                ? t('settings.hardRefresh.hintNative')
                : t('settings.hardRefresh.hintWeb')}
            </span>
          </span>
        </button>
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: 'var(--muted)', marginTop: 18 }}>{t('settings.version', { build: __BUILD__ })}</div>
    </div>
  )
}
