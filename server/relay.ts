/**
 * The relay server.
 *
 * This is the ONLY piece of MergeBoard that runs somewhere other than the
 * two (or more) phones drawing on the board — and deliberately, it is not
 * a "backend" in any meaningful sense. It holds no board state, runs no
 * merge logic, and understands nothing about Yjs. Its entire job is: when
 * a client sends a binary frame, forward that frame to every other client
 * currently connected to the same room.
 *
 * That's it. All the CRDT sync intelligence — deciding what each peer is
 * missing, merging concurrent edits, resolving field-level conflicts —
 * happens client-side in lib/relay-client.ts using Yjs and y-protocols.
 * The moment this file starts inspecting or reacting to *what* is inside a
 * frame instead of just forwarding it, it has stopped being a relay and
 * turned into a fragile, stateful server-side conflict resolver — which is
 * exactly the failure mode the whole architecture exists to avoid. Keep it
 * dumb.
 *
 * Run standalone: `npm run relay` (see package.json), or deploy this file
 * by itself to a small always-on host (Fly.io, Railway, a $5 VPS). It does
 * not need to be deployed alongside the Expo app.
 *
 * `createRelayServer` is exported (rather than only having a top-level
 * side effect) so tests/sync.test.ts can spin one up in-process and drive
 * real WebSocket clients against it — see that file for the end-to-end
 * proof that two offline-diverged docs actually converge through this
 * relay, which is the whole point of the project.
 */
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';

import { WebSocket, WebSocketServer } from 'ws';

export interface RelayServer {
  httpServer: Server;
  wss: WebSocketServer;
  port: number;
  close: () => Promise<void>;
}

/** Every room is just a set of open sockets. Nothing else is tracked. */
function roomIdFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const { searchParams } = new URL(url, 'http://relay.local');
  const room = searchParams.get('room');
  return room && room.length > 0 ? room : null;
}

export function createRelayServer(port = 0): Promise<RelayServer> {
  const rooms = new Map<string, Set<WebSocket>>();

  function joinRoom(roomId: string, socket: WebSocket): Set<WebSocket> {
    let members = rooms.get(roomId);
    if (!members) {
      members = new Set();
      rooms.set(roomId, members);
    }
    members.add(socket);
    return members;
  }

  function leaveRoom(roomId: string, socket: WebSocket): void {
    const members = rooms.get(roomId);
    if (!members) return;
    members.delete(socket);
    if (members.size === 0) rooms.delete(roomId);
  }

  function broadcast(roomId: string, sender: WebSocket, data: Buffer): void {
    const members = rooms.get(roomId);
    if (!members) return;
    for (const member of members) {
      if (member !== sender && member.readyState === WebSocket.OPEN) {
        member.send(data);
      }
    }
  }

  // A plain HTTP server underneath the WebSocket upgrade gives hosting
  // platforms (Fly.io, Railway, etc.) something to point health checks at.
  const httpServer = createServer((req, res) => {
    if (req.url === '/healthz') {
      const roomStats = Array.from(rooms.entries()).map(([id, members]) => ({
        room: id,
        peers: members.size,
      }));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', rooms: roomStats }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on('connection', (socket, request) => {
    const roomId = roomIdFromUrl(request.url);
    if (!roomId) {
      socket.close(4000, 'missing ?room=');
      return;
    }

    const members = joinRoom(roomId, socket);
    console.warn(`[relay] peer joined room "${roomId}" (${members.size} online)`);

    socket.on('message', (data, isBinary) => {
      if (!isBinary) return; // ignore stray text frames; the protocol is binary-only
      broadcast(roomId, socket, data as Buffer);
    });

    socket.on('close', () => {
      leaveRoom(roomId, socket);
      console.warn(`[relay] peer left room "${roomId}"`);
    });

    socket.on('error', (err) => {
      console.error(`[relay] socket error in room "${roomId}":`, err.message);
    });
  });

  return new Promise((resolve) => {
    httpServer.listen(port, () => {
      const address = httpServer.address();
      const boundPort = typeof address === 'object' && address ? address.port : port;
      console.warn(`[relay] listening on :${boundPort} (health check at /healthz)`);
      resolve({
        httpServer,
        wss,
        port: boundPort,
        close: () =>
          new Promise<void>((res) => {
            wss.close(() => httpServer.close(() => res()));
          }),
      });
    });
  });
}

// CLI entry point — `npm run relay`. Guarded so importing this module from
// a test doesn't also start listening on the configured port.
//
// This has to go through fileURLToPath rather than a naive
// `file://${process.argv[1]}` string build: on Windows, import.meta.url is a
// proper file:// URL (`file:///C:/Users/.../relay.ts`, forward slashes,
// percent-encoded), while process.argv[1] is a native OS path
// (`C:\Users\...\relay.ts`, backslashes). Comparing those directly as
// strings never matches on Windows, so this guard silently evaluated to
// false and `npm run relay` exited immediately without ever calling
// createRelayServer — no error, no "listening" log, nothing. Converting
// both sides to the same native-path representation makes the comparison
// platform-agnostic.
const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMainModule) {
  void createRelayServer(Number(process.env.RELAY_PORT ?? 4444));
}