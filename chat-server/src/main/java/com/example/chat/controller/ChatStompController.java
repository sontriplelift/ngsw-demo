package com.example.chat.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.messaging.handler.annotation.support.MethodArgumentNotValidException;
import org.springframework.stereotype.Controller;

import com.example.chat.dto.SendMessageRequest;
import com.example.chat.dto.WebSocketErrorResponse;
import com.example.chat.service.MessageService;

import jakarta.validation.Valid;

@Controller
public class ChatStompController {

  private static final Logger log = LoggerFactory.getLogger(ChatStompController.class);

  private final MessageService messageService;

  public ChatStompController(MessageService messageService) {
    this.messageService = messageService;
  }

  @MessageMapping("/rooms/{roomId}/send")
  public void send(
      @DestinationVariable String roomId,
      @Payload @Valid SendMessageRequest req) {

    this.messageService.send(roomId, req);
  }

  // Xử lý lỗi validation
  @MessageExceptionHandler(MethodArgumentNotValidException.class)
  @SendToUser("/queue/errors")
  public WebSocketErrorResponse handleValidation(MethodArgumentNotValidException ex) {

    String message = ex.getBindingResult()
        .getFieldErrors()
        .stream()
        .map(error -> error.getField() + ": " + error.getDefaultMessage())
        .findFirst()
        .orElse("Dữ liệu không hợp lệ");

    return new WebSocketErrorResponse(
        "VALIDATION_ERROR",
        message); 
  }

  // Xử lý các exception khác
  @MessageExceptionHandler
  @SendToUser("/queue/errors")
  public WebSocketErrorResponse handleOther(Exception ex) {

    log.error("Error while processing STOMP message", ex);

    return new WebSocketErrorResponse(
        "MESSAGE_ERROR",
        "Đã xảy ra lỗi hệ thống");
  }
}