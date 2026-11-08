import Foundation
import Capacitor
import AuthenticationServices
import UIKit

/// JS 이름 `ChatGPT` — 안드로이드 ChatGPTPlugin과 같은 메서드·결과 형태(src/lib/chatgptNative.ts).
/// 자격 증명은 브리지를 건너가지 않는다: 연결 상태·모델 목록·완료된 텍스트만.
@objc(ChatGPTPlugin)
public final class ChatGPTPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ChatGPTPlugin"
    public let jsName = "ChatGPT"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getConnection", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listModels", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reset", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
    ]

    // AI_BETA = TestFlight 테스트 빌드에서만 켜는 표시(scripts/ios-testflight.command가 넣는다). 스토어 정식 빌드는 표시 없이 잠금.
    #if DEBUG || AI_BETA
    private static let enabled = true
    #else
    private static let enabled = false // 출시 빌드는 안드로이드와 같이 잠금(상용 사용 자격 미확인)
    #endif

    private lazy var client = ChatGPTClient(store: ChatGPTSecureStore(), http: ChatGPTTransport(), enabled: Self.enabled)
    private lazy var browser = ChatGPTAuthBrowser(anchor: { [weak self] in self?.bridge?.viewController?.view.window })

    private func run(_ call: CAPPluginCall, requireEnabled: Bool = true, _ work: @escaping () async throws -> [String: Any]) {
        if requireEnabled && !Self.enabled { call.reject(ChatGPTClient.releaseReason); return }
        Task {
            do { call.resolve(try await work()) }
            catch let failure as ChatGPTFailure { call.reject(failure.safeText) }
            catch { call.reject("ChatGPT operation could not complete securely. Try reconnecting your account.") } // 원시 오류는 넘기지 않는다
        }
    }

    @objc func getConnection(_ call: CAPPluginCall) { run(call, requireEnabled: false) { try self.client.connection() } }
    @objc func connect(_ call: CAPPluginCall) { run(call) { try await self.client.connect(browser: self.browser) } }
    @objc func disconnect(_ call: CAPPluginCall) { run(call) { try await self.client.disconnect(); return [:] } }
    @objc func reset(_ call: CAPPluginCall) { run(call, requireEnabled: false) { self.client.reset(); return [:] } }
    @objc func listModels(_ call: CAPPluginCall) { run(call) { ["models": try await self.client.listModels()] } }
    /// requestId가 오면 SSE 진행 사건을 그 id로 알린다(chatgptProgress {id, stage, text?}). 답 글 외에는 아무것도 싣지 않는다.
    @objc func request(_ call: CAPPluginCall) {
        let id = call.getString("requestId")
        let progress: ((String, String?) -> Void)? = id.map { id in
            { [weak self] stage, text in
                var event: [String: Any] = ["id": id, "stage": stage]
                if let text { event["text"] = text }
                DispatchQueue.main.async { self?.notifyListeners("chatgptProgress", data: event) }
            }
        }
        run(call) { ["text": try await self.client.request(input: call.getString("input"), model: call.getString("model"), progress: progress)] }
    }
    /// 멈추기·시간 초과·화면 떠남: 진행 중인 요청을 실제로 끊는다(진행 중 Task 취소 → 요청이 곧 실패로 끝나고 busy가 풀린다).
    @objc func cancel(_ call: CAPPluginCall) { client.cancel(); call.resolve() }

    deinit { client.cancel() }
}

/// 공식 OAuth 페이지를 앱 위의 로그인 창(ASWebAuthenticationSession)으로 연다.
/// 콜백은 루프백 리스너가 받고, 받으면 창을 닫는다. 사파리 로그인 상태를 공유한다(ephemeral 아님).
final class ChatGPTAuthBrowser: NSObject, ChatGPTBrowser, ASWebAuthenticationPresentationContextProviding {
    private let anchor: () -> UIWindow?
    private var session: ASWebAuthenticationSession?
    private var closing = false

    init(anchor: @escaping () -> UIWindow?) { self.anchor = anchor }

    func open(_ url: URL, onCancel: @escaping () -> Void) async throws {
        try await MainActor.run {
            self.closing = false
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: nil) { [weak self] _, _ in
                // 콜백 스킴을 쓰지 않으므로 여기 오는 건 사용자가 닫았거나 우리가 close()한 경우뿐
                guard let self else { return }
                if !self.closing { onCancel() }
                self.session = nil
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.session = session
            guard session.start() else { throw ChatGPTFailure.message("ChatGPT sign-in could not open. Try again.") }
        }
    }

    func close() {
        DispatchQueue.main.async {
            self.closing = true
            self.session?.cancel()
            self.session = nil
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        anchor() ?? ASPresentationAnchor()
    }
}
