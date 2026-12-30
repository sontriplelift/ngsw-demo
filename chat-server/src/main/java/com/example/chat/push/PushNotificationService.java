package com.example.chat.push;

import java.security.GeneralSecurityException;
import java.security.Security;

import org.apache.http.HttpResponse;
import org.apache.http.util.EntityUtils;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import com.example.chat.config.VapidProperties;
import com.example.chat.dto.MessageResponse;

import nl.martijndwars.webpush.Encoding;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.Subscription;
import tools.jackson.databind.json.JsonMapper;

@Service
public class PushNotificationService {

  private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

  // đăng ký BouncyCastle một lần, trước khi tạo PushService
  static {
    if (Security.getProvider("BC") == null) {
      Security.addProvider(new BouncyCastleProvider());
    }
  }

  private final PushService pushService;
  private final PushSubscriptionRepository repository;
  private final JsonMapper jsonMapper;
  private final PresenceTracker presenceTracker;
  
  public PushNotificationService(
    VapidProperties vapid, 
    PushSubscriptionRepository repository,
    JsonMapper jsonMapper,
    PresenceTracker presenceTracker
  ) throws GeneralSecurityException {
    this.pushService = 
      new PushService(
        vapid.publicKey(), 
        vapid.privateKey(), 
        vapid.subject()
      );
    this.repository = repository;
    this.jsonMapper = jsonMapper;
    this.presenceTracker = presenceTracker;
  }

  // chạy trên thread khác, không làm chậm việc gửi chat
  @Async
  public void notifyNewMessage(MessageResponse message) {
    log.info("notifyNewMessage chạy trên thread {}", Thread.currentThread().getName());
    PushPayload payload = PushPayload.newMessage(message);
    repository.findByUsernameNot(message.sender()).stream()
        .filter(sub -> !presenceTracker.isOnline(sub.getUsername())) // đang online thì đã nhận qua WebSocket
        .forEach(sub -> sendTo(sub, payload));
  }

  public void sendTo(PushSubscription sub, PushPayload payload) {
    try {
      Subscription target = new Subscription(
        sub.getEndpoint(),
        new Subscription.Keys(
          sub.getP256dh(), 
          sub.getAuth()
        )
      );
      Notification notification = new Notification(
        target, 
        jsonMapper.writeValueAsString(payload)
      );

      HttpResponse res = pushService.send(notification, Encoding.AES128GCM);
      int status = res.getStatusLine().getStatusCode();

      if (status == 404 || status == 410) { // subscription đã chết
        repository.delete(sub);
        log.info("Xoá subscription hết hạn của {}", sub.getUsername());
      } else if (status >= 400) {
        log.warn("Push lỗi {} cho {}: {}", status, sub.getUsername(), EntityUtils.toString(res.getEntity()));
      }
    } catch (Exception e) {
      log.error("Không gửi được push cho {}", sub.getUsername(), e);
    }
  }

}
