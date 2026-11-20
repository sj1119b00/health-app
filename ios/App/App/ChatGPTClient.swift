import Foundation

/// 로그인 창 포트. 사용자가 창을 닫으면 onCancel을 부른다.
protocol ChatGPTBrowser: AnyObject {
    func open(_ url: URL, onCancel: @escaping () -> Void) async throws
    func close()
}

/// 안드로이드 ChatGPTClient.java와 같은 흐름·규칙:
/// 동적 에이전트 클라이언트 등록 + PKCE 루프백 로그인 → 토큰 교환 → ID 토큰 서명 검증 → 키체인 저장.
/// 갱신·만료·연결 해제(로컬 먼저 지우고 원격 철회는 최선) 동작도 같다.
final class ChatGPTClient: @unchecked Sendable { // 모든 가변 상태는 stateLock 안에서만 바꾼다
    static let releaseReason = "ChatGPT subscription activation is disabled in release builds: commercial and mobile eligibility have not been verified."
    private let store: ChatGPTSecureStore
    private let http: ChatGPTTransport
    private let enabled: Bool
    private let stateLock = NSLock()
    private var busy = false // 한 번에 한 작업. 잠금을 await 동안 들고 있지 않도록 플래그로 둔다
    private var generation = 0
    private var loopback: ChatGPTLoopback?

    init(store: ChatGPTSecureStore, http: ChatGPTTransport, enabled: Bool) {
        self.store = store; self.http = http; self.enabled = enabled
    }

    private var now: Int64 { Int64(Date().timeIntervalSince1970) }
    private func gate() throws { if !enabled { throw ChatGPTFailure.message(Self.releaseReason) } }
    private func currentGeneration() -> Int { stateLock.lock(); defer { stateLock.unlock() }; return generation }
    private func check(_ epoch: Int) throws { try locked { try checkLocked(epoch) } }
    /// Caller must hold stateLock, keeping the generation check atomic with state/store access.
    private func checkLocked(_ epoch: Int) throws {
        if epoch != generation { throw ChatGPTFailure.message("ChatGPT operation canceled because the connection changed.") }
    }
    private func locked<T>(_ body: () throws -> T) rethrows -> T { stateLock.lock(); defer { stateLock.unlock() }; return try body() }
    private func begin() throws {
        try locked { if busy { throw ChatGPTFailure.message("Another ChatGPT operation is already in progress.") }; busy = true }
    }
    private func end() { locked { busy = false } }

    func connection() throws -> [String: Any] {
        var result: [String: Any] = ["supported": enabled, "connected": false, "planEnabled": false]
        if !enabled { result["reason"] = Self.releaseReason; return result }
        try locked {
            var saved = try store.read()
            let connected = saved["access_token"] != nil && saved["refresh_token"] != nil
            if connected {
                try ensureRegistrationId(&saved)
                result["registrationId"] = saved["registration_id"]
            }
            let plan = connected && ChatGPTSecurity.planEnabled((saved["scope"] as? String) ?? "")
            result["connected"] = connected
            result["planEnabled"] = plan
            let client = (saved["client_id"] as? String) ?? ""
            if let email = saved["email"] as? String { result["account"] = "\(email) [\(client)]" }
            else if let sub = saved["subject"] as? String { result["account"] = "\(sub) [\(client)]" }
            if (saved["reconnect_required"] as? Bool) == true { result["reason"] = "ChatGPT session expired. Reconnect your account." }
            if connected && !plan { result["reason"] = "ChatGPT identity linked, but plan usage was not granted. Reconnect and grant plan use." }
        }
        return result
    }

