package com.example.chat.push;

import java.util.Map;

import com.example.chat.dto.MessageResponse;

public record PushPayload(PushNotification notification) {

  public record PushNotification(
    String title, 
    String body, 
    String icon, 
    String tag, 
    Map<String, Object> data
  ) {}

  public static PushPayload newMessage(MessageResponse m) {
    String url = "/rooms/" + m.roomId();
    return new PushPayload(
      new PushNotification(
        "#" + m.roomId() + " · " + m.sender(),
        m.content(),
        "/icons/icon-192x192.png",
        "room-" + m.roomId(),  // cùng tag: notification mới thay thế cái cũ của cùng phòng
        Map.of(
          "onActionClick", 
          Map.of(
            "default",
            Map.of(
              "operation", 
              "navigateLastFocusedOrOpen", 
              "url", 
              url)
            )
          )
        )
      );
  }
}
