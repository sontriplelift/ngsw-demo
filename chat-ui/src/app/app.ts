import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('ngsw-demo');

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
      url: '/dashboard'
    },
    requireInteraction: true
  });
}
}
