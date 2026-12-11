import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ensureSettings, ensureDefaultExercises } from './repo'
import { requestPersistentStorage } from './lib/persist'
import { backfillWorkoutOrigin } from './lib/gritBackfill'
import { getLang } from './i18n'
import './index.css'
import './styles/redesign.css'

// 네이티브 iOS(WKWebView)는 env(safe-area-inset-top)이 0으로 잡히는 경우가 있어
// 헤더가 상태바·다이나믹아일랜드와 겹친다. 이 클래스로 iOS에서만 상단 바닥값을 준다.
if (Capacitor.getPlatform() === 'ios') {
  document.documentElement.classList.add('cap-ios')
}

document.documentElement.lang = getLang() // 부트 시 한 번 — 언어 변경은 새로고침이라 이걸로 충분

void ensureSettings()
void ensureDefaultExercises()
void backfillWorkoutOrigin()
void requestPersistentStorage()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      {/* 탭바·채팅 버튼 등 화면 밖 부분의 오류까지 — 화면 안 오류는 App 안쪽 경계가 먼저 잡는다 */}
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </HashRouter>
  </React.StrictMode>,
)
