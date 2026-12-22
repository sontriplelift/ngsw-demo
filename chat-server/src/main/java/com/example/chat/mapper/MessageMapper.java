package com.example.chat.mapper;

import org.springframework.stereotype.Component;

import com.example.chat.dto.SendMessageRequest;
import com.example.chat.dto.MessageResponse;
import com.example.chat.entity.Message;

@Component
public class MessageMapper {
  
  public Message toEntity(String roomId, SendMessageRequest req) {
    if (req == null) {
      return null;
    }

    return new Message(
      roomId,
      req.sender(),
      req.content(),
      req.clientId()
    );
  }

  public MessageResponse toResponse(Message message) {
    if (message == null) {
      return null;
    }

    return new MessageResponse(
      message.getId(),
      message.getContent(),
      message.getRoomId(),
      message.getSender(),
      message.getCreatedAt(),
      message.getClientId()
    );
  }
}
