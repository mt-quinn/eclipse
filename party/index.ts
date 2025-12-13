import type * as Party from "partykit/server";

export default class Server implements Party.Server {
  constructor(readonly room: Party.Room) {}

  state: {
    // Seats are reserved by clientId so refresh reconnects to the same seat.
    seats: {
      white?: { clientId: string; name: string; conns: Set<string>; lastSeen: number };
      black?: { clientId: string; name: string; conns: Set<string>; lastSeen: number };
    };
    spectators: Record<string, { clientId: string; name: string }>;
    snapshot: null | { version: number; state: unknown };
  } = {
    seats: {},
    spectators: {},
    snapshot: null,
  };

  private connSeat: Record<string, "white" | "black" | "spectator"> = {};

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
      spectators: Object.keys(this.state.spectators).length,
    });
    this.room.broadcast(msg);
  }

  onConnect(conn: Party.Connection, ctx: Party.ConnectionContext) {
    const ident = this.parseIdentity(ctx.request.url);
    const clientId = ident.cid || conn.id; // fallback so seat assignment still works even if query is missing
    const name = ident.name;
    const intent = ident.intent;
    let seat = this.seatForClientId(clientId);

    // If a host connects, force-claim the white seat (anti-desync > anti-cheat).
    if (intent === "host") {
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
        this.state.spectators[conn.id] = { clientId, name };
        seat = "spectator";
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
        spectators: Object.keys(this.state.spectators).length,
        snapshot: this.state.snapshot,
      })
    );

    this.broadcastRoster();
  }

  onClose(conn: Party.Connection) {
    const seat = this.connSeat[conn.id];
    delete this.connSeat[conn.id];

    if (seat === "spectator" && this.state.spectators[conn.id]) {
      delete this.state.spectators[conn.id];
      this.broadcastRoster();
      return;
    }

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

  onMessage(message: string, sender: Party.Connection) {
    let data: any;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    if (!data || typeof data.type !== "string") return;

    if (data.type === "request_state") {
      sender.send(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }));
      return;
    }

    if (data.type === "snapshot") {
      const baseVersion = typeof data.baseVersion === "number" ? data.baseVersion : 0;
      const currentVersion = this.state.snapshot?.version ?? 0;
      if (baseVersion !== currentVersion) {
        // Sender is stale; return current snapshot so they resync.
        sender.send(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }));
        return;
      }
      const nextVersion = currentVersion + 1;
      this.state.snapshot = { version: nextVersion, state: data.state };
      // Broadcast to everyone (including sender) so all clients converge on the same version.
      this.room.broadcast(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }));
      return;
    }
  }
}

Server satisfies Party.Worker;
