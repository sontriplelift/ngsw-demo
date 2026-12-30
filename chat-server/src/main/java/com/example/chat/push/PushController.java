package com.example.chat.push;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.chat.config.VapidProperties;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/push")
public class PushController {

  private final VapidProperties vapidProperties;
  private final PushNotificationService pushNotificationService;
  private final PushSubscriptionService subscriptionService;
  private final PushSubscriptionRepository subscriptionRepository;

  public PushController(
      VapidProperties vapidProperties,
      PushNotificationService pushNotificationService,
      PushSubscriptionService subscriptionService,
      PushSubscriptionRepository subscriptionRepository
    ) {
    this.vapidProperties = vapidProperties;
    this.pushNotificationService = pushNotificationService;
    this.subscriptionService = subscriptionService;
    this.subscriptionRepository = subscriptionRepository;
  }

  @GetMapping("/public-key")
  public PublicKeyResponse publicKey() {
    return new PublicKeyResponse(vapidProperties.publicKey());
  }

  @PostMapping("/subscriptions")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void subscribe(@Valid @RequestBody SubscribeRequest req) {
    subscriptionService.subscribe(req);
  }

  @DeleteMapping("/subscriptions")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void unsubscribe(@Valid @RequestBody UnsubscribeRequest req) {
    subscriptionService.unsubscribe(req.endpoint());
  }

  // Dùng để test: giữ lại mục đích học tập
  // @PostMapping("/test/{username}")
  // @ResponseStatus(HttpStatus.NO_CONTENT)
  // public void test(@PathVariable String username) {
  //   MessageResponse fake = new MessageResponse(
  //     null, 
  //     "Push test", 
  //     "room1", 
  //     "server", 
  //     Instant.now(), 
  //     "test"
  //   );
  //   subscriptionRepository.findByUsername(username)
  //       .forEach(sub -> pushNotificationService.sendTo(sub, PushPayload.newMessage(fake)));
  // }
}
