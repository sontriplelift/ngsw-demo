import { DatePipe } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RxStompState } from '@stomp/rx-stomp';
import { catchError, map, merge, of, switchMap } from 'rxjs';
import { ChatService } from '../../core/chat.service';
import { UserService } from '../../core/user.service';
import { MessageResponse } from '../../model/message.model';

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
  isConnected = toSignal(
    this.chatService.state$.pipe(map(s => s === RxStompState.OPEN)),
    { initialValue: false },
  );

  constructor() {
    toObservable(this.id).pipe(
      switchMap((roomId) => {
        // đổi phòng: xóa ngay
        this.listMessages.set([]);
        return merge(
          // mỗi lần (re)connect: tải lịch sử
          this.chatService.connected$.pipe(
            switchMap(() => this.chatService.history(roomId).pipe(catchError(() => of([])))),
          ),
          // lắng nghe tin nhắn mới
          this.chatService.watch(roomId).pipe(
            map(m => [m])
          )
        );
      }),
      // takeUntilDestroyed() không truyền DestroyRef chỉ hoạt động khi được gọi trong 
      // Injection Context. Ví dụ constructor hoặc field initializer
      takeUntilDestroyed()
    ).subscribe(batch => {
      this.listMessages.update(list => this.mergeMessages(list, batch));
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
  }

  sendMessage() {
    this.errorMessage.set('');
    const content = this.message().trim();

    if (!content) return;

    this.chatService.send(this.id(), {
      sender: this.userService.username(),
      content,
      clientId: crypto.randomUUID(),
    });

    this.message.set('');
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
}
