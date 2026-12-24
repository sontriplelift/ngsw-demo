import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { ChatService } from './core/chat.service';
import { MessageResponse } from './model/message.model';
import { UserService } from './core/user.service';
import { FormsModule } from '@angular/forms';

@Component({
  imports: [RouterOutlet, FormsModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private chatService = inject(ChatService);
  private destroyRef = inject(DestroyRef);
  private userService = inject(UserService);

  protected readonly title = signal('ngsw-demo');

  username = this.userService.username;
  inputUsername = '';

  saveUsername() {
    this.userService.setUsername(this.inputUsername);
    this.inputUsername = '';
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