    func connect(browser: ChatGPTBrowser) async throws -> [String: Any] {
        try gate()
        try begin()
        defer { end() }
        let epoch: Int = locked { generation += 1; return generation }
        var saved: [String: Any] = try locked {
            var s = try store.read()
            if s["host_id"] == nil { s["host_id"] = "urn:uuid:" + UUID().uuidString.lowercased(); try store.write(s) }
            return s
        }
        let state = ChatGPTSecurity.randomToken(), nonce = ChatGPTSecurity.randomToken(), verifier = ChatGPTSecurity.randomToken()
        let returning = saved["client_id"] as? String
        let server = ChatGPTLoopback()
        locked { loopback = server }
        defer { locked { loopback = nil }; server.cancel() }
        let port = try await server.start()
        let redirect = "http://127.0.0.1:\(port)/auth/callback"
        var auth: [(String, String)] = [("client_id", returning ?? "dynamic_agent_client")]
        if returning == nil { auth.append(("agent_name_hint", "GritSet")) }
        auth.append(("ext_agent_host_id", saved["host_id"] as! String))
        if let hint = saved["id_token"] as? String { auth.append(("id_token_hint", hint)) }
        auth += [("response_type", "code"), ("redirect_uri", redirect), ("scope", ChatGPTSecurity.scopes),
                 ("resource", ChatGPTSecurity.resource), ("state", state), ("nonce", nonce),
                 ("code_challenge_method", "S256"), ("code_challenge", ChatGPTSecurity.challenge(verifier))]
        try check(epoch)
        guard let url = URL(string: ChatGPTSecurity.authorize + "?" + ChatGPTSecurity.form(auth)) else { throw ChatGPTFailure.security("Invalid authorize URL") }

        async let pending = server.awaitCallback { target in try ChatGPTSecurity.callback(target, state: state, returningClient: returning) }
        do {
            try await browser.open(url) { server.cancel(ChatGPTFailure.message("ChatGPT sign-in was canceled.")) }
        } catch {
            server.cancel(); _ = try? await pending
            throw ChatGPTFailure.message("ChatGPT sign-in could not open. Try again.")
        }
        let callback: [String: String]
        do { callback = try await pending } catch { browser.close(); throw error }
        browser.close()

        let client = callback["client_id"]!
        try locked { try checkLocked(epoch); saved["client_id"] = client; try store.write(saved) }
        let grant = ChatGPTSecurity.form([("grant_type", "authorization_code"), ("client_id", client), ("code", callback["code"]!),
                                          ("code_verifier", verifier), ("redirect_uri", redirect), ("resource", ChatGPTSecurity.resource)])
        try check(epoch)
        let tokens = try json(try await http.send(ChatGPTSecurity.token, method: "POST", body: grant))
        guard let idToken = tokens["id_token"] as? String else { throw ChatGPTFailure.security("Invalid token response") }
        let claims = try await validate(idToken, client: client, nonce: nonce)
        let sub = claims["sub"] as! String
        if let previous = saved["subject"] as? String, previous != sub {
            throw ChatGPTFailure.message("Reauthorization returned a different account. The saved registration was not replaced.")
        }
        var next = saved
        next["client_id"] = client; next["subject"] = sub
        if let email = claims["email"] as? String { next["email"] = email }
        try applyTokens(&next, tokens, refresh: false)
        next["reconnect_required"] = nil
        next["registration_id"] = UUID().uuidString.lowercased() // 새 인증 = 새 등록 세션
        try locked { try checkLocked(epoch); try store.write(next) }
        return try connection()
    }

    private func validate(_ token: String, client: String, nonce: String?) async throws -> [String: Any] {
        let discovery = try json(try await http.send(ChatGPTSecurity.discovery, method: "GET"))
        guard (discovery["issuer"] as? String) == ChatGPTSecurity.issuer, (discovery["jwks_uri"] as? String) == ChatGPTSecurity.jwks else {
            throw ChatGPTFailure.security("Unapproved OpenAI discovery configuration")
        }
        let jwks = try json(try await http.send(ChatGPTSecurity.jwks, method: "GET"))
        return try ChatGPTProtocol.verifyIdToken(token, jwks: jwks, client: client, nonce: nonce, now: now)
    }

