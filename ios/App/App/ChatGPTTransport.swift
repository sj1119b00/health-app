import Foundation

/// 네이티브 HTTPS만(허용 엔드포인트·리다이렉트 거부·쿠키/캐시 없음·로그 없음). 안드로이드 ChatGPTTransport.java와 같은 계약.
final class ChatGPTTransport: NSObject, URLSessionTaskDelegate, @unchecked Sendable { // tasks·generation은 lock 안에서만
    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        // 세션 기본값이 요청별 값(스트림 240초)보다 먼저 끊지 않게 같은 상한으로 둔다. 짧은 호출은 요청별 20초.
        config.timeoutIntervalForRequest = 240
        return URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }()
    private let lock = NSLock()
    private var tasks: [Int: Task<String, Error>] = [:]
    private var nextId = 0
    private var generation = 0

    // 리다이렉트 거부
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    private func locked<T>(_ body: () -> T) -> T { lock.lock(); defer { lock.unlock() }; return body() }

    func cancel() {
        let running: [Task<String, Error>] = locked { generation += 1; let r = Array(tasks.values); tasks.removeAll(); return r }
        running.forEach { $0.cancel() }
    }

    func send(_ url: String, method: String, bearer: String? = nil, body: String? = nil, stream: Bool = false, progress: ((String, String?) -> Void)? = nil) async throws -> String {
        try ChatGPTSecurity.requireEndpoint(url)
        let (epoch, id): (Int, Int) = locked { nextId += 1; return (generation, nextId) }
        let task = Task<String, Error> { try await self.perform(url, method: method, bearer: bearer, body: body, stream: stream, progress: progress) }
        locked { tasks[id] = task }
        defer { locked { tasks[id] = nil } }
        do {
            let result = try await task.value
            if locked({ generation }) != epoch { throw ChatGPTFailure.message("ChatGPT request canceled.") }
            return result
        } catch let failure as ChatGPTFailure { throw failure }
        catch { throw ChatGPTFailure.message("ChatGPT network request failed or was canceled. No partial response was saved. Try again.") }
    }

    private func perform(_ url: String, method: String, bearer: String?, body: String?, stream: Bool, progress: ((String, String?) -> Void)?) async throws -> String {
        var request = URLRequest(url: URL(string: url)!)
        request.httpMethod = method
        // 스트림 유휴 제한은 JS 예산 상한(240초, "계속 기다리기" 포함)보다 짧지 않게 — 끝내는 판단은 JS가 cancel로 한다
        request.timeoutInterval = stream ? 240 : 20
        request.setValue(stream ? "text/event-stream" : "application/json", forHTTPHeaderField: "Accept")
        if let bearer { request.setValue("Bearer " + bearer, forHTTPHeaderField: "Authorization") }
        if let body {
            let form = url == ChatGPTSecurity.token || url == ChatGPTSecurity.revoke
            request.setValue(form ? "application/x-www-form-urlencoded; charset=utf-8" : "application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            request.httpBody = Data(body.utf8)
        }
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw ChatGPTFailure.message(ChatGPTProtocol.errorMessage("")) }
        if !(200..<300).contains(http.statusCode) {
            var code = http.statusCode == 401 ? "invalid_token" : ""
            if let raw = try? await readBounded(bytes, limit: 65536),
               let payload = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] {
                if let detail = payload["error"] as? [String: Any] { code = (detail["code"] as? String) ?? code }
                else if let e = payload["error"] as? String { code = e }
            }
            throw ChatGPTFailure.message(ChatGPTProtocol.errorMessage(code), reconnect: http.statusCode == 401 || code == "invalid_grant" || code == "invalid_token")
        }
        if !stream {
            let raw = try await readBounded(bytes, limit: 4 * 1024 * 1024)
            return String(decoding: raw, as: UTF8.self)
        }
        // AsyncBytes.lines는 빈 줄(SSE 이벤트 경계)을 건너뛰므로 직접 줄을 나눈다.
        var reader = ChatGPTProtocol.StreamReader()
        reader.onEvent = progress
        var line = Data()
        for try await byte in bytes {
            if byte == 0x0A {
                if line.last == 0x0D { line.removeLast() }
                if let text = try reader.feed(String(decoding: line, as: UTF8.self)) { return text }
                line.removeAll(keepingCapacity: true)
            } else {
                line.append(byte)
                if line.count > 4 * 1024 * 1024 { throw ChatGPTFailure.message("ChatGPT response exceeded the safe local size limit.") }
            }
        }
        if !line.isEmpty, let text = try reader.feed(String(decoding: line, as: UTF8.self)) { return text }
        if let text = try reader.feed("") { return text }
        try reader.finish()
    }

    private func readBounded(_ bytes: URLSession.AsyncBytes, limit: Int) async throws -> Data {
        var data = Data()
        for try await byte in bytes {
            data.append(byte)
            if data.count > limit { throw ChatGPTFailure.message("ChatGPT response exceeded the safe local size limit.") }
        }
        return data
    }
}
