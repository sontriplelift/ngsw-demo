import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { ChatService } from './core/chat.service';
import { MessageResponse } from './model/message.model';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private chatService = inject(ChatService);
  private destroyRef = inject(DestroyRef);

  protected readonly title = signal('ngsw-demo');

  message = signal('');
  listMessages = signal<MessageResponse[]>([]);
  errorMessage = signal('');

  ngOnInit() {
    // Lấy lịch sử tin nhắn mỗi khi ws kết nối thành công
    this.chatService.connected$
      .pipe(
        switchMap(() =>
          this.chatService.history('room1').pipe(catchError(() => of([]))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((history) => {
        this.listMessages.update((list) => this.mergeMessages(list, history));
      });

    // Lắng nghe tin nhắn mới qua WebSocket
    this.chatService.watch('room1')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((message) => {
        this.listMessages.update((list) => this.mergeMessages(list, [message]));
      });

    // Lắng nghe lỗi từ Backend
    this.chatService
      .errors()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((error) => {
        this.errorMessage.set(error.message);
      });
  }

  private mergeMessages(list: MessageResponse[], incoming: MessageResponse[]): MessageResponse[] {
    const messageMap = new Map<string, MessageResponse>();

    [...list, ...incoming].forEach((message) => {
      if (!messageMap.has(message.clientId)) {
        messageMap.set(message.clientId, message);
      }
    });

    return Array.from(messageMap.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }

  sendMessage() {
    this.errorMessage.set('');
    const content = this.message().trim();

    if (!content) return;

    this.chatService.send('room1', {
      sender: 'sonnt',
      content,
      clientId: crypto.randomUUID(),
    });

    this.message.set('');
  }

  async showNotification() {
    // Kiểm tra trình duyệt hỗ trợ
    if (!('Notification' in window)) {
      console.log('Browser không hỗ trợ Notification');
      return;
    }

    // Xin quyền notification
    const permission = await Notification.requestPermission();

    if (permission !== 'granted') {
      console.log('Chưa được cấp quyền notification');
      return;
    }

    // Lấy Service Worker registration
    const registration = await navigator.serviceWorker.ready;

    // Hiển thị notification
    await registration.showNotification('Angular Notification', {
      body: 'Đây là notification được tạo trực tiếp từ Angular!',
      icon: '/assets/icons/icon-192x192.png',
      badge: '/assets/icons/icon-192x192.png',
      tag: 'angular-test',
      data: {
        url: '/dashboard',
      },
      requireInteraction: true,
    });
  }
}
