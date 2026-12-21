package com.example.chat.message;

public class MessageService {
  
  public MessageDto send(String roomId, SendMessageRequest req) {
    // TODO: nếu clientId đã tồn tại -> trả về message cũ (idempotent)
    // TODO: tạo Message, set createdAt = Instant.now(), save, map sang DTO
  }

  public List<MessageDto> history(String roomId) {
    /* TODO: 50 tin gần nhất, sắp xếp tăng dần theo thời gian */
  }
}
