import Foundation
import Security

/// 안드로이드 ChatGPTProtocol.java와 같은 파싱·검증.
enum ChatGPTProtocol {
    static func models(_ catalog: [String: Any]) throws -> [[String: String]] {
        guard let list = catalog["models"] as? [[String: Any]] else { throw ChatGPTFailure.message(errorMessage("")) }
        return list.compactMap { m in
            guard (m["visibility"] as? String) == "list", let slug = m["slug"] as? String, let name = m["display_name"] as? String else { return nil }
            return ["slug": slug, "displayName": name]
        }
    }

    static func errorMessage(_ code: String) -> String {
        switch code {
        case "subscription_sharing_usage_limit_exceeded": return "ChatGPT subscription usage limit reached. Wait for the limit to reset."
        case "subscription_sharing_usage_unavailable": return "ChatGPT subscription usage is unavailable. Check your plan and try later."
        case "invalid_grant", "invalid_token": return "ChatGPT session expired. Reconnect your account."
        case "insufficient_scope": return "ChatGPT plan permission was not granted. Reconnect and enable plan use."
        default: return "ChatGPT request failed. No partial response was saved. Try again or reconnect."
        }
    }

    /// SSE 줄 단위 파서. response.completed에서만 결과를 낸다(부분 응답·[DONE]·실패는 거부).
    struct StreamReader {
        private var data = ""
        private var total = 0
        /// store:false 응답은 response.completed의 output이 비어 있고 완료 메시지는 response.output_item.done으로만 온다.
        /// 결과는 여전히 response.completed가 와야만 낸다(부분 응답은 버림). 안드로이드 ChatGPTProtocol.java와 같은 규칙.
        private var doneItems: [[String: Any]] = []
        /// SSE 진행 사건(M5): created(요청을 받음)·writing(첫 글자)·line(줄 하나 완성). 보조 정보일 뿐 — 결과는 response.completed에서만.
        var onEvent: ((String, String?) -> Void)?
        private var pendingLine = ""
        private var writing = false
        /// 한 줄(개행 제외)을 넣는다. 완료 시 텍스트를 돌려준다.
        mutating func feed(_ line: String) throws -> String? {
            total += line.utf8.count
            if total > 4 * 1024 * 1024 { throw ChatGPTFailure.message("ChatGPT response exceeded the safe local size limit.") }
            if !line.isEmpty {
                if line.hasPrefix("data:") {
                    var payload = String(line.dropFirst(5))
                    if payload.hasPrefix(" ") { payload.removeFirst() }
                    if !data.isEmpty { data += "\n" }
                    data += payload
                }
                return nil
            }
            if data.isEmpty { return nil }
            let payload = data
            data = ""
            if payload == "[DONE]" { throw ChatGPTFailure.message("ChatGPT stream ended without response.completed.") }
            guard let event = try JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any], let type = event["type"] as? String else {
                throw ChatGPTFailure.message(errorMessage(""))
            }
            if type == "response.failed" || type == "response.incomplete" || type == "error" {
                let response = event["response"] as? [String: Any]
                let error = (response?["error"] ?? event["error"]) as? [String: Any]
                let code = (error?["code"] as? String) ?? (event["code"] as? String) ?? ""
                throw ChatGPTFailure.message(errorMessage(code))
            }
            if type == "response.created" { onEvent?("created", nil); return nil }
            if type == "response.output_text.delta" {
                if !writing { writing = true; onEvent?("writing", nil) }
                pendingLine += (event["delta"] as? String) ?? ""
                while let nl = pendingLine.firstIndex(of: "\n") {
                    let done = pendingLine[..<nl].trimmingCharacters(in: .whitespaces)
                    pendingLine.removeSubrange(...nl)
                    if !done.isEmpty { onEvent?("line", done) }
                }
                return nil
            }
            if type == "response.output_item.done" {
                if let item = event["item"] as? [String: Any] { doneItems.append(item) }
                return nil
            }
            if type == "response.completed" {
                guard let response = event["response"] as? [String: Any], (response["status"] as? String) == "completed",
                      let completedOutput = response["output"] as? [[String: Any]] else {
                    throw ChatGPTFailure.message("ChatGPT did not complete the response.")
                }
                let output = completedOutput.isEmpty ? doneItems : completedOutput
                var text = ""
                for item in output where (item["type"] as? String) == "message" && ((item["status"] as? String) ?? "completed") == "completed" {
                    for part in (item["content"] as? [[String: Any]]) ?? [] where (part["type"] as? String) == "output_text" {
                        text += (part["text"] as? String) ?? ""
                    }
                }
                if text.isEmpty { throw ChatGPTFailure.message("ChatGPT completed without a text answer (output items=\(output.count)).") }
                return text
            }
            return nil
        }
        func finish() throws -> Never {
            throw ChatGPTFailure.message("ChatGPT stream interrupted before response.completed. No partial answer was saved.")
        }
    }

    /// RS256 ID 토큰 검증(JWKS kid 일치·2048비트 이상·iss/aud/exp/nbf/sub/nonce).
    static func verifyIdToken(_ token: String, jwks: [String: Any], client: String, nonce: String?, now: Int64) throws -> [String: Any] {
        guard token.count <= 65536 else { throw ChatGPTFailure.security("Invalid identity token") }
        let parts = token.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 3, let headerData = ChatGPTSecurity.b64urlDecode(parts[0]),
              let header = try JSONSerialization.jsonObject(with: headerData) as? [String: Any] else { throw ChatGPTFailure.security("Invalid identity token") }
        guard (header["alg"] as? String) == "RS256", header["crit"] == nil, let kid = header["kid"] as? String else { throw ChatGPTFailure.security("Unsupported identity signature") }
        var key: [String: Any]?
        for candidate in (jwks["keys"] as? [[String: Any]]) ?? [] {
            let alg = (candidate["alg"] as? String) ?? "RS256", use = (candidate["use"] as? String) ?? "sig"
            if (candidate["kid"] as? String) == kid, (candidate["kty"] as? String) == "RSA", alg == "RS256", use == "sig" {
                if key != nil { throw ChatGPTFailure.security("Ambiguous identity key") }
                key = candidate
            }
        }
        guard let k = key, let n = (k["n"] as? String).flatMap(ChatGPTSecurity.b64urlDecode), let e = (k["e"] as? String).flatMap(ChatGPTSecurity.b64urlDecode) else {
            throw ChatGPTFailure.security("Unknown identity signing key")
        }
        let modulus = n.drop(while: { $0 == 0 })
        guard modulus.count * 8 >= 2048 else { throw ChatGPTFailure.security("Weak identity signing key") }
        let attrs: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeRSA, kSecAttrKeyClass as String: kSecAttrKeyClassPublic]
        guard let publicKey = SecKeyCreateWithData(rsaPublicKeyDER(modulus: Data(modulus), exponent: e) as CFData, attrs as CFDictionary, nil),
              let signature = ChatGPTSecurity.b64urlDecode(parts[2]) else { throw ChatGPTFailure.security("Invalid identity signature") }
        let signed = Data((parts[0] + "." + parts[1]).utf8)
        guard SecKeyVerifySignature(publicKey, .rsaSignatureMessagePKCS1v15SHA256, signed as CFData, signature as CFData, nil) else {
            throw ChatGPTFailure.security("Invalid identity signature")
        }
        guard let claimsData = ChatGPTSecurity.b64urlDecode(parts[1]), let claims = try JSONSerialization.jsonObject(with: claimsData) as? [String: Any] else {
            throw ChatGPTFailure.security("Invalid identity claims")
        }
        var audience = (claims["aud"] as? String) == client
        if let audiences = claims["aud"] as? [String] {
            audience = audiences.contains(client)
            if audiences.count > 1 && (claims["azp"] as? String) != client { audience = false }
        }
        let exp = (claims["exp"] as? NSNumber)?.int64Value ?? 0
        let nbf = (claims["nbf"] as? NSNumber)?.int64Value ?? 0
        let sub = (claims["sub"] as? String) ?? ""
        guard (claims["iss"] as? String) == ChatGPTSecurity.issuer, audience, exp > now, nbf <= now, !sub.isEmpty else {
            throw ChatGPTFailure.security("Invalid identity claims")
        }
        if let expected = nonce, !ChatGPTSecurity.equal(expected, (claims["nonce"] as? String) ?? "") {
            throw ChatGPTFailure.security("Identity nonce mismatch")
        }
        return claims
    }

    /// PKCS#1 RSAPublicKey DER: SEQUENCE { INTEGER n, INTEGER e }
    static func rsaPublicKeyDER(modulus: Data, exponent: Data) -> Data {
        func length(_ count: Int) -> Data {
            if count < 0x80 { return Data([UInt8(count)]) }
            var bytes: [UInt8] = []
            var c = count
            while c > 0 { bytes.insert(UInt8(c & 0xff), at: 0); c >>= 8 }
            return Data([0x80 | UInt8(bytes.count)] + bytes)
        }
        func integer(_ raw: Data) -> Data {
            var body = Data(raw.drop(while: { $0 == 0 }))
            if body.isEmpty { body = Data([0]) }
            if body.first! & 0x80 != 0 { body.insert(0, at: 0) }
            return Data([0x02]) + length(body.count) + body
        }
        let content = integer(modulus) + integer(exponent)
        return Data([0x30]) + length(content.count) + content
    }
}
