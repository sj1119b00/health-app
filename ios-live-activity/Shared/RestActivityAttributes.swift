import Foundation
import ActivityKit

/// 휴식 타이머 Live Activity의 데이터 정의.
/// 앱 타깃과 Widget Extension 타깃 **양쪽 모두**에 멤버로 추가해야 한다(Target Membership).
@available(iOS 16.1, *)
public struct RestActivityAttributes: ActivityAttributes {
    /// 활동 중 바뀌는 값. 종료 시각만 넘기면 SwiftUI가 자체 카운트다운한다.
    public struct ContentState: Codable, Hashable {
        public var endsAt: Date
        public init(endsAt: Date) { self.endsAt = endsAt }
    }

    /// 활동 동안 고정되는 값.
    public var title: String
    public init(title: String) { self.title = title }
}
