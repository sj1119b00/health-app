import ActivityKit
import WidgetKit
import SwiftUI

/// 휴식 카운트다운을 다이나믹 아일랜드·잠금화면에 그린다.
/// 안드로이드 RestOverlayService 의 iOS 짝. 이 파일은 **Widget Extension 타깃**에 추가한다.
///
/// 카운트다운은 Text(timerInterval:)이 OS 수준에서 자체 진행 → 웹 JS가 멈춰도 정확.
@available(iOS 16.1, *)
struct RestLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RestActivityAttributes.self) { context in
            // ── 잠금화면 / 배너 ──
            HStack(spacing: 12) {
                Text("🏋️")
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.attributes.title) // "휴식 중"
                        .font(.caption).foregroundStyle(.secondary)
                    Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
                        .font(.title2.weight(.bold)).monospacedDigit()
                }
                Spacer()
            }
            .padding()
            .activityBackgroundTint(Color.black.opacity(0.4))
            .activitySystemActionForegroundColor(.white)

        } dynamicIsland: { context in
            DynamicIsland {
                // ── 확장(길게 눌렀을 때) ──
                DynamicIslandExpandedRegion(.leading) {
                    Label("휴식", systemImage: "timer")
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
                        .font(.title3.weight(.bold)).monospacedDigit()
                        .frame(maxWidth: 64)
                }
            } compactLeading: {
                Text("🏋️")
            } compactTrailing: {
                Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
                    .monospacedDigit().frame(width: 44)
            } minimal: {
                Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
                    .monospacedDigit()
            }
        }
    }
}

/// Widget Extension 진입점. 확장 타깃에 위젯이 이것 하나뿐이면 이 파일이 @main을 갖는다.
/// (확장에 다른 위젯이 이미 있으면, 이 번들 대신 기존 WidgetBundle body에 RestLiveActivityWidget()만 추가한다.)
@main
struct FitMateWidgetBundle: WidgetBundle {
    var body: some Widget {
        RestLiveActivityWidget()
    }
}