    private func applyTokens(_ target: inout [String: Any], _ tokens: [String: Any], refresh: Bool) throws {
        let expires = (tokens["expires_in"] as? NSNumber)?.int64Value ?? 0
        guard ((tokens["token_type"] as? String) ?? "").caseInsensitiveCompare("Bearer") == .orderedSame,
              let access = tokens["access_token"] as? String, !access.isEmpty, expires > 0, expires <= 31_536_000 else {
            throw ChatGPTFailure.security("Invalid token response")
        }
        target["access_token"] = access
        target["expires_at"] = now + expires
        if let refreshToken = tokens["refresh_token"] as? String { target["refresh_token"] = refreshToken }
        guard let r = target["refresh_token"] as? String, !r.isEmpty else { throw ChatGPTFailure.security("A renewable local session was not granted") }
        if let id = tokens["id_token"] as? String { target["id_token"] = id }
        if let scope = tokens["scope"] as? String { target["scope"] = scope } else if !refresh { target["scope"] = "" } // 요청 범위로 추정하지 않는다
    }

    private func ensureRegistrationId(_ saved: inout [String: Any]) throws {
        if saved["access_token"] != nil, saved["refresh_token"] != nil, ((saved["registration_id"] as? String) ?? "").isEmpty {
            saved["registration_id"] = UUID().uuidString.lowercased()
            try store.write(saved)
        }
    }

    private func credentials(_ epoch: Int) async throws -> [String: Any] {
        var saved: [String: Any] = try locked { try checkLocked(epoch); var s = try store.read(); try ensureRegistrationId(&s); return s }
        guard saved["access_token"] != nil, saved["refresh_token"] != nil else { throw ChatGPTFailure.message("Connect ChatGPT before requesting a coach response.") }
        guard ChatGPTSecurity.planEnabled((saved["scope"] as? String) ?? "") else { throw ChatGPTFailure.message("ChatGPT plan use was not granted. Reconnect and enable plan permission.") }
        if ((saved["expires_at"] as? NSNumber)?.int64Value ?? 0) <= now + 60 {
            let client = saved["client_id"] as! String
            let grant = ChatGPTSecurity.form([("grant_type", "refresh_token"), ("client_id", client), ("refresh_token", saved["refresh_token"] as! String), ("resource", ChatGPTSecurity.resource)])
            let tokens = try json(try await http.send(ChatGPTSecurity.token, method: "POST", body: grant))
            if let id = tokens["id_token"] as? String {
                let claims = try await validate(id, client: client, nonce: nil)
                guard (saved["subject"] as? String) == (claims["sub"] as? String) else { throw ChatGPTFailure.security("Refreshed account identity changed") }
            }
            try applyTokens(&saved, tokens, refresh: true)
            let snapshot = saved
            try locked { try checkLocked(epoch); try store.write(snapshot) }
            guard ChatGPTSecurity.planEnabled((saved["scope"] as? String) ?? "") else { throw ChatGPTFailure.message("ChatGPT plan permission is no longer granted. Reconnect.") }
        }
        try check(epoch)
        return saved
    }

    private func catalog(_ tokens: [String: Any]) async throws -> [[String: String]] {
        try ChatGPTProtocol.models(json(try await http.send(ChatGPTSecurity.models, method: "GET", bearer: tokens["access_token"] as? String)))
    }

    func listModels() async throws -> [[String: String]] {
        try gate()
        try begin()
        defer { end() }
        let epoch = currentGeneration()
        do {
            let tokens = try await credentials(epoch)
            let result = try await catalog(tokens)
            try check(epoch)
            return result
        } catch let failure as ChatGPTFailure { try expireIfNeeded(epoch, failure); throw failure }
    }

