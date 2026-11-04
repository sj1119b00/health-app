import UIKit
import Capacitor

/// 앱 안에 직접 둔 플러그인은 Capacitor가 자동으로 찾지 않으므로 여기서 등록한다.
/// Main.storyboard의 뷰 컨트롤러 클래스가 이것이다.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ChatGPTPlugin())
    }
}
