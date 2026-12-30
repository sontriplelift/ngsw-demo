import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterOutlet } from '@angular/router';
import { UserService } from './core/user.service';
import { UpdateService } from './core/update.service';
import { PushService } from './core/push.service';
import { ChatService } from './core/chat.service';

@Component({
  imports: [RouterOutlet, FormsModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private userService = inject(UserService);
  protected updateService = inject(UpdateService);
  protected pushService = inject(PushService);

  // Inject ở root để WebSocket kết nối ngay khi mở app, ở mọi trang.
  // Nhờ vậy BE biết user đang online (presence) kể cả khi chưa vào phòng nào.
  private chatService = inject(ChatService);

  username = this.userService.username;
  inputUsername = '';

  async saveUsername() {
    if (!this.inputUsername.trim()) return;
    this.userService.setUsername(this.inputUsername);
    this.inputUsername = '';
    // Trình duyệt đã bật thông báo: POST lại để BE cập nhật username (upsert theo endpoint).
    // Không hỏi lại quyền, vì requestSubscription trả về subscription có sẵn.
    if (this.pushService.isSubscribed()) {
      await this.enableNotification();
    }
  }

  async enableNotification() {
    try {
      await this.pushService.enable();
    } catch (e) {
      const err = e as DOMException;
      if (err.name === 'NotAllowedError')
        alert('Bạn đã chặn thông báo, hãy mở lại trong cài đặt trình duyệt');
      else alert('Không bật được thông báo: ' + err.message);
    }
  }

  async disableNotification() {
    try {
      await this.pushService.disable();
    } catch (e) {
      const err = e as DOMException;
      alert('Không tắt được thông báo: ' + err.message);
    }
  }

}
