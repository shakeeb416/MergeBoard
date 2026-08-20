import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import * as Y from 'yjs';

import type { ConnectionStatus } from '@/lib/types';

/**
 * Client side of the sync protocol that talks to the relay in server/relay.ts.
 *
 * The relay itself understands nothing about Yjs — it just forwards binary
 * frames to every other socket in the same room (see the module doc there).
 * All the actual merge logic lives here, using the same wire protocol
 * y-websocket popularized: a 1-byte message type tag (sync vs. awareness)
 * followed by a payload encoded with y-protocols.
 *
 * Because the relay is a plain broadcast (not a client/server pair), this
 * follows the "peer-to-peer" sync model from y-protocols' own docs: every
 * peer that joins immediately announces its state vector (SyncStep1) to the
 * whole room, and anyone who receives it replies with what that peer is
 * missing (SyncStep2). With more than two peers, everyone in the room sees
 * every reply, not just the asker — slightly more traffic than strictly
 * necessary, but harmless, because merging an update you already have is a
 * safe no-op under Yjs's CRDT guarantees. That idempotency is what makes it
 * fine to be a little wasteful here instead of building a smarter relay.
 */

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

const MIN_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 20000;

export interface RelayClientOptions {
  url: string;
  roomId: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  onStatusChange?: (status: ConnectionStatus) => void;
  /** Fires once for every local doc update that could not be sent
   * immediately (socket closed) — drives the "pending changes: N" badge. */
  onPendingChange?: (pendingCount: number) => void;
  onPeerCountChange?: (count: number) => void;
}

export class RelayClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private wantsConnection = false;
  private pendingCount = 0;
  private destroyed = false;

  constructor(private readonly opts: RelayClientOptions) {
    this.opts.doc.on('update', this.handleDocUpdate);
    this.opts.awareness.on('update', this.handleAwarenessUpdate);
  }

  connect(): void {
    if (this.destroyed) return;
    this.wantsConnection = true;
    if (!this.ws) this.openSocket();
  }

  /** Stop trying to reconnect (e.g. NetInfo says we're offline). Does not
   * discard local edits — they're already in the Yjs doc + SQLite. */
  disconnect(): void {
    this.wantsConnection = false;
    this.clearReconnectTimer();
    this.ws?.close();
    this.ws = null;
    this.opts.onStatusChange?.('offline');
  }

  destroy(): void {
    this.destroyed = true;
    this.disconnect();
    this.opts.doc.off('update', this.handleDocUpdate);
    this.opts.awareness.off('update', this.handleAwarenessUpdate);
  }

  private openSocket(): void {
    this.opts.onStatusChange?.('connecting');

    const joinUrl = `${this.opts.url}?room=${encodeURIComponent(this.opts.roomId)}`;
    const ws = new WebSocket(joinUrl);
    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.opts.onStatusChange?.('online');

      // Announce our state vector so every peer in the room can tell us
      // what we're missing, and hand over our own local awareness state.
      this.send(this.encodeSyncStep1());
      const localState = this.opts.awareness.getLocalState();
      if (localState !== null) {
        this.send(this.encodeAwarenessUpdate([this.opts.doc.clientID]));
      }

      // Everything we queued while offline has now been announced.
      this.pendingCount = 0;
      this.opts.onPendingChange?.(0);
    };

    ws.onmessage = (event) => this.handleMessage(event.data as ArrayBuffer);

    ws.onclose = () => {
      this.ws = null;
      this.opts.onStatusChange?.('offline');
      this.forgetRemotePeers();
      if (this.wantsConnection) this.scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };

    this.ws = ws;
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    const delay = Math.min(
      MAX_RECONNECT_DELAY_MS,
      MIN_RECONNECT_DELAY_MS * 2 ** this.reconnectAttempt,
    );
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      if (this.wantsConnection) this.openSocket();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private forgetRemotePeers(): void {
    const remoteClientIds = Array.from(this.opts.awareness.getStates().keys()).filter(
      (id) => id !== this.opts.doc.clientID,
    );
    if (remoteClientIds.length > 0) {
      awarenessProtocol.removeAwarenessStates(this.opts.awareness, remoteClientIds, this);
    }
    this.opts.onPeerCountChange?.(0);
  }

  private send(data: Uint8Array): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  private encodeSyncStep1(): Uint8Array {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(encoder, this.opts.doc);
    return encoding.toUint8Array(encoder);
  }

  private encodeAwarenessUpdate(clientIds: number[]): Uint8Array {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.opts.awareness, clientIds),
    );
    return encoding.toUint8Array(encoder);
  }

  private handleMessage(data: ArrayBuffer): void {
    const decoder = decoding.createDecoder(new Uint8Array(data));
    const messageType = decoding.readVarUint(decoder);

    switch (messageType) {
      case MESSAGE_SYNC: {
        const replyEncoder = encoding.createEncoder();
        encoding.writeVarUint(replyEncoder, MESSAGE_SYNC);
        syncProtocol.readSyncMessage(decoder, replyEncoder, this.opts.doc, this);
        // readSyncMessage only wrote a reply if the peer sent SyncStep1
        // (i.e. it needs something from us in return).
        if (encoding.length(replyEncoder) > 1) {
          this.send(encoding.toUint8Array(replyEncoder));
        }
        this.opts.onPeerCountChange?.(this.opts.awareness.getStates().size - 1);
        break;
      }
      case MESSAGE_AWARENESS: {
        awarenessProtocol.applyAwarenessUpdate(
          this.opts.awareness,
          decoding.readVarUint8Array(decoder),
          this,
        );
        this.opts.onPeerCountChange?.(this.opts.awareness.getStates().size - 1);
        break;
      }
      default:
        // Unknown message type — ignore rather than throw, so one bad frame
        // doesn't take down the whole connection.
        break;
    }
  }

  /** Bound so it can be used directly as a Y.Doc 'update' listener. */
  private handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === this) return; // came from the network — don't echo it back

    if (this.ws?.readyState === WebSocket.OPEN) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      this.send(encoding.toUint8Array(encoder));
    } else {
      this.pendingCount += 1;
      this.opts.onPendingChange?.(this.pendingCount);
    }
  };

  private handleAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this) return;
    const changedClients = added.concat(updated, removed);
    if (changedClients.length > 0) {
      this.send(this.encodeAwarenessUpdate(changedClients));
    }
  };
}
