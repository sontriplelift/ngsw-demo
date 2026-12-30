package com.example.chat.service;

import java.util.List;
import java.util.Optional;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.chat.dto.MessageResponse;
import com.example.chat.dto.SendMessageRequest;
import com.example.chat.entity.Message;
import com.example.chat.mapper.MessageMapper;
import com.example.chat.push.PushNotificationService;
import com.example.chat.repository.MessageRepository;

@Service
public class MessageService {

  private final MessageRepository messageRepository;
  private final MessageMapper messageMapper;
  private final SimpMessagingTemplate simpMessagingTemplate;
  private final PushNotificationService pushNotificationService;

  public MessageService(
    MessageRepository messageRepository,
    MessageMapper messageMapper,
    SimpMessagingTemplate simpMessagingTemplate,
    PushNotificationService pushNotificationService
  ) {
    this.messageRepository = messageRepository;
    this.messageMapper = messageMapper;
    this.simpMessagingTemplate = simpMessagingTemplate;
    this.pushNotificationService = pushNotificationService;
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

    MessageResponse messageResponse = messageMapper.toResponse(savedMessage);

    // Broadcast cho các Client trong room
    simpMessagingTemplate.convertAndSend(
        "/topic/rooms/" + roomId,
        messageResponse
    );

    // push cho người đang offline. @Async nên dòng này trả về ngay.
    pushNotificationService.notifyNewMessage(messageResponse);

    return messageResponse;
  }

  @Transactional(readOnly = true)
  public List<MessageResponse> history(String roomId) {
    return messageRepository.findTop50ByRoomIdOrderByCreatedAtDesc(roomId)
      .reversed()
      .stream()
      .map(messageMapper::toResponse)
      .toList();
  }
}
