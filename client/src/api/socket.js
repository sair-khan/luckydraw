import { io } from 'socket.io-client';

const URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.PROD ? 'https://luckydraw-inky-omega.vercel.app' : 'http://localhost:5000');

let socket = null;

/** One shared socket. The JWT is read at (re)connect time so login/logout take effect. */
export function getSocket() {
  if (!socket) {
    socket = io(URL, {
      auth: (cb) => cb({ token: localStorage.getItem('ld_token') }),
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

/** Call after login/logout so the server sees the new identity. */
export function resetSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
