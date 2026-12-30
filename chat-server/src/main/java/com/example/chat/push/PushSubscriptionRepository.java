package com.example.chat.push;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {
  Optional<PushSubscription> findByEndpoint(String endpoint);

  List<PushSubscription> findByUsername(String username); // dùng cho endpoint test ở 5.5

  List<PushSubscription> findByUsernameNot(String username); // mọi người trừ người gửi

  @Transactional
  void deleteByEndpoint(String endpoint); // delete-by-query cần transaction
}
