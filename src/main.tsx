import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { ensureSettings, ensureDefaultExercises } from './repo'
import { requestPersistentStorage } from './lib/persist'
import { backfillWorkoutOrigin } from './lib/gritBackfill'
import './index.css'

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
