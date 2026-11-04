import Foundation

// Only boundary adapters are replaced. The runner compiles the actual client,
// security and protocol files unchanged. No Keychain, browser or network access.
func mark(_ message: String) {
    FileHandle.standardOutput.write(Data((message + "\n").utf8))
}
struct TestFailure: Error { let message: String }
func require(_ condition: @autoclosure () -> Bool, _ message: String) throws {
    if !condition() { throw TestFailure(message: message) }
}

final class ChatGPTSecureStore {
    private let lock = NSLock()
    private var saved: [String: Any]
    init(_ value: [String: Any] = fixtureCredentials()) { saved = value }
    func read() throws -> [String: Any] {
        lock.lock(); defer { lock.unlock() }
        mark("STORE_READ")
        return saved
    }
    func write(_ value: [String: Any]) throws {
        lock.lock(); defer { lock.unlock() }
        saved = value
        mark("STORE_WRITE")
    }
    func delete() {
        lock.lock(); defer { lock.unlock() }
        saved = [:]
        mark("STORE_DELETE")
    }
}
func fixtureCredentials() -> [String: Any] {
    ["access_token": "synthetic-access", "refresh_token": "synthetic-refresh",
     "scope": ChatGPTSecurity.scopes, "expires_at": Int64(Date().timeIntervalSince1970) + 3600,
     "client_id": "synthetic-client", "registration_id": "synthetic-registration",
     "subject": "synthetic-subject"]
}
struct FixtureRequest {
    let url: String
    let method: String
    let bearer: String?
    let body: String?
    let stream: Bool
}
final class ChatGPTTransport {
    let handler: (FixtureRequest) async throws -> String
    init(handler: @escaping (FixtureRequest) async throws -> String = fixtureReply) { self.handler = handler }
    func cancel() { mark("HTTP_CANCEL") }
    func send(_ url: String, method: String, bearer: String? = nil, body: String? = nil, stream: Bool = false) async throws -> String {
        try await handler(FixtureRequest(url: url, method: method, bearer: bearer, body: body, stream: stream))
    }
}
func fixtureReply(_ request: FixtureRequest) async throws -> String {
    switch request.url {
    case ChatGPTSecurity.models:
        try require(request.method == "GET" && ["synthetic-access", "synthetic-renewed-access"].contains(request.bearer ?? ""), "Model request credentials/method")
        mark("HTTP_MODELS")
        return "{\"models\":[{\"visibility\":\"list\",\"slug\":\"fixture-model\",\"display_name\":\"Fixture\"}]}"
    case ChatGPTSecurity.token:
        try require(request.method == "POST" && request.body?.contains("grant_type=refresh_token") == true, "Expected refresh grant")
        mark("HTTP_REFRESH")
        return "{\"token_type\":\"Bearer\",\"access_token\":\"synthetic-renewed-access\",\"refresh_token\":\"synthetic-renewed-refresh\",\"expires_in\":3600}"
    case ChatGPTSecurity.responses:
        try require(request.method == "POST" && request.stream && request.bearer == "synthetic-access", "Inference method/stream/auth")
        let body = try JSONSerialization.jsonObject(with: Data((request.body ?? "").utf8)) as? [String: Any]
        let input = body?["input"] as? [[String: String]]
        try require(body?["model"] as? String == "fixture-model", "Inference model")
        try require(body?["store"] as? Bool == false && body?["stream"] as? Bool == true, "Inference flags")
        try require(input == [["role": "user", "content": "synthetic prompt"]], "Inference input")
        mark("HTTP_INFERENCE")
        return "synthetic answer"
    default: throw TestFailure(message: "Unexpected fixture endpoint")
    }
}
actor AsyncValue<T> {
    private var value: T?
    private var waiters: [CheckedContinuation<T, Never>] = []
    func get() async -> T {
        if let value { return value }
        return await withCheckedContinuation { waiters.append($0) }
    }
    func set(_ value: T) {
        precondition(self.value == nil, "One-shot fixture signal reused")
        self.value = value
        waiters.forEach { $0.resume(returning: value) }; waiters.removeAll()
    }
}
actor RequestCounter {
    private(set) var count = 0
    func increment() -> Int { count += 1; return count }
}
let loginURL = AsyncValue<URL>()
func queryItems(_ url: URL) -> [String: String] {
    // URLComponents does not decode application/x-www-form-urlencoded '+' spaces.
    let encoded = URLComponents(url: url, resolvingAgainstBaseURL: false)!.percentEncodedQuery ?? ""
    func decode(_ part: Substring) -> String {
        String(part).replacingOccurrences(of: "+", with: " ").removingPercentEncoding!
    }
    return Dictionary(uniqueKeysWithValues: encoded.split(separator: "&").map {
        let pair = $0.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
        return (decode(pair[0]), pair.count == 2 ? decode(pair[1]) : "")
    })
}
func jsonText(_ object: [String: Any]) throws -> String {
    String(decoding: try JSONSerialization.data(withJSONObject: object), as: UTF8.self)
}
func signedLoginReply(_ request: FixtureRequest, identity: SyntheticIdentity, nonceOverride: String? = nil, subject: String = "synthetic-subject") async throws -> String {
    switch request.url {
    case ChatGPTSecurity.token:
        let auth = queryItems(await loginURL.get())
        let grant = queryItems(URL(string: "http://synthetic.invalid/?" + (request.body ?? ""))!)
        try require(grant["grant_type"] == "authorization_code" && request.method == "POST", "Login exchange method/grant")
        try require(grant["code"] == "synthetic-code" && grant["client_id"] == "synthetic-client", "Login exchange code/client")
        try require(grant["redirect_uri"] == auth["redirect_uri"] && grant["resource"] == ChatGPTSecurity.resource, "Login redirect/resource")
        try require(ChatGPTSecurity.challenge(grant["code_verifier"] ?? "") == auth["code_challenge"], "PKCE verifier must match challenge")
        try require(auth["scope"] == ChatGPTSecurity.scopes && auth["code_challenge_method"] == "S256", "Requested scope/PKCE method")
        mark("HTTP_LOGIN_EXCHANGE")
        return try jsonText(["id_token": identity.token(nonce: nonceOverride ?? auth["nonce"]!, subject: subject), "access_token": "synthetic-access",
                             "refresh_token": "synthetic-refresh", "expires_in": 3600,
                             "token_type": "Bearer", "scope": ChatGPTSecurity.scopes])
    case ChatGPTSecurity.discovery:
        mark("HTTP_DISCOVERY")
        return try jsonText(["issuer": ChatGPTSecurity.issuer, "jwks_uri": ChatGPTSecurity.jwks])
    case ChatGPTSecurity.jwks:
        mark("HTTP_JWKS")
        return try jsonText(identity.jwks)
    default: throw TestFailure(message: "Unexpected signed login endpoint")
    }
}
final class ChatGPTLoopback {
    func start() async throws -> UInt16 { mark("LOOPBACK_START"); return 12345 }
    func awaitCallback(_ validate: @escaping (String) throws -> [String: String]) async throws -> [String: String] {
        let url = await loginURL.get()
        let query = Dictionary(uniqueKeysWithValues: URLComponents(url: url, resolvingAgainstBaseURL: false)!.queryItems!.map { ($0.name, $0.value ?? "") })
        let target = "/auth/callback?" + ChatGPTSecurity.form([
            ("state", query["state"]!), ("code", "synthetic-code"), ("client_id", "synthetic-client")])
        let result = try validate(target) // Exercise real state/registration validation.
        mark("CALLBACK_VALIDATED")
        return result
    }
    func cancel(_ error: Error = ChatGPTFailure.message("Synthetic cancel")) { mark("LOOPBACK_CANCEL") }
}
final class FixtureBrowser: ChatGPTBrowser {
    let onClose: () -> Void
    init(onClose: @escaping () -> Void = {}) { self.onClose = onClose }
    func open(_ url: URL, onCancel: @escaping () -> Void) async throws {
        try require(url.absoluteString.hasPrefix(ChatGPTSecurity.authorize + "?"), "Authorize endpoint")
        await loginURL.set(url)
        mark("BROWSER_OPEN")
    }
    func close() { mark("BROWSER_CLOSE"); onClose() }
}

