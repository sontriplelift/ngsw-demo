package com.example.chat.push;

import java.security.GeneralSecurityException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PushSubscriptionService {

  private final PushSubscriptionRepository repository;
  
  public PushSubscriptionService(
    PushSubscriptionRepository repository
  ) throws GeneralSecurityException {
    this.repository = repository;
  }

  @Transactional
  public void subscribe(SubscribeRequest req) {
    PushSubscription sub = repository.findByEndpoint(req.endpoint())
      .orElseGet(() -> 
        new PushSubscription(
          req.username(), 
          req.endpoint(),
          req.keys().p256dh(), 
          req.keys().auth()
        )
      );
    sub.setUsername(req.username()); // đổi tên thì cập nhật username
    sub.setP256dh(req.keys().p256dh());
    sub.setAuth(req.keys().auth());
    repository.save(sub);
  }

  public void unsubscribe(String endpoint) {
    repository.deleteByEndpoint(endpoint);
  }
}
