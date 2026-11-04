import Foundation
import CryptoKit

/// 안드로이드 ChatGPTSecurity.java와 같은 규칙(엔드포인트 허용 목록·PKCE·콜백 검증).
enum ChatGPTSecurity {
    static let issuer = "https://auth.openai.com"
    static let authorize = issuer + "/api/accounts/authorize"
    static let token = issuer + "/api/accounts/oauth/token"
    static let revoke = issuer + "/api/accounts/oauth/revoke"
    static let discovery = issuer + "/.well-known/openid-configuration"
    static let jwks = issuer + "/.well-known/jwks.json"
    static let resource = "https://api.openai.com/v1"
    static let models = resource + "/models"
    static let responses = resource + "/responses"
    static let scopes = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"
    private static let endpoints: Set<String> = [authorize, token, revoke, discovery, jwks, models, responses]

    static func randomToken() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        precondition(status == errSecSuccess, "secure random unavailable")
        return b64url(Data(bytes))
    }
    static func b64url(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    static func b64urlDecode(_ text: String) -> Data? {
        var s = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while s.count % 4 != 0 { s += "=" }
        return Data(base64Encoded: s)
    }
    static func challenge(_ verifier: String) -> String { b64url(Data(SHA256.hash(data: Data(verifier.utf8)))) }
    static func planEnabled(_ scopes: String) -> Bool {
        let granted = Set(scopes.split(whereSeparator: { $0 == " " || $0 == "\n" || $0 == "\t" }).map(String.init))
        return granted.contains("chatgpt.tokens.use.direct") && granted.contains("resource.invoke")
    }
    static func requireEndpoint(_ url: String) throws {
        guard endpoints.contains(url) else { throw ChatGPTFailure.security("Unapproved endpoint") }
    }
    /// 상수 시간 비교
    static func equal(_ a: String, _ b: String) -> Bool {
        let x = Array(a.utf8), y = Array(b.utf8)
        guard x.count == y.count else { return false }
        var diff: UInt8 = 0
        for i in 0..<x.count { diff |= x[i] ^ y[i] }
        return diff == 0
    }
    static func formEncode(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._*")
        return value.addingPercentEncoding(withAllowedCharacters: allowed)!.replacingOccurrences(of: "%20", with: "+")
    }
    static func form(_ pairs: [(String, String)]) -> String {
        pairs.map { "\(formEncode($0.0))=\(formEncode($0.1))" }.joined(separator: "&")
    }

    /// 루프백 콜백 경로(`/auth/callback?...`)를 검증하고 code·client_id를 돌려준다.
    static func callback(_ target: String, state: String, returningClient: String?) throws -> [String: String] {
        guard target.hasPrefix("/auth/callback?"), !target.contains("#") else { throw ChatGPTFailure.security("Invalid callback path") }
        let query = String(target.dropFirst("/auth/callback?".count))
        var params: [String: String] = [:]
        for pair in query.split(separator: "&", omittingEmptySubsequences: false) {
            let kv = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
            let key = decode(String(kv[0]))
            if params[key] != nil { throw ChatGPTFailure.security("Duplicate callback parameter") }
            params[key] = kv.count == 2 ? decode(String(kv[1])) : ""
        }
        guard equal(state, params["state"] ?? "") else { throw ChatGPTFailure.security("OAuth state mismatch") }
        if params["error"] != nil { throw ChatGPTFailure.declined }
        var client = params["client_id"]
        if let returning = returningClient {
            if let c = client, c != returning { throw ChatGPTFailure.security("Client registration changed") }
            client = returning
        }
        guard let c = client, !c.isEmpty, c != "dynamic_agent_client", !(params["code"] ?? "").isEmpty else {
            throw ChatGPTFailure.security("Incomplete registration")
        }
        params["client_id"] = c
        return params
    }
    private static func decode(_ s: String) -> String {
        s.replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? ""
    }
}

/// JS로 넘어가도 되는 문구만 담는다(원시 예외·서버 문구·자격 증명 금지).
enum ChatGPTFailure: Error {
    case message(String, reconnect: Bool = false)
    case security(String)
    case declined

    var safeText: String {
        switch self {
        case .message(let text, _): return text
        case .declined: return "ChatGPT authorization was declined. Start a new connection to grant plan use."
        case .security: return "ChatGPT operation could not complete securely. Try reconnecting your account."
        }
    }
    var reconnect: Bool { if case .message(_, let r) = self { return r }; return false }
}
