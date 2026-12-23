package com.example.chat.controller;

import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import com.example.chat.dto.SendMessageRequest;
import com.example.chat.dto.WebSocketErrorResponse;
import com.example.chat.service.MessageService;

import jakarta.validation.Valid;

@Controller
public class ChatStompController {

  private final MessageService messageService;

  public ChatStompController(
      MessageService messageService) {
    this.messageService = messageService;
  }

  @MessageMapping("/rooms/{roomId}/send")
  public void send(
      @DestinationVariable String roomId,
      @Payload @Valid SendMessageRequest req) {
    this.messageService.send(roomId, req);
  }

  @MessageExceptionHandler
  @SendToUser("/queue/errors")
  public WebSocketErrorResponse handleException(Exception ex) {
    return new WebSocketErrorResponse(
        "MESSAGE_ERROR",
        "Không thể gửi tin nhắn: dữ liệu không hợp lệ");
  }
}
