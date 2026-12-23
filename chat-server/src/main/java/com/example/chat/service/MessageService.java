package com.example.chat.service;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.chat.dto.MessageResponse;
import com.example.chat.dto.SendMessageRequest;
import com.example.chat.entity.Message;
import com.example.chat.mapper.MessageMapper;
import com.example.chat.repository.MessageRepository;

@Service
public class MessageService {

  private final MessageRepository messageRepository;
  private final MessageMapper messageMapper;

  public MessageService(
    MessageRepository messageRepository,
    MessageMapper messageMapper
  ) {
    this.messageRepository = messageRepository;
    this.messageMapper = messageMapper;
  }

  @Transactional
  public MessageResponse send(String roomId, SendMessageRequest req) {
    // Nếu clientId đã tồn tại -> trả về message cũ (idempotent)
    Optional<Message> optionalMessage = messageRepository.findByClientId(req.clientId());
    if(optionalMessage.isPresent()) {
      Message message = optionalMessage.get();
      return messageMapper.toResponse(message);
    }

    // Tạo Message, save, map sang DTO
    Message savedMessage = messageRepository.save(messageMapper.toEntity(roomId, req));
    return messageMapper.toResponse(savedMessage);
  }

  @Transactional(readonly = true)
  public List<MessageResponse> history(String roomId) {
    return messageRepository.findTop50ByRoomIdOrderByCreatedAtDesc(roomId)
      .reversed()
      .stream()
      .map(messageMapper::toResponse)
      .toList();
  }
}
