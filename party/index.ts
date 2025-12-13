import type * as Party from "partykit/server";

export default class Server implements Party.Server {
  constructor(readonly room: Party.Room) {}

  state: {
    // Seats are reserved by clientId so refresh reconnects to the same seat.
    seats: {
      white?: { clientId: string; name: string; conns: Set<string>; lastSeen: number };
      black?: { clientId: string; name: string; conns: Set<string>; lastSeen: number };
    };
    snapshot: null | { version: number; state: unknown };
  } = {
    seats: {},
    snapshot: null,
  };

  private connSeat: Record<string, "white" | "black" | "full"> = {};

  private parseIdentity(url: string) {
    const u = new URL(url);
    const cid = (u.searchParams.get("cid") || "").slice(0, 64);
    const name = (u.searchParams.get("name") || "Player").trim().slice(0, 18) || "Player";
    const intent = (u.searchParams.get("intent") || "join").toLowerCase();
    return { cid, name, intent };
  }

  private seatForClientId(clientId: string) {
    if (this.state.seats.white?.clientId === clientId) return "white";
    if (this.state.seats.black?.clientId === clientId) return "black";
    return null;
  }

  private broadcastRoster() {
    const msg = JSON.stringify({
      type: "roster",
      roomCode: this.room.id,
      white: this.state.seats.white ? { name: this.state.seats.white.name, connected: this.state.seats.white.conns.size > 0 } : null,
      black: this.state.seats.black ? { name: this.state.seats.black.name, connected: this.state.seats.black.conns.size > 0 } : null,
    });
    this.room.broadcast(msg);
  }

  private getConnIdentity(sender: Party.Connection) {
    const seat = this.connSeat[sender.id] || "full";
    const clientId =
      (seat === "white" ? this.state.seats.white?.clientId : seat === "black" ? this.state.seats.black?.clientId : undefined) || sender.id;
    const name = (seat === "white" ? this.state.seats.white?.name : seat === "black" ? this.state.seats.black?.name : undefined) || "Unknown";
    return { seat, clientId, name };
  }

  onConnect(conn: Party.Connection, ctx: Party.ConnectionContext) {
    const ident = this.parseIdentity(ctx.request.url);
    const clientId = ident.cid || conn.id; // fallback so seat assignment still works even if query is missing
    const name = ident.name;
    const intent = ident.intent;
    let seat = this.seatForClientId(clientId);

    // If a host connects, force-claim the white seat (anti-desync > anti-cheat).
    if (intent === "host") {
      // Treat "host" as starting a fresh session for this room code.
      this.state.snapshot = null;
      this.state.seats.white = { clientId, name, conns: new Set([conn.id]), lastSeen: Date.now() };
      seat = "white";
      // If this client was previously black, clear that reservation.
      if (this.state.seats.black?.clientId === clientId) {
        this.state.seats.black = undefined;
      }
    }

    if (!seat) {
      // If a seat exists but is disconnected, allow immediate takeover (anti-desync > anti-cheat).
      if (this.state.seats.white && this.state.seats.white.conns.size === 0) {
        this.state.seats.white = { clientId, name, conns: new Set([conn.id]), lastSeen: Date.now() };
        seat = "white";
      } else if (!this.state.seats.white) {
        this.state.seats.white = { clientId, name, conns: new Set([conn.id]), lastSeen: Date.now() };
        seat = "white";
      } else if (this.state.seats.black && this.state.seats.black.conns.size === 0) {
        this.state.seats.black = { clientId, name, conns: new Set([conn.id]), lastSeen: Date.now() };
        seat = "black";
      } else if (!this.state.seats.black) {
        this.state.seats.black = { clientId, name, conns: new Set([conn.id]), lastSeen: Date.now() };
        seat = "black";
      } else {
        // No spectation supported: reject extra clients.
        seat = "full";
      }
    } else {
      // Rejoin existing seat
      const s = seat === "white" ? this.state.seats.white : this.state.seats.black;
      if (s) {
        s.name = name || s.name;
        s.conns.add(conn.id);
        s.lastSeen = Date.now();
      }
    }

    this.connSeat[conn.id] = seat;

    conn.send(
      JSON.stringify({
        type: "init",
        roomCode: this.room.id,
        seat,
        white: this.state.seats.white ? { name: this.state.seats.white.name, connected: this.state.seats.white.conns.size > 0 } : null,
        black: this.state.seats.black ? { name: this.state.seats.black.name, connected: this.state.seats.black.conns.size > 0 } : null,
        snapshot: this.state.snapshot,
        error: seat === "full" ? "ROOM_FULL" : undefined,
      })
    );

    if (seat === "full") {
      try {
        conn.close(4001, "room_full");
      } catch {
        // ignore
      }
      return;
    }

    this.broadcastRoster();
  }

  onClose(conn: Party.Connection) {
    const seat = this.connSeat[conn.id];
    delete this.connSeat[conn.id];

    if (seat === "white" && this.state.seats.white) {
      this.state.seats.white.conns.delete(conn.id);
      this.state.seats.white.lastSeen = Date.now();
    }
    if (seat === "black" && this.state.seats.black) {
      this.state.seats.black.conns.delete(conn.id);
      this.state.seats.black.lastSeen = Date.now();
    }
    this.broadcastRoster();
  }

  onMessage(message: string | ArrayBuffer | ArrayBufferView, sender: Party.Connection) {
    // PartyKit may deliver text frames as string or binary depending on runtime.
    // Normalize to string so JSON parsing works reliably.
    let text = "";
    try {
      if (typeof message === "string") {
        text = message;
      } else if (message instanceof ArrayBuffer) {
        text = new TextDecoder().decode(new Uint8Array(message));
      } else {
        // ArrayBufferView
        const view = message as ArrayBufferView;
        text = new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
      }
    } catch {
      return;
    }

    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      const ident = this.getConnIdentity(sender);
      try {
        sender.send(
          JSON.stringify({
            type: "server_error",
            code: "PARSE_ERROR",
            detail: "Could not JSON.parse incoming message",
            seat: ident.seat,
            roomCode: this.room.id,
          })
        );
      } catch {
        // ignore
      }
      return;
    }
    if (!data || typeof data.type !== "string") return;

    if (data.type === "request_state") {
      sender.send(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }));
      return;
    }

    if (data.type === "snapshot") {
      const ident = this.getConnIdentity(sender);
      const baseVersion = typeof data.baseVersion === "number" ? data.baseVersion : 0;
      const currentVersion = this.state.snapshot?.version ?? 0;
      if (baseVersion !== currentVersion) {
        // Sender is stale; tell them why + return current snapshot so they resync.
        try {
          sender.send(
            JSON.stringify({
              type: "snapshot_reject",
              reason: "BASE_VERSION_MISMATCH",
              baseVersion,
              currentVersion,
              seat: ident.seat,
              roomCode: this.room.id,
            })
          );
        } catch {
          // ignore
        }
        sender.send(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }));
        return;
      }
      const nextVersion = currentVersion + 1;
      this.state.snapshot = { version: nextVersion, state: data.state };
      // Broadcast to everyone (including sender) so all clients converge on the same version.
      this.room.broadcast(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }));
      try {
        sender.send(
          JSON.stringify({
            type: "snapshot_ack",
            version: nextVersion,
            seat: ident.seat,
            roomCode: this.room.id,
          })
        );
      } catch {
        // ignore
      }
      return;
    }
  }
}

Server satisfies Party.Worker;
