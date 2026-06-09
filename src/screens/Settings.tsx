import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Settings as SettingsT } from '../types'
import { getSettings, saveSettings, exportAllJson, importJson } from '../repo'
import { DEFAULT_SETTINGS } from '../types'
import NumberField from '../components/NumberField'

export default function Settings() {
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })

  useEffect(() => { void getSettings().then(setS) }, [])

  async function save() {
    await saveSettings(s)
    alert('저장됐어요')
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
      <div className="topbar">
        <h1>설정</h1>
        <Link to="/"><button className="ghost">홈</button></Link>
      </div>

      <div className="card">
        <h2>기본 휴식 시간</h2>
        <label className="field">초
          <NumberField value={s.defaultRestSeconds} onChange={(n) => setS({ ...s, defaultRestSeconds: n })} />
        </label>
        <div className="spacer" />
        <button className="primary block" onClick={() => void save()}>저장</button>
      </div>

      <div className="card">
        <h2>백업</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>데이터는 이 기기에만 저장돼요. 기기를 바꾸거나 백업하려면 파일로 내보내세요.</p>
        <button className="block" onClick={() => void doExport()}>내보내기 (JSON 파일)</button>
        <div className="spacer" />
        <label className="block" style={{ display: 'block' }}>
          <span className="small-muted">불러오기 (전체 교체)</span>
          <input type="file" accept="application/json" style={{ marginTop: 6 }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f) }} />
        </label>
      </div>
    </div>
  )
}
