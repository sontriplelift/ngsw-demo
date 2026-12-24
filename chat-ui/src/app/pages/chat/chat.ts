import {
  afterRenderEffect,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { MessageResponse } from '../../model/message.model';
import { ChatService } from '../../core/chat.service';
import { UserService } from '../../core/user.service';
import { catchError, of, switchMap, tap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ElementRef, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RxStompState } from '@stomp/rx-stomp';

@Component({
  imports: [FormsModule],
  selector: 'app-chat',
  styleUrl: './chat.scss',
  templateUrl: './chat.html',
})
export class Chat {
  private chatService = inject(ChatService);
  private destroyRef = inject(DestroyRef);
  private userService = inject(UserService);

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
  isConnected = signal(false);

  constructor() {
    effect((onCleanup) => {
      const roomId = this.id();

      // Load lịch sử tin nhắn
      const historySubscription = this.chatService
        .history(roomId)
        .pipe(catchError(() => of([])))
        .subscribe((history) => {
          console.log('id changed');
          this.listMessages.set(history);
        });

      // Lắng nghe tin nhắn mới
      const watchSubscription = this.chatService.watch(roomId).subscribe((message) => {
        this.listMessages.update((list) => this.mergeMessages(list, [message]));
      });

      // Cleanup khi id thay đổi hoặc component bị destroy
      onCleanup(() => {
        historySubscription.unsubscribe();
        watchSubscription.unsubscribe();
      });
    });

    // Theo dõi khi danh sách tin nhắn thay đổi
    afterRenderEffect(() => {
      this.listMessages();

      const container = this.messageContainer()?.nativeElement;

      if (!container) return;

      requestAnimationFrame(() => {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      });
    });
  }

  ngOnInit() {
    // Lấy lịch sử tin nhắn mỗi khi ws kết nối thành công
    this.chatService.connected$
      .pipe(
        tap((state) => {
          this.isConnected.set(state === RxStompState.OPEN);
        }),
        switchMap(() => this.chatService.history(this.id()).pipe(catchError(() => of([])))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((history) => {
        console.log('WebSocket connected');
        this.listMessages.update((list) => this.mergeMessages(list, history));
      });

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
