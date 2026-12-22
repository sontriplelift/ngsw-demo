package com.example.chat.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.chat.entity.Message;

public interface MessageRepository extends JpaRepository<Message, Long> {
  Optional<Message> findByClientId(String clientId);

  List<Message> findTop50ByRoomIdOrderByCreatedAtDesc(String roomId);
}
