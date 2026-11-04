package com.lumomate.gritset;

/** Only this controlled exception type may carry a reason to JavaScript; never wrap raw server text. */
final class ChatGPTFailure extends java.io.IOException {
    final boolean reconnect;
    ChatGPTFailure(String message) { this(message, false); }
    ChatGPTFailure(String message, boolean reconnect) { super(message); this.reconnect = reconnect; }
}
