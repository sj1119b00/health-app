import Foundation
import Capacitor
import ActivityKit

/// 웹(JS)에서 휴식 Live Activity를 켜고/끄는 Capacitor 플러그인.
/// 안드로이드 RestOverlayPlugin.java 의 iOS 짝. 표시 레이어는 Widget Extension(SwiftUI)이 담당한다.
///
/// 이 파일은 **App 타깃**에 추가한다.
@objc(RestLiveActivityPlugin)
public class RestLiveActivityPlugin: CAPPlugin {

    /// 현재 떠 있는 활동(있으면 update, 없으면 request).
    private var current: Any?

    /// start({ endsAt: epoch ms }) — 활동 시작 또는 갱신.
    @objc func start(_ call: CAPPluginCall) {
        guard #available(iOS 16.1, *) else { call.resolve(); return }
        let endsAtMs = call.getDouble("endsAt") ?? 0
        guard endsAtMs > 0 else { call.resolve(); return }
        let endsAt = Date(timeIntervalSince1970: endsAtMs / 1000.0)
        guard endsAt > Date() else { call.resolve(); return }
        // 사용자가 Live Activity를 꺼두었으면 조용히 넘어간다(타이머·알림은 별개로 동작).
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(); return }

        let state = RestActivityAttributes.ContentState(endsAt: endsAt)

        DispatchQueue.main.async {
            if let activity = self.current as? Activity<RestActivityAttributes> {
                // 이미 떠 있음 → 종료 시각만 갱신(+30초 등).
                Task { await activity.update(using: state) }
            } else {
                do {
                    let attributes = RestActivityAttributes(title: "휴식 중")
                    let activity = try Activity.request(
                        attributes: attributes,
                        contentState: state,
                        pushType: nil
                    )
                    self.current = activity
                } catch {
                    // 한도 초과·비활성 등 → 무시(앱은 정상 동작).
                }
            }
            call.resolve()
        }
    }

    /// stop() — 활동 종료.
    @objc func stop(_ call: CAPPluginCall) {
        guard #available(iOS 16.1, *) else { call.resolve(); return }
        DispatchQueue.main.async {
            if let activity = self.current as? Activity<RestActivityAttributes> {
                Task { await activity.end(dismissalPolicy: .immediate) }
                self.current = nil
            }
            call.resolve()
        }
    }
}
