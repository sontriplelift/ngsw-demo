package com.example.chat.push;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Component
public class PresenceTracker {

  private static final Logger log = LoggerFactory.getLogger(PresenceTracker.class);

  // sessionId -> username. Map theo session, không theo username,
  // vì một user có thể mở nhiều tab: đóng 1 tab thì chưa được coi là offline.
  private final Map<String, String> sessions = new ConcurrentHashMap<>();

  @EventListener
  public void onConnect(SessionConnectEvent event) {
    StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
    String username = accessor.getFirstNativeHeader("username"); // header do FE gửi lúc CONNECT
    if (username != null && !username.isBlank()) {
      sessions.put(accessor.getSessionId(), username);
      log.info("{} online (session {})", username, accessor.getSessionId());
    }
  }

  @EventListener
  public void onDisconnect(SessionDisconnectEvent event) {
    String username = sessions.remove(event.getSessionId());
    if (username != null) log.info("{} offline (session {})", username, event.getSessionId());
  }

  public boolean isOnline(String username) {
    return sessions.containsValue(username);
  }
}