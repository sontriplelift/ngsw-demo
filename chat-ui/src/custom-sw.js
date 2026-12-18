// Import Angular service worker
importScripts('./ngsw-worker.js');

(function () {
  'use strict';

  self.addEventListener('push', event => {
    const data = event.data.json();
    event.waitUntil(
      self.registration.showNotification(
        data.notification.title,
        data.notification.options || data.notification
      )
    );
  });

  // Thêm handler tuỳ chỉnh khi người dùng click vào notification
  self.addEventListener('notificationclick', (event) => {
    console.log('Custom notification click handler');
    console.log('Notification details:', event.notification);

    // Xử lý click notification - mở URL nếu có
    if (clients.openWindow && event.notification.data.url) {
      event.waitUntil(clients.openWindow(event.notification.data.url));
      console.log('Opening URL:', event.notification.data.url);
    }
  });

  // Thêm handler tuỳ chỉnh cho background sync
  self.addEventListener('sync', (event) => {
    console.log('Custom background sync handler');

    if (event.tag === 'background-sync') {
      event.waitUntil(doBackgroundSync());
    }
  });

  function doBackgroundSync() {
    // Viết logic background sync của bạn ở đây
    return fetch('https://example.com/api/sync')
      .then((response) => response.json())
      .then((data) => console.log('Background sync completed:', data))
      .catch((error) => console.error('Background sync failed:', error));
  }
})();