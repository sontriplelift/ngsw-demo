import { Injectable } from '@angular/core';
import {
  offlineDb,
  MessageEntity,
  OutboxEntity
} from './offline-db';

@Injectable({
  providedIn: 'root'
})
export class OfflineStorageService {

  // =========================
  // Messages
  // =========================

  saveMessage(message: MessageEntity) {
    return offlineDb.messages.put(message);
  }

  saveMessages(messages: MessageEntity[]) {
    return offlineDb.messages.bulkPut(messages);
  }

  getMessages(roomId: string) {
    return offlineDb.messages
      .where('roomId')
      .equals(roomId)
      .sortBy('createdAt');
  }

  // =========================
  // Outbox
  // =========================

  addToOutbox(message: OutboxEntity) {
    return offlineDb.outbox.put(message);
  }

  getOutboxMessages(roomId: string) {
    return offlineDb.outbox
      .where('roomId')
      .equals(roomId)
      .toArray();
  }

  getAllPendingMessages() {
    return offlineDb.outbox
      .orderBy('createdAt')
      .toArray();
  }

  removeFromOutbox(clientId: string) {
    return offlineDb.outbox.delete(clientId);
  }

  updateOutbox(message: OutboxEntity) {
    return offlineDb.outbox.put(message);
  }
}