@main struct ClientRegression {
    static let cases = ["models", "refresh", "expiration", "login-exchange", "login-persist",
                        "request", "request-expiration", "busy", "reset-models", "cancel-models",
                        "reset-inference", "cancel-inference", "reset-refresh", "cancel-refresh",
                        "account-generation-expiration", "disconnect-stale", "reset-login-registration",
                        "reset-login-persist", "cancel-login-persist", "login-invalid-nonce", "login-account-change",
                        "disabled", "missing-plan", "refresh-invalid-token"]
    static let changed = "ChatGPT operation canceled because the connection changed."
    static let busyMessage = "Another ChatGPT operation is already in progress."

    static func expectFailure(_ message: String, operation: () async throws -> Void) async throws {
        do {
            try await operation()
            throw TestFailure(message: "Expected operation failure")
        } catch let failure as ChatGPTFailure {
            try require(failure.safeText == message, "Unexpected safe failure category")
        }
    }

    static func request(_ client: ChatGPTClient) async throws -> String {
        try await client.request(input: "synthetic prompt", model: "fixture-model")
    }

    static func busy() async throws {
        let arrived = AsyncValue<Void>(), release = AsyncValue<Void>()
        let firstOnly = RequestCounter()
        let http = ChatGPTTransport { request in
            if await firstOnly.increment() == 1 {
                mark("HELD_MODELS")
                await arrived.set(())
                await release.get()
            }
            return try await fixtureReply(request)
        }
        let client = ChatGPTClient(store: ChatGPTSecureStore(), http: http, enabled: true)
        let pending = Task { try await client.listModels() }
        await arrived.get()
        // All contenders run while the first request is deterministically suspended.
        try await withThrowingTaskGroup(of: Void.self) { group in
            for index in 0..<16 {
                group.addTask {
                    try await expectFailure(busyMessage) {
                        if index % 2 == 0 { _ = try await client.listModels() }
                        else { _ = try await request(client) }
                    }
                }
            }
            try await group.waitForAll()
        }
        let count = await firstOnly.count
        try require(count == 1, "Busy operations must not reach transport")
        await release.set(())
        _ = try await pending.value
        _ = try await client.listModels() // end() must clear busy after completion.
    }