    /// image: 사진 한 장(JPEG base64, 머리말 없음). 있으면 글과 함께 보낸다 — 식단 사진 추정 전용.
    func request(input: String?, model: String?, image: String? = nil, progress: ((String, String?) -> Void)? = nil) async throws -> String {
        try gate()
        if let image, image.isEmpty || image.count > 4_000_000 || image.range(of: "^[A-Za-z0-9+/]+={0,2}$", options: .regularExpression) == nil {
            throw ChatGPTFailure.message("The photo is missing or too large. Nothing was sent.")
        }
        guard let input, !input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, input.count <= 250_000, let model, !model.isEmpty else {
            throw ChatGPTFailure.message("Provide a model and a nonempty coach request under 250,000 characters. Nothing was truncated or sent.")
        }
        try begin()
        defer { end() }
        let epoch = currentGeneration()
        do {
            let tokens = try await credentials(epoch)
            guard try await catalog(tokens).contains(where: { $0["slug"] == model }) else {
                throw ChatGPTFailure.message("The selected model is not available to this ChatGPT account. Refresh model choices.")
            }
            let content: Any = image.map { [["type": "input_text", "text": input], ["type": "input_image", "image_url": "data:image/jpeg;base64," + $0]] as [[String: Any]] } ?? input
            let body: [String: Any] = ["model": model, "input": [["role": "user", "content": content]], "store": false, "stream": true]
            let text = String(decoding: try JSONSerialization.data(withJSONObject: body), as: UTF8.self)
            try check(epoch)
            let result = try await http.send(ChatGPTSecurity.responses, method: "POST", bearer: tokens["access_token"] as? String, body: text, stream: true, progress: progress)
            try check(epoch)
            return result
        } catch let failure as ChatGPTFailure { try expireIfNeeded(epoch, failure); throw failure }
    }

    private func expireIfNeeded(_ epoch: Int, _ failure: ChatGPTFailure) throws {
        guard failure.reconnect else { return }
        try locked {
            try checkLocked(epoch)
            var clean = try store.read()
            for key in ["access_token", "refresh_token", "id_token", "expires_at", "scope"] { clean[key] = nil }
            clean["reconnect_required"] = true
            try store.write(clean)
        }
    }

    /// 연결 초기화: 진행 중인 로그인·요청을 끊고 키체인 항목을 지운다. 원격 철회는 하지 않는다(읽을 수 없는 상태에서도 동작해야 함).
    func reset() {
        let server: ChatGPTLoopback? = locked { generation += 1; return loopback }
        server?.cancel()
        http.cancel()
        locked { store.delete() }
    }

    func disconnect() async throws {
        let server: ChatGPTLoopback? = locked { generation += 1; return loopback }
        server?.cancel()
        http.cancel()
        let previous: [String: Any] = try locked {
            let p = try store.read()
            var clean = p
            for key in ["access_token", "refresh_token", "id_token", "expires_at", "scope"] { clean[key] = nil }
            try store.write(clean)
            return p
        }
        // 로컬을 먼저 지운다. 원격 철회는 최선이며 로컬 자격 증명을 되살리지 않는다.
        guard enabled, let refresh = previous["refresh_token"] as? String, let client = previous["client_id"] as? String else { return }
        let grant = ChatGPTSecurity.form([("client_id", client), ("token", refresh), ("token_type_hint", "refresh_token")])
        for attempt in 0..<2 {
            do {
                let discovery = try json(try await http.send(ChatGPTSecurity.discovery, method: "GET"))
                guard (discovery["issuer"] as? String) == ChatGPTSecurity.issuer, (discovery["revocation_endpoint"] as? String) == ChatGPTSecurity.revoke else {
                    throw ChatGPTFailure.security("Unapproved revocation endpoint")
                }
                _ = try await http.send(ChatGPTSecurity.revoke, method: "POST", body: grant)
                return
            } catch {
                if attempt == 0 { try? await Task.sleep(nanoseconds: 250_000_000) }
            }
        }
        throw ChatGPTFailure.message("ChatGPT is locally disconnected, but remote session revocation is unconfirmed. Revoke GritSet access in your ChatGPT account settings.")
    }

    func cancel() {
        let server: ChatGPTLoopback? = locked { generation += 1; return loopback }
        server?.cancel()
        http.cancel()
    }

    private func json(_ text: String) throws -> [String: Any] {
        guard let value = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else {
            throw ChatGPTFailure.message(ChatGPTProtocol.errorMessage(""))
        }
        return value
    }
}
