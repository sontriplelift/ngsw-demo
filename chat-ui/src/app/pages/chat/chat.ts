import { DatePipe } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RxStompState } from '@stomp/rx-stomp';
import {
  catchError,
  concatMap,
  firstValueFrom,
  from,
  fromEvent,
  map,
  merge,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { ChatService } from '../../core/chat.service';
import { UserService } from '../../core/user.service';
import { MessageResponse } from '../../model/message.model';
import { OfflineStorageService } from '../../core/offline-storage.service';
import { OutboxEntity } from '../../core/offline-db';

@Component({
  imports: [FormsModule, DatePipe, RouterLink],
  selector: 'app-chat',
  styleUrl: './chat.scss',
  templateUrl: './chat.html',
})
export class Chat {
  private chatService = inject(ChatService);
  private destroyRef = inject(DestroyRef);
  protected userService = inject(UserService);
  private offlineStorage = inject(OfflineStorageService);

  // Tham chiếu đến vùng hiển thị tin nhắn
  private messageContainer = viewChild<ElementRef<HTMLDivElement>>('messageContainer');

  // Kiểm tra tin nhắn có phải của mình không
  isOwnMessage(message: MessageResponse): boolean {
    return message.sender === this.userService.username();
  }

  // route param :id từ route rooms/:id
  id = input.required<string>();

  message = signal('');
  listMessages = signal<MessageResponse[]>([]);
  errorMessage = signal('');
  isConnected = toSignal(this.chatService.state$.pipe(map((s) => s === RxStompState.OPEN)), {
    initialValue: false,
  });

  private isFlushing = false;

  constructor() {
    // toObservable(this.id)
    //   .pipe(
    //     switchMap((roomId) => {
    //       // đổi phòng: xóa ngay
    //       this.listMessages.set([]);
    //       return merge(
    //         // mỗi lần (re)connect: tải lịch sử
    //         this.chatService.connected$.pipe(
    //           switchMap(() => this.chatService.history(roomId).pipe(catchError(() => of([])))),
    //         ),
    //         // lắng nghe tin nhắn mới
    //         this.chatService.watch(roomId).pipe(map((m) => [m])),
    //       );
    //     }),
    //     // takeUntilDestroyed() không truyền DestroyRef chỉ hoạt động khi được gọi trong
    //     // Injection Context. Ví dụ constructor hoặc field initializer
    //     takeUntilDestroyed(),
    //   )
    //   .subscribe((batch) => {
    //     this.listMessages.update((list) => this.mergeMessages(list, batch));
    //   });

    toObservable(this.id)
      .pipe(
        switchMap((roomId) => {
          // đổi phòng: xóa ngay
          this.listMessages.set([]);

          // 1. Đọc dữ liệu local trước
          const localMessages$ = from(this.offlineStorage.getMessages(roomId)).pipe(
            tap((messages) => {
              this.listMessages.set(messages);
            }),

            // 2. Sau khi đọc local, bắt đầu tải lịch sử từ API
            switchMap(() =>
              merge(
                // Tải ngay lần đầu
                of(null),
                // Tải lại mỗi lần STOMP reconnect
                this.chatService.connected$,
              ).pipe(
                switchMap(() => this.chatService.history(roomId).pipe(catchError(() => of(null)))),
                // 3. Lưu dữ liệu API vào IndexedDB
                concatMap(async (messages) => {
                  if (!messages) return [];

                  await this.offlineStorage.saveMessages(messages);

                  return messages;
                }),
              ),
            ),
          );

          // 4. Lắng nghe tin nhắn mới qua WebSocket
          const realtimeMessages$ = this.chatService.watch(roomId).pipe(
            concatMap(async (message) => {
              await this.offlineStorage.saveMessage(message);

              return [message];
            }),
          );

          return merge(localMessages$, realtimeMessages$);
        }),

        // takeUntilDestroyed() không truyền DestroyRef chỉ hoạt động khi được gọi trong
        // Injection Context. Ví dụ constructor hoặc field initializer
        takeUntilDestroyed(),
      )
      .subscribe((batch) => {
        this.listMessages.update((list) => this.mergeMessages(list, batch));
      });

    // Theo dõi khi danh sách tin nhắn thay đổi
    afterRenderEffect(() => {
      this.listMessages();

      const container = this.messageContainer()?.nativeElement;

      if (!container) return;

      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      });
    });
  }

  ngOnInit() {
    // Lắng nghe lỗi từ Backend
    this.chatService
      .errors()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((error) => {
        this.errorMessage.set(error.message);
      });

    // STOMP kết nối thành công hoặc kết nối lại
    merge(
      this.chatService.connected$,

      // Trình duyệt phát hiện mạng trở lại
      fromEvent(window, 'online'),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.flushOutbox();
      });
  }

  // sendMessage() {
  //   this.errorMessage.set('');
  //   const content = this.message().trim();

  //   if (!content) return;

  //   this.chatService.send(this.id(), {
  //     sender: this.userService.username(),
  //     content,
  //     clientId: crypto.randomUUID(),
  //   });

  //   this.message.set('');
  // }

  async sendMessage(): Promise<void> {
    this.errorMessage.set('');

    const content = this.message().trim();

    if (!content) return;

    const newMessage: OutboxEntity = {
      clientId: crypto.randomUUID(),
      roomId: this.id(),
      sender: this.userService.username(),
      content,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    // 1. Lưu vào Outbox trước khi gửi
    await this.offlineStorage.addToOutbox(newMessage);

    // 2. Hiển thị ngay lên giao diện
    this.listMessages.update((messages) =>
      this.mergeMessages(messages, [
        {
          ...newMessage,
          status: 'sending',
        },
      ]),
    );

    // 3. Nếu đang connected thì publish STOMP
    if (this.isConnected()) {
      this.chatService.send(newMessage.roomId, newMessage);
    }

    // 4. Xóa nội dung trong ô nhập
    this.message.set('');
  }

  private mergeMessages(list: MessageResponse[], incoming: MessageResponse[]): MessageResponse[] {
    const messageMap = new Map<string, MessageResponse>();

    [...list, ...incoming].forEach((message) => {
      // Tin mới hơn sẽ ghi đè tin cũ nếu trùng clientId
      messageMap.set(message.clientId, message);
    });

    return Array.from(messageMap.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }

  private async flushOutbox(): Promise<void> {
    if (!this.isConnected() || this.isFlushing) return;

    this.isFlushing = true;

    try {
      const pendingMessages = await this.offlineStorage.getAllPendingMessages();

      for (const message of pendingMessages) {
        try {
          // Gửi từng tin qua REST
          const response = await firstValueFrom(this.chatService.sendViaRest(message));

          // Backend xác nhận thành công
          await this.offlineStorage.removeFromOutbox(message.clientId);

          // Lưu bản tin Backend trả về
          await this.offlineStorage.saveMessage(response);

          // Cập nhật trạng thái trên giao diện
          this.listMessages.update((messages) =>
            messages.map((item) =>
              item.clientId === message.clientId ? { ...response, status: 'sent' } : item,
            ),
          );
        } catch (error) {
          // Không xóa tin thất bại khỏi Outbox
          // Dừng để thử lại sau
          break;
        }
      }
    } finally {
      this.isFlushing = false;
    }
  }
}