    static func stale(_ name: String) async throws {
        let arrived = AsyncValue<Void>(), release = AsyncValue<Void>()
        var initial = fixtureCredentials()
        if name.hasSuffix("refresh") { initial["expires_at"] = 0 }
        let store = ChatGPTSecureStore(initial)
        let endpoint = name.hasSuffix("inference") ? ChatGPTSecurity.responses :
            name.hasSuffix("refresh") ? ChatGPTSecurity.token : ChatGPTSecurity.models
        let http = ChatGPTTransport { request in
            if request.url == endpoint {
                mark("HELD_RESPONSE")
                await arrived.set(())
                await release.get() // Deliberately ignore cancellation; emulate late server response.
                if name == "account-generation-expiration" {
                    throw ChatGPTFailure.message("Synthetic expiration", reconnect: true)
                }
            }
            if request.url == ChatGPTSecurity.discovery {
                let saved = try store.read()
                try require(saved["access_token"] == nil && saved["refresh_token"] == nil, "Disconnect must clear locally before revocation")
                return try jsonText(["issuer": ChatGPTSecurity.issuer, "revocation_endpoint": ChatGPTSecurity.revoke])
            }
            if request.url == ChatGPTSecurity.revoke { mark("HTTP_REVOKE"); return "{}" }
            return try await fixtureReply(request)
        }
        let client = ChatGPTClient(store: store, http: http, enabled: true)
        let pending = Task {
            if name.hasSuffix("inference") { _ = try await request(client) }
            else { _ = try await client.listModels() }
        }
        await arrived.get()
        if name.hasPrefix("cancel-") { client.cancel() }
        else if name == "disconnect-stale" { try await client.disconnect() }
        else { client.reset() }
        if name == "account-generation-expiration" {
            var next = fixtureCredentials()
            next["subject"] = "synthetic-next-account"
            next["registration_id"] = "synthetic-next-registration"
            try store.write(next)
        }
        let afterChange = try store.read()
        await release.set(())
        try await expectFailure(changed) { try await pending.value }
        let final = try store.read()
        try require(NSDictionary(dictionary: final).isEqual(to: afterChange), "Stale response must not overwrite or expire current account")
        // Also prove state access remains live after the rejected response.
        _ = try client.connection()
    }

