import Foundation
import Security

/// 연결 상태(토큰 포함)를 키체인에 저장. 이 기기에서만·잠금 해제 후·iCloud 키체인/백업 이전 안 됨.
/// 자격 증명은 JS로 절대 넘기지 않는다(안드로이드 ChatGPTSecureStore와 같은 경계).
final class ChatGPTSecureStore {
    private let service = "com.lumomate.gritset.chatgpt"
    private let account = "connection.v1"

    private var baseQuery: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account,
         kSecAttrSynchronizable as String: kCFBooleanFalse as Any]
    }

    func read() throws -> [String: Any] {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecItemNotFound { return [:] }
        guard status == errSecSuccess, let data = item as? Data,
              let value = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw ChatGPTFailure.message("ChatGPT connection storage is unavailable. Reconnect your account.")
        }
        return value
    }

    /// 저장된 연결을 통째로 지운다(읽을 수 없게 깨진 경우에도 다시 로그인할 수 있게).
    func delete() {
        SecItemDelete(baseQuery as CFDictionary)
    }

    func write(_ value: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: value)
        let update: [String: Any] = [kSecValueData as String: data,
                                     kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        var status = SecItemUpdate(baseQuery as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            var add = baseQuery
            add.merge(update) { $1 }
            status = SecItemAdd(add as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw ChatGPTFailure.message("ChatGPT connection storage is unavailable. Reconnect your account.") }
    }
}
