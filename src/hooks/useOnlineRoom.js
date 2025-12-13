import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PartySocket from 'partysocket';

function normalizeHost(host) {
  if (!host) return '';
  try {
    // Allow passing full https://... URL; PartySocket wants hostname.
    if (host.startsWith('http://') || host.startsWith('https://')) {
      return new URL(host).host;
    }
    if (host.startsWith('wss://') || host.startsWith('ws://')) {
      return new URL(host).host;
    }
  } catch {
    // ignore
  }
  return host.replace(/\/+$/, '');
}

function getOrCreateClientId() {
  try {
    const existing = localStorage.getItem('eclipse.onlineClientId');
    if (existing) return existing;
    const cid = (crypto?.randomUUID?.() || `cid_${Math.random().toString(16).slice(2)}_${Date.now()}`).slice(0, 64);
    localStorage.setItem('eclipse.onlineClientId', cid);
    return cid;
  } catch {
    return `cid_${Math.random().toString(16).slice(2)}_${Date.now()}`.slice(0, 64);
  }
}

export function useOnlineRoom({ host, roomCode, playerName, intent = 'join', enabled }) {
  const normalizedHost = useMemo(() => normalizeHost(host), [host]);
  const clientIdRef = useRef(getOrCreateClientId());
  const socketRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [role, setRole] = useState({ seat: 'connecting' }); // { seat: 'white'|'black'|'full'|'connecting' }
  const [roster, setRoster] = useState({
    roomCode: null,
    white: null,
    black: null,
  });
  const [snapshot, setSnapshot] = useState(null); // { version, state }
  const [debug, setDebug] = useState({
    lastType: null,
    lastSnapshotVersion: null,

    // wire-level
    lastRecvAt: null,
    lastSentAt: null,
    lastSentType: null,
    lastSentOk: null,
    recvCount: 0,
    sentCount: 0,
    lastRawKind: null, // typeof e.data
    lastParseError: null,

    // socket lifecycle
    lastOpenAt: null,
    lastCloseAt: null,
    lastCloseCode: null,
    lastCloseReason: null,

    // server acks/rejects
    lastAckVersion: null,
    lastReject: null, // { reason, baseVersion, currentVersion }
    lastServerError: null, // { code, detail }
  });

  const send = useCallback((msg) => {
    const sock = socketRef.current;
    const type = msg?.type || 'unknown';
    const ok = !!sock && sock.readyState === WebSocket.OPEN;
    if (!ok) {
      setDebug((prev) => ({
        ...prev,
        lastSentAt: Date.now(),
        lastSentType: type,
        lastSentOk: false,
      }));
      return false;
    }
    try {
      sock.send(JSON.stringify(msg));
      setDebug((prev) => ({
        ...prev,
        lastSentAt: Date.now(),
        lastSentType: type,
        lastSentOk: true,
        sentCount: (prev.sentCount || 0) + 1,
      }));
      return true;
    } catch (err) {
      setDebug((prev) => ({
        ...prev,
        lastSentAt: Date.now(),
        lastSentType: type,
        lastSentOk: false,
        lastServerError: { code: 'SEND_THROW', detail: String(err?.message || err) },
      }));
      return false;
    }
  }, []);

  const requestState = useCallback(() => {
    send({ type: 'request_state' });
  }, [send]);

  const sendSnapshot = useCallback((next) => {
    // next: { baseVersion: number, state: any }
    send({ type: 'snapshot', ...next });
  }, [send]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (!normalizedHost || !roomCode) return undefined;

    const cid = clientIdRef.current;
    const name = (playerName || '').trim().slice(0, 18);
    const role = intent === 'host' ? 'host' : 'join';

    const sock = new PartySocket({
      host: normalizedHost,
      party: 'main',
      room: roomCode,
      query: { cid, name, intent: role },
    });
    socketRef.current = sock;

    const onOpen = () => {
      setConnected(true);
      setDebug((prev) => ({
        ...prev,
        lastOpenAt: Date.now(),
        lastCloseAt: null,
        lastCloseCode: null,
        lastCloseReason: null,
      }));
    };
    const onClose = (evt) => {
      setConnected(false);
      setDebug((prev) => ({
        ...prev,
        lastCloseAt: Date.now(),
        lastCloseCode: evt?.code ?? null,
        lastCloseReason: evt?.reason ?? null,
      }));
    };
    const onMessage = (e) => {
      let data;
      try {
        data = JSON.parse(e.data);
      } catch {
        setDebug((prev) => ({
          ...prev,
          lastRawKind: typeof e.data,
          lastParseError: `JSON_PARSE_FAIL (${typeof e.data})`,
          lastRecvAt: Date.now(),
          recvCount: (prev.recvCount || 0) + 1,
        }));
        return;
      }
      if (!data || typeof data.type !== 'string') return;
      setDebug((prev) => ({
        ...prev,
        lastType: data.type,
        lastRawKind: typeof e.data,
        lastParseError: null,
        lastRecvAt: Date.now(),
        recvCount: (prev.recvCount || 0) + 1,
      }));

      if (data.type === 'init') {
        setRole({ seat: data.seat || 'connecting' });
        setRoster({
          roomCode: data.roomCode || roomCode,
          white: data.white || null,
          black: data.black || null,
        });
        if (data.snapshot) setSnapshot(data.snapshot);
      } else if (data.type === 'roster') {
        setRoster((prev) => ({
          ...prev,
          roomCode: data.roomCode || prev.roomCode || roomCode,
          white: data.white || null,
          black: data.black || null,
        }));
      } else if (data.type === 'snapshot') {
        setSnapshot(data.snapshot);
        setDebug((prev) => ({ ...prev, lastSnapshotVersion: data.snapshot?.version ?? null }));
      } else if (data.type === 'snapshot_ack') {
        setDebug((prev) => ({
          ...prev,
          lastAckVersion: data.version ?? null,
        }));
      } else if (data.type === 'snapshot_reject') {
        setDebug((prev) => ({
          ...prev,
          lastReject: {
            reason: data.reason || 'REJECTED',
            baseVersion: data.baseVersion ?? null,
            currentVersion: data.currentVersion ?? null,
          },
        }));
      } else if (data.type === 'server_error') {
        setDebug((prev) => ({
          ...prev,
          lastServerError: { code: data.code || 'ERROR', detail: data.detail || null },
        }));
      }
    };

    sock.addEventListener('open', onOpen);
    sock.addEventListener('close', onClose);
    sock.addEventListener('message', onMessage);

    return () => {
      try {
        sock.removeEventListener('open', onOpen);
        sock.removeEventListener('close', onClose);
        sock.removeEventListener('message', onMessage);
        sock.close();
      } catch {
        // ignore
      }
      socketRef.current = null;
    };
  }, [enabled, normalizedHost, roomCode, playerName, intent]);

  return {
    clientId: clientIdRef.current,
    connected,
    role,
    roster,
    snapshot,
    debug,
    sendSnapshot,
    requestState,
    send,
  };
}


