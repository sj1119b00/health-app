import Foundation
import Security

// Ephemeral synthetic RSA identity: never persisted, never fetched from a server.
// This lets the real ID-token verifier run rather than stubbing auth validation.
struct SyntheticIdentity {
    private let privateKey: SecKey
    let jwks: [String: Any]

    init() throws {
        let attributes: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
            kSecAttrKeySizeInBits as String: 2048,
            kSecAttrIsPermanent as String: false,
        ]
        guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, nil),
              let publicKey = SecKeyCopyPublicKey(key),
              let external = SecKeyCopyExternalRepresentation(publicKey, nil) as Data? else {
            throw TestFailure(message: "Could not create ephemeral synthetic RSA key")
        }
        privateKey = key
        var outer = DERReader(bytes: Array(external))
        var sequence = DERReader(bytes: try outer.read(tag: 0x30))
        let modulus = try sequence.read(tag: 0x02)
        let exponent = try sequence.read(tag: 0x02)
        jwks = ["keys": [["kty": "RSA", "kid": "synthetic-key", "alg": "RS256", "use": "sig",
                          "n": ChatGPTSecurity.b64url(Data(modulus.drop(while: { $0 == 0 }))),
                          "e": ChatGPTSecurity.b64url(Data(exponent))]]]
    }

    func token(nonce: String, subject: String = "synthetic-subject") throws -> String {
        let header: [String: Any] = ["alg": "RS256", "kid": "synthetic-key"]
        let claims: [String: Any] = ["iss": ChatGPTSecurity.issuer, "aud": "synthetic-client",
                                     "sub": subject, "nonce": nonce,
                                     "exp": Int64(Date().timeIntervalSince1970) + 3600]
        let message = ChatGPTSecurity.b64url(try JSONSerialization.data(withJSONObject: header)) + "." +
            ChatGPTSecurity.b64url(try JSONSerialization.data(withJSONObject: claims))
        guard let signature = SecKeyCreateSignature(privateKey, .rsaSignatureMessagePKCS1v15SHA256,
                                                    Data(message.utf8) as CFData, nil) as Data? else {
            throw TestFailure(message: "Could not sign synthetic identity")
        }
        return message + "." + ChatGPTSecurity.b64url(signature)
    }
}

private struct DERReader {
    let bytes: [UInt8]
    var index = 0
    mutating func read(tag: UInt8) throws -> [UInt8] {
        try require(index + 2 <= bytes.count && bytes[index] == tag, "Synthetic RSA DER tag")
        index += 1
        var length = Int(bytes[index]); index += 1
        if length & 0x80 != 0 {
            let width = length & 0x7f
            try require(width > 0 && width <= 4 && index + width <= bytes.count, "Synthetic RSA DER length")
            length = 0
            for _ in 0..<width { length = (length << 8) | Int(bytes[index]); index += 1 }
        }
        try require(index + length <= bytes.count, "Synthetic RSA DER payload")
        defer { index += length }
        return Array(bytes[index..<(index + length)])
    }
}
