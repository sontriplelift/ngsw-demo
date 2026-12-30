import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { UserService } from './user.service';
import { environment } from '../../environments/environment';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class PushService {
  private swPush = inject(SwPush);
  private http = inject(HttpClient);
  private userService = inject(UserService);
  private api = `${environment.apiBase}/api/push`;

  // false khi chạy ng serve (SW tắt) hoặc trình duyệt không hỗ trợ
  readonly isEnabled = this.swPush.isEnabled;

  // swPush.subscription phát ra subscription hiện tại (hoặc null) và phát lại mỗi khi đổi
  readonly subscription = toSignal(this.swPush.subscription, { initialValue: null });
  readonly isSubscribed = computed(() => this.subscription() !== null);

  async enable(): Promise<void> {
    const { publicKey } = await firstValueFrom(
      this.http.get<{ publicKey: string }>(`${this.api}/public-key`),
    );

    // Lần đầu: trình duyệt hiện hộp thoại xin quyền.
    // Đã có subscription với cùng key: trả về subscription cũ, không hỏi lại.
    const sub = await this.swPush.requestSubscription({ serverPublicKey: publicKey });

    await firstValueFrom(
      this.http.post(`${this.api}/subscriptions`, {
        username: this.userService.username(),
        ...sub.toJSON(), // { endpoint, expirationTime, keys: { p256dh, auth } }
      }),
    );
  }

  async disable(): Promise<void> {
    const sub = this.subscription();
    if (!sub) return;
    await firstValueFrom(
      this.http.delete(`${this.api}/subscriptions`, { body: { endpoint: sub.endpoint } }),
    );
    await this.swPush.unsubscribe();
  }
}
