import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Settings as SettingsT } from '../types'
import { getSettings, saveSettings, exportAllJson, importJson } from '../repo'
import { DEFAULT_SETTINGS } from '../types'

export default function Settings() {
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })

  useEffect(() => { void getSettings().then(setS) }, [])

  async function save() {
    await saveSettings(s)
    alert('저장됨')
  }

  async function doExport() {
    const json = await exportAllJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `health-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function doImport(file: File) {
    if (!confirm('현재 데이터를 모두 지우고 백업으로 교체합니다. 계속할까요?')) return
    try {
      await importJson(await file.text())
      alert('불러오기 완료')
    } catch (err) {
      alert('불러오기 실패: ' + (err as Error).message)
    }
  }

  return (
    <div>
      <div className="row"><h1>설정</h1><Link to="/"><button>홈</button></Link></div>

      <div className="card">
        <div className="muted">기본값</div>
        <label>상체 증가폭(kg)<input type="number" value={s.defaultIncrementUpper}
          onChange={(e) => setS({ ...s, defaultIncrementUpper: Number(e.target.value) })} /></label>
        <label>하체 증가폭(kg)<input type="number" value={s.defaultIncrementLower}
          onChange={(e) => setS({ ...s, defaultIncrementLower: Number(e.target.value) })} /></label>
        <label>기본 휴식(초)<input type="number" value={s.defaultRestSeconds}
          onChange={(e) => setS({ ...s, defaultRestSeconds: Number(e.target.value) })} /></label>
        <div className="spacer" />
        <button className="primary" onClick={() => void save()}>설정 저장</button>
      </div>

      <div className="card">
        <div className="muted">백업</div>
        <div className="row">
          <button onClick={() => void doExport()}>내보내기(JSON)</button>
          <label className="muted">불러오기
            <input type="file" accept="application/json"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f) }} />
          </label>
        </div>
      </div>
    </div>
  )
}