    static func staleLogin(_ name: String) async throws {
        let store = ChatGPTSecureStore([:])
        if name == "reset-login-registration" {
            let client = ChatGPTClient(store: store, http: ChatGPTTransport { _ in
                throw TestFailure(message: "Canceled callback must not reach exchange")
            }, enabled: true)
            try await expectFailure(changed) {
                _ = try await client.connect(browser: FixtureBrowser(onClose: { client.reset() }))
            }
            let saved = try store.read()
            try require(saved.isEmpty, "Canceled registration must not repopulate reset store")
            return
        }
        let identity = try SyntheticIdentity()
        let arrived = AsyncValue<Void>(), release = AsyncValue<Void>()
        let http = ChatGPTTransport { request in
            let reply = try await signedLoginReply(request, identity: identity)
            if request.url == ChatGPTSecurity.jwks {
                mark("HELD_JWKS")
                await arrived.set(())
                await release.get()
            }
            return reply
        }
        let client = ChatGPTClient(store: store, http: http, enabled: true)
        let pending = Task { try await client.connect(browser: FixtureBrowser()) }
        await arrived.get()
        if name.hasPrefix("cancel-") { client.cancel() } else { client.reset() }
        let afterChange = try store.read()
        await release.set(())
        try await expectFailure(changed) { _ = try await pending.value }
        let final = try store.read()
        try require(NSDictionary(dictionary: final).isEqual(to: afterChange), "Stale login must not store verified tokens")
    }

    static func authGuards(_ name: String) async throws {
        let identity = try SyntheticIdentity()
        let store = ChatGPTSecureStore(name == "login-account-change" ? fixtureCredentials() : [:])
        let http = ChatGPTTransport {
            try await signedLoginReply($0, identity: identity,
                                       nonceOverride: name == "login-invalid-nonce" ? "synthetic-wrong-nonce" : nil,
                                       subject: name == "login-account-change" ? "synthetic-other-subject" : "synthetic-subject")
        }
        let client = ChatGPTClient(store: store, http: http, enabled: true)
        let expected = name == "login-invalid-nonce" ? ChatGPTFailure.security("").safeText :
            "Reauthorization returned a different account. The saved registration was not replaced."
        try await expectFailure(expected) { _ = try await client.connect(browser: FixtureBrowser()) }
        let saved = try store.read()
        if name == "login-invalid-nonce" { try require(saved["access_token"] == nil, "Invalid nonce must not persist credentials") }
        else {
            try require(saved["subject"] as? String == "synthetic-subject" && saved["registration_id"] as? String == "synthetic-registration", "Different account must not replace registration")
        }
    }

