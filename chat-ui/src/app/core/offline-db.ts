import Dexie, { Table } from 'dexie';
import { MessageResponse } from '../model/message.model';

export interface MessageEntity {
  clientId: string;
  roomId: string;
  sender: string;
  content: string;
  createdAt: string;
}

export interface OutboxEntity extends MessageEntity {
  status: 'pending' | 'sending';
}

export class OfflineDatabase extends Dexie {
  messages!: Table<MessageEntity, string>;
  outbox!: Table<OutboxEntity, string>;

  constructor() {
    super('chat-offline-db');

    this.version(1).stores({
      messages: 'clientId, roomId, createdAt',
      outbox: 'clientId, roomId, createdAt'
    });
  }
}

export const offlineDb = new OfflineDatabase();