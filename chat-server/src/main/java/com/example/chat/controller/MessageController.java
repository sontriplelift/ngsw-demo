package com.example.chat.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.chat.dto.MessageResponse;
import com.example.chat.dto.SendMessageRequest;
import com.example.chat.service.MessageService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/rooms")
public class MessageController {

  private final MessageService messageService;

  public MessageController(
    MessageService messageService
  ) {
    this.messageService = messageService;
  }

  @GetMapping("/{roomId}/messages")
  List<MessageResponse> getRoomMessageHistory(@PathVariable String roomId) {
    return this.messageService.history(roomId);
  }
  
  @PostMapping("/{roomId}/messages")
  MessageResponse sendMessage(
    @PathVariable String roomId,
    @Valid @RequestBody SendMessageRequest req
  ) {
    return this.messageService.send(roomId, req);
  }
  
}