    static func guards(_ name: String) async throws {
        var initial = fixtureCredentials()
        if name == "missing-plan" { initial["scope"] = "openid profile" }
        if name == "refresh-invalid-token" { initial["expires_at"] = 0 }
        let store = ChatGPTSecureStore(initial)
        let http = ChatGPTTransport { request in
            try require(name == "refresh-invalid-token" && request.url == ChatGPTSecurity.token, "Gate must prevent transport")
            return "{\"token_type\":\"Basic\",\"access_token\":\"synthetic-rejected\",\"expires_in\":3600}"
        }
        let client = ChatGPTClient(store: store, http: http, enabled: name != "disabled")
        let expected = name == "disabled" ? ChatGPTClient.releaseReason : name == "missing-plan" ?
            "ChatGPT plan use was not granted. Reconnect and enable plan permission." : ChatGPTFailure.security("").safeText
        try await expectFailure(expected) { _ = try await client.listModels() }
        let saved = try store.read()
        try require(NSDictionary(dictionary: saved).isEqual(to: initial), "Rejected operation must not alter credentials")
    }
    static func loginPersist() async throws {
        let identity = try SyntheticIdentity()
        let store = ChatGPTSecureStore([:])
        let http = ChatGPTTransport { try await signedLoginReply($0, identity: identity) }
        let client = ChatGPTClient(store: store, http: http, enabled: true)
        let connection = try await client.connect(browser: FixtureBrowser())
        try require(connection["connected"] as? Bool == true && connection["planEnabled"] as? Bool == true, "Synthetic login must persist validated session")
        let saved = try store.read()
        try require(saved["subject"] as? String == "synthetic-subject", "Verified subject must persist")
        try require(saved["registration_id"] as? String != nil, "Login registration must persist")
        try require(saved["access_token"] as? String == "synthetic-access", "Validated synthetic access must persist")
    }
    static func loginExchange() async throws {
        let store = ChatGPTSecureStore([:])
        let http = ChatGPTTransport { request in
            try require(request.url == ChatGPTSecurity.token && request.method == "POST", "Login token endpoint")
            try require(request.body?.contains("grant_type=authorization_code") == true, "Authorization grant")
            mark("HTTP_LOGIN_EXCHANGE")
            throw ChatGPTFailure.message("Synthetic exchange reached")
        }
        let client = ChatGPTClient(store: store, http: http, enabled: true)
        do {
            _ = try await client.connect(browser: FixtureBrowser())
            throw TestFailure(message: "Synthetic exchange should stop")
        } catch let failure as ChatGPTFailure {
            try require(failure.safeText == "Synthetic exchange reached", "Login must reach token exchange")
        }
        let saved = try store.read()
        try require(saved["client_id"] as? String == "synthetic-client", "Validated registration must persist")
        try require(saved["access_token"] == nil, "Failed exchange must not invent credentials")
    }
    static func expiration(inference: Bool = false) async throws {
        let store = ChatGPTSecureStore()
        let http = ChatGPTTransport { request in
            if inference && request.url == ChatGPTSecurity.models { return try await fixtureReply(request) }
            try require(request.url == (inference ? ChatGPTSecurity.responses : ChatGPTSecurity.models), "Expiration endpoint")
            mark("HTTP_EXPIRED")
            throw ChatGPTFailure.message("Synthetic expiration", reconnect: true)
        }
        let client = ChatGPTClient(store: store, http: http, enabled: true)
        do {
            if inference { _ = try await request(client) }
            else { _ = try await client.listModels() }
            throw TestFailure(message: "Expired session must fail")
        } catch let failure as ChatGPTFailure {
            try require(failure.reconnect, "Expiration should propagate reconnect failure")
        }
        let saved = try store.read()
        for key in ["access_token", "refresh_token", "id_token", "expires_at", "scope"] {
            try require(saved[key] == nil, "Expired credential must be removed")
        }
        try require(saved["reconnect_required"] as? Bool == true, "Expiration must require reconnect")
        try require(saved["registration_id"] as? String == "synthetic-registration", "Expiration must preserve registration")
        let connection = try client.connection()
        try require(connection["connected"] as? Bool == false, "Expired connection must be disconnected")
    }
    static func run(_ name: String) async throws {
        switch name {
        case "login-persist": try await loginPersist()
        case "login-exchange": try await loginExchange()
        case "expiration", "request-expiration": try await expiration(inference: name == "request-expiration")
        case "busy": try await busy()
        case "reset-models", "cancel-models", "reset-inference", "cancel-inference", "reset-refresh", "cancel-refresh", "account-generation-expiration", "disconnect-stale":
            try await stale(name)
        case "reset-login-registration", "reset-login-persist", "cancel-login-persist": try await staleLogin(name)
        case "login-invalid-nonce", "login-account-change": try await authGuards(name)
        case "disabled", "missing-plan", "refresh-invalid-token": try await guards(name)
        case "models", "refresh", "request":
            var saved = fixtureCredentials()
            if name == "refresh" { saved["expires_at"] = 0 }
            let store = ChatGPTSecureStore(saved)
            let client = ChatGPTClient(store: store, http: ChatGPTTransport(), enabled: true)
            if name == "request" {
                let result = try await request(client)
                try require(result == "synthetic answer", "Inference must return fixture answer")
                return
            }
            let models = try await client.listModels()
            try require(models == [["slug": "fixture-model", "displayName": "Fixture"]], "Model catalog must be returned")
            if name == "refresh" {
                let refreshed = try store.read()
                try require(refreshed["access_token"] as? String == "synthetic-renewed-access", "Refresh must persist new access")
                try require(refreshed["refresh_token"] as? String == "synthetic-renewed-refresh", "Refresh must persist rotated refresh")
                try require(refreshed["scope"] as? String == ChatGPTSecurity.scopes, "Omitted refresh scope must preserve grant")
                try require(refreshed["registration_id"] as? String == "synthetic-registration", "Refresh must preserve registration")
            }
        default: throw TestFailure(message: "Unknown test case")
        }
    }
    static func main() async {
        if CommandLine.arguments.dropFirst().first == "--list" {
            cases.forEach { mark($0) }; return
        }
        let name = CommandLine.arguments.dropFirst().first ?? ""
        mark("BEGIN " + name)
        do {
            try await run(name)
            mark("PASS " + name)
        } catch let failure as TestFailure {
            mark("FAIL " + name + ": " + failure.message); exit(1)
        } catch {
            // Never print arbitrary errors or credential-bearing payloads.
            mark("FAIL " + name + ": unexpected error type"); exit(1)
        }
    }
}
