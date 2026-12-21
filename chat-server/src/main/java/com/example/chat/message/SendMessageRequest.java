package com.example.chat.message;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendMessageRequest(
  @NotBlank(message = "Sender is required")
  String sender,

  @Size(max = 2000)
  @NotBlank(message = "Content is required")
  String content,

  @NotBlank(message = "ClientId is required")
  String clientId
) {
  
}
