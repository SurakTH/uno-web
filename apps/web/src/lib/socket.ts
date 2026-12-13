import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@uno/shared';

export type UnoSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: UnoSocket | null = null;
let currentToken: string | null = null;

export function getSocket(token: string): UnoSocket {
  if (socketInstance && currentToken === token) {
    return socketInstance;
  }
  if (socketInstance) {
    socketInstance.disconnect();
  }
  currentToken = token;
  socketInstance = io({
    auth: { token },
    transports: ['websocket', 'polling'],
  });
  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    currentToken = null;
  }
}
