package com.example.chat.dto;

import java.time.Instant;

public record MessageResponse(
  Long id,
  String content,
  String roomId,
  String sender,
  Instant createdAt,
  String clientId
) {
  
}
