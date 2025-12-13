import type * as Party from "partykit/server";

export default class Server implements Party.Server {
  constructor(readonly room: Party.Room) {}

  state: {
    // Seats are reserved by clientId so refresh reconnects to the same seat.
    seats: {
      white?: { clientId: string; name: string; connected: boolean };
      black?: { clientId: string; name: string; connected: boolean };
    };
    spectators: Record<string, { clientId: string; name: string }>;
    snapshot: null | { version: number; state: unknown };
  } = {
    seats: {},
    spectators: {},
    snapshot: null,
  };

  private parseIdentity(url: string) {
    const u = new URL(url);
    const cid = (u.searchParams.get("cid") || "").slice(0, 64);
    const name = (u.searchParams.get("name") || "Player").trim().slice(0, 18) || "Player";
    return { cid, name };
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
      white: this.state.seats.white ? { name: this.state.seats.white.name, connected: this.state.seats.white.connected } : null,
      black: this.state.seats.black ? { name: this.state.seats.black.name, connected: this.state.seats.black.connected } : null,
      spectators: Object.keys(this.state.spectators).length,
    });
    this.room.broadcast(msg);
  }

  onConnect(conn: Party.Connection, ctx: Party.ConnectionContext) {
    const { cid, name } = this.parseIdentity(ctx.request.url);
    let seat = this.seatForClientId(cid);

    if (!seat) {
      if (!this.state.seats.white) {
        this.state.seats.white = { clientId: cid, name, connected: true };
        seat = "white";
      } else if (!this.state.seats.black) {
        this.state.seats.black = { clientId: cid, name, connected: true };
        seat = "black";
      } else {
        this.state.spectators[conn.id] = { clientId: cid, name };
        seat = "spectator";
      }
    } else {
      // Rejoin existing seat
      const s = seat === "white" ? this.state.seats.white : this.state.seats.black;
      if (s) {
        s.name = name || s.name;
        s.connected = true;
      }
    }

    conn.send(
      JSON.stringify({
        type: "init",
        roomCode: this.room.id,
        seat,
        white: this.state.seats.white ? { name: this.state.seats.white.name, connected: this.state.seats.white.connected } : null,
        black: this.state.seats.black ? { name: this.state.seats.black.name, connected: this.state.seats.black.connected } : null,
        spectators: Object.keys(this.state.spectators).length,
        snapshot: this.state.snapshot,
      })
    );

    this.broadcastRoster();
  }

  onClose(conn: Party.Connection) {
    // If this connection was a spectator, remove it.
    if (this.state.spectators[conn.id]) {
      delete this.state.spectators[conn.id];
      this.broadcastRoster();
      return;
    }
    // Mark seat disconnected (but keep reservation for reconnect).
    if (this.state.seats.white?.connected) this.state.seats.white.connected = false;
    if (this.state.seats.black?.connected) this.state.seats.black.connected = false;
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
      const version = typeof data.version === "number" ? data.version : 0;
      if (!this.state.snapshot || version > this.state.snapshot.version) {
        this.state.snapshot = { version, state: data.state };
        this.room.broadcast(JSON.stringify({ type: "snapshot", snapshot: this.state.snapshot }), [sender.id]);
      }
      return;
    }
  }
}

Server satisfies Party.Worker;
