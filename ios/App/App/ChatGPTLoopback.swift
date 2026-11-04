import Foundation
import Network

/// 127.0.0.1 임시 포트에서 OAuth 콜백 한 번을 받는다(RFC 8252 루프백).
/// 로그인 창(ASWebAuthenticationSession)은 앱 위에 떠 있어 앱이 중단되지 않으므로 수신이 유지된다.
/// Host 헤더·경로·크기를 안드로이드 구현과 같은 규칙으로 검증한다.
final class ChatGPTLoopback: @unchecked Sendable { // 모든 상태는 queue 위에서만 바꾼다
    private let queue = DispatchQueue(label: "com.lumomate.gritset.chatgpt.loopback")
    private var listener: NWListener?
    private var waiter: CheckedContinuation<[String: String], Error>?
    private var validate: ((String) throws -> [String: String])?
    private var finished = false
    private var readyResumed = false
    private(set) var port: UInt16 = 0

    /// 리스너를 열고 배정된 포트를 돌려준다.
    func start() async throws -> UInt16 {
        let params = NWParameters.tcp
        params.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        params.acceptLocalOnly = true
        let listener = try NWListener(using: params)
        self.listener = listener
        listener.newConnectionHandler = { [weak self] connection in self?.handle(connection) }
        return try await withCheckedThrowingContinuation { (ready: CheckedContinuation<UInt16, Error>) in
            listener.stateUpdateHandler = { [weak self] state in
                guard let self else { return }
                guard !self.readyResumed else {
                    if case .failed = state { self.finish(.failure(ChatGPTFailure.message("ChatGPT sign-in listener stopped. Start a new connection."))) }
                    return
                }
                switch state {
                case .ready:
                    self.readyResumed = true
                    let p = listener.port?.rawValue ?? 0
                    self.port = p
                    ready.resume(returning: p)
                case .failed, .cancelled:
                    self.readyResumed = true
                    ready.resume(throwing: ChatGPTFailure.message("ChatGPT sign-in could not start. Try again."))
                default: break
                }
            }
            listener.start(queue: queue)
        }
    }

    /// 콜백 하나를 기다린다(최대 180초). validate가 실패하면 400으로 답하고 계속 기다린다(거절은 즉시 종료).
    func awaitCallback(_ validate: @escaping (String) throws -> [String: String]) async throws -> [String: String] {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[String: String], Error>) in
            queue.async {
                if self.finished { continuation.resume(throwing: ChatGPTFailure.message("ChatGPT operation canceled because the connection changed.")); return }
                self.waiter = continuation
                self.validate = validate
                self.queue.asyncAfter(deadline: .now() + 180) {
                    self.finish(.failure(ChatGPTFailure.message("ChatGPT sign-in timed out. Start a new connection.")))
                }
            }
        }
    }

    func cancel(_ error: Error = ChatGPTFailure.message("ChatGPT operation canceled because the connection changed.")) {
        queue.async { self.finish(.failure(error)) }
    }

    private func finish(_ result: Result<[String: String], Error>) {
        // queue 위에서만 호출
        if finished { return }
        finished = true
        listener?.cancel()
        listener = nil
        if let w = waiter { waiter = nil; w.resume(with: result) }
    }

    private func handle(_ connection: NWConnection) {
        connection.start(queue: queue)
        receiveHeader(connection, buffer: Data())
    }

    private func receiveHeader(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 4096) { [weak self] data, _, complete, error in
            guard let self else { connection.cancel(); return }
            var buffer = buffer
            if let data { buffer.append(data) }
            if buffer.count > 16384 { self.reply(connection, 400); return }
            if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
                self.process(connection, header: buffer.subdata(in: 0..<end.lowerBound))
            } else if complete || error != nil {
                connection.cancel()
            } else {
                self.receiveHeader(connection, buffer: buffer)
            }
        }
    }

    private func process(_ connection: NWConnection, header: Data) {
        let lines = String(decoding: header, as: UTF8.self).components(separatedBy: "\r\n")
        let request = lines.first?.split(separator: " ").map(String.init) ?? []
        guard request.count == 3, request[0] == "GET" else { reply(connection, 400); return }
        var host: String?
        for line in lines.dropFirst() where line.lowercased().hasPrefix("host:") {
            if host != nil { reply(connection, 400); return }
            host = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
        }
        guard host == "127.0.0.1:\(port)" else { reply(connection, 400); return }
        guard request[1].hasPrefix("/auth/callback?") else { reply(connection, 404); return }
        guard let validate, waiter != nil else { reply(connection, 400); return }
        do {
            let result = try validate(request[1])
            reply(connection, 200)
            finish(.success(result))
        } catch ChatGPTFailure.declined {
            reply(connection, 400)
            finish(.failure(ChatGPTFailure.declined))
        } catch {
            reply(connection, 400)
        }
    }

    private func reply(_ connection: NWConnection, _ status: Int) {
        let text = status == 200
            ? "GritSet 연결이 끝났어요. 이 창은 곧 닫혀요. / Connected to GritSet. This window will close."
            : "잘못된 로그인 응답이에요. GritSet으로 돌아가세요. / Invalid sign-in callback. Return to GritSet."
        let body = Data(text.utf8)
        let head = "HTTP/1.1 \(status) \(status == 200 ? "OK" : "Error")\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\nContent-Length: \(body.count)\r\n\r\n"
        connection.send(content: Data(head.utf8) + body, completion: .contentProcessed { _ in connection.cancel() })
    }
}
