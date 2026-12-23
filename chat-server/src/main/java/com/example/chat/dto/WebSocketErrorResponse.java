package com.example.chat.dto;

public record WebSocketErrorResponse(
    String code,
    String message
) {}