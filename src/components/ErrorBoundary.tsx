import { Component, type ReactNode } from 'react'
import { t } from '../i18n'

interface Props { children: ReactNode; /** 바뀌면(다른 화면으로 이동) 오류 상태를 풀고 다시 그린다 */ resetKey?: string }
interface State { error: Error | null }

/**
 * 화면 하나가 렌더 중 오류를 내도 앱 전체가 흰 화면이 되지 않게 막는다.
 * 그 자리에 안내와 [다시 시도]·[홈으로]를 보여 주고, 다른 화면으로 가면 저절로 풀린다.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('[GritSet] screen error', error)
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" style={{ padding: '72px 24px', textAlign: 'center' }}>
        <div className="title-lg" style={{ marginBottom: 8 }}>{t('crash.title')}</div>
        <p className="muted" style={{ margin: '0 0 22px', lineHeight: 1.55 }}>{t('crash.desc')}</p>
        <button className="primary block" onClick={() => this.setState({ error: null })}>{t('crash.retry')}</button>
        <button className="ghost block" style={{ marginTop: 6 }}
          onClick={() => { window.location.hash = '#/'; this.setState({ error: null }) }}>{t('crash.home')}</button>
      </div>
    )
  }
}
