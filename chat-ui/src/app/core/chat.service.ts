import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { RxStomp } from '@stomp/rx-stomp';
import { environment } from '../../environments/environment';
import { map, Observable } from 'rxjs';
import { MessageResponse, SendMessageRequest, WebSocketError } from '../model/message.model';
import { OutboxEntity } from './offline-db';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private http = inject(HttpClient);
  private rxStomp = new RxStomp();
  readonly connected$ = this.rxStomp.connected$;
  readonly state$ = this.rxStomp.connectionState$;

  constructor() {
    this.rxStomp.configure({ brokerURL: environment.wsUrl, reconnectDelay: 3000 });
    this.rxStomp.activate();
  }

  history(roomId: string): Observable<MessageResponse[]> {
    return this.http.get<MessageResponse[]>(`${environment.apiBase}/api/rooms/${roomId}/messages`);
  }

  watch(roomId: string): Observable<MessageResponse> {
    return this.rxStomp
      .watch(`/topic/rooms/${roomId}`)
      .pipe(map((message) => JSON.parse(message.body) as MessageResponse));
  }

  send(roomId: string, req: SendMessageRequest): void {
    this.rxStomp.publish({
      destination: `/app/rooms/${roomId}/send`,
      body: JSON.stringify(req),
    });
  }

  errors(): Observable<WebSocketError> {
    return this.rxStomp
      .watch('/user/queue/errors')
      .pipe(map((message) => JSON.parse(message.body) as WebSocketError));
  }

  sendViaRest(message: OutboxEntity) {
    console.log(1111, environment.apiBase)
    return this.http.post<MessageResponse>(
      `${environment.apiBase}/api/rooms/${message.roomId}/messages`, 
      {
        sender: message.sender,
        content: message.content,
        clientId: message.clientId
      }
    );
  }
}
