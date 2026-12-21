package com.example.chat.message;

import java.time.Instant;

public record MessageDto(
  Long id,
  String content,
  String roomId,
  String sender,
  Instant createdAt,
  String clientId
) {
  
}
