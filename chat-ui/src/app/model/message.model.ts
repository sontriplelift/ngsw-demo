export interface MessageResponse {
  id: number;
  content: string;
  roomId: string;
  sender: string;
  createdAt: string;
  clientId: string;
}

export interface SendMessageRequest {
  sender: string;
  content: string;
  clientId: string;
}

export interface WebSocketError {
  code: string;
  message: string;
}