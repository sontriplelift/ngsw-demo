package com.example.chat.push;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

// DTO, đúng hình dạng JSON mà trình duyệt trả về từ subscription.toJSON()
public record SubscribeRequest(
  @NotBlank String username,
  @NotBlank String endpoint,
  Long expirationTime, // trình duyệt luôn gửi field này (thường là null)
  @NotNull @Valid Keys keys
) {

  public record Keys(
    @NotBlank String p256dh, 
    @NotBlank String auth
  ) {}
}

