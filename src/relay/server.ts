import http from 'node:http';
import type { Duplex } from 'node:stream';

export const NOT_IMPLEMENTED_MESSAGE =
  'OpenFareScraper-Proxy does not relay traffic in this version.';

function rejectRawSocket(socket: Duplex, statusLine: string, message: string): void {
  const body = `${message}\n`;
  socket.end(
    `HTTP/1.1 ${statusLine}\r\n` +
      'Connection: close\r\n' +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      '\r\n' +
      body
  );
}

/**
 * Creates the relay listener. It forwards nothing yet: every request, CONNECT and
 * upgrade is answered with 501 and the connection is closed.
 */
export function createRelayServer(): http.Server {
  const server = http.createServer((req, res) => {
    res.writeHead(501, {
      Connection: 'close',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end(`${NOT_IMPLEMENTED_MESSAGE}\n`);
  });

  server.on('connect', (_req, socket) => {
    rejectRawSocket(socket, '501 Not Implemented', NOT_IMPLEMENTED_MESSAGE);
  });

  server.on('upgrade', (_req, socket) => {
    rejectRawSocket(socket, '501 Not Implemented', NOT_IMPLEMENTED_MESSAGE);
  });

  server.on('clientError', (_err, socket) => {
    if (socket.writable) {
      rejectRawSocket(socket, '400 Bad Request', 'Bad request.');
    } else {
      socket.destroy();
    }
  });

  return server;
}
