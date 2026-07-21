import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import App from './App'
import { ensureSettings, ensureDefaultExercises } from './repo'
import { requestPersistentStorage } from './lib/persist'
import { backfillWorkoutOrigin } from './lib/gritBackfill'
import './index.css'

// 네이티브 iOS(WKWebView)는 env(safe-area-inset-top)이 0으로 잡히는 경우가 있어
// 헤더가 상태바·다이나믹아일랜드와 겹친다. 이 클래스로 iOS에서만 상단 바닥값을 준다.
if (Capacitor.getPlatform() === 'ios') {
  document.documentElement.classList.add('cap-ios')
}

void ensureSettings()
void ensureDefaultExercises()
void backfillWorkoutOrigin()
void requestPersistentStorage()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
)
