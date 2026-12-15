import { useCallback, useEffect, useRef, useState } from "react";
// O pacote é o de dispositivo porque a conta do Ably usa preço por usuário
// ativo mensal e recusa o pacote antigo "ably" com o erro 40168.
import { createClient, type PubSubClient, type RealtimeChannel } from "@ably/pubsub-device";
import { toast } from "sonner";
import {
  presenceDataSchema,
  roomEventSchema,
  stateFromPresence,
  type Entry,
  type JoinedRoom,
  type PresenceData,
  type Profile,
  type Reply,
  type RoomConfig,
  type RoomRequest,
  type RoomState,
} from "./room";

export async function sendRoom(input: RoomRequest): Promise<Reply> {
  try {
    const response = await fetch("/api/sala", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return await response.json();
  } catch {
    /* offline */
  }
  return { ok: false, error: "Não foi possível conectar à sala." };
}

type FeedItem = Entry | { kind: "notice"; id: string; text: string };

export function useRoom(initial: JoinedRoom, exit: () => void) {
  const [state, setState] = useState<RoomState>({
    name: initial.room.name,
    limit: initial.room.limit,
    locked: !!initial.room.verifier,
    members: [
      {
        id: initial.id,
        nickname: initial.nickname,
        joinedAt: initial.joinedAt,
        verified: true,
        ...initial.profile,
      },
    ],
  });
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [connected, setConnected] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const clientRef = useRef<PubSubClient | null>(null);
  const dataRef = useRef<PresenceData>({
    nickname: initial.nickname,
    joinedAt: initial.joinedAt,
    room: initial.room,
    proof: initial.proof,
    ...initial.profile,
  });
  const membersRef = useRef(state.members);
  const exitedRef = useRef(false);

  const leave = useCallback(async () => {
    exitedRef.current = true;
    const channel = channelRef.current;
    const client = clientRef.current;
    channelRef.current = null;
    clientRef.current = null;
    try {
      await channel?.presence.leave();
    } catch {
      /* A conexão pode já ter caído; fechar o cliente também sai da presença. */
    }
    client?.close();
  }, []);

  useEffect(() => {
    let stopped = false;
    let firstToken = true;
    let entered = false;
    let initialized = false;
    let refreshQueued = false;
    let refreshing = false;

    const client = createClient({
      clientId: initial.id,
      authCallback: (_params, callback) => {
        if (firstToken) {
          firstToken = false;
          callback(null, initial.token);
          return;
        }
        void sendRoom({
          action: "token",
          code: initial.code,
          id: initial.id,
          secret: initial.secret,
        }).then((reply) => {
          if (reply.ok && reply.action === "token") callback(null, reply.token);
          else {
            callback(reply.ok ? "Token inválido." : reply.error, null);
            if (!reply.ok && reply.ended) {
              toast.error(reply.error);
              exit();
            }
          }
        });
      },
    });
    const channel = client.channels.get(initial.channel);
    clientRef.current = client;
    channelRef.current = channel;

    const append = (item: FeedItem) => {
      if (!stopped) setFeed((old) => [...old.slice(-299), item]);
    };
    const notice = (text: string) => append({ kind: "notice", id: crypto.randomUUID(), text });

    async function refresh(first = false) {
      if (refreshing) {
        refreshQueued = true;
        return;
      }
      refreshing = true;
      try {
        do {
          refreshQueued = false;
          const members = await channel.presence.get();
          if (stopped) return;
          const items = members.flatMap((member) => {
            const data = typeof member.data === "string" ? safeParse(member.data) : member.data;
            const parsed = presenceDataSchema.safeParse(data);
            // No cliente, verified é só a forma da prova; quem confere a
            // assinatura e decide poderes é o servidor, em cada ação.
            return parsed.success
              ? [
                  {
                    id: member.clientId,
                    data: parsed.data,
                    verified: !!parsed.data.proof,
                    legacy: !parsed.data.proof,
                  },
                ]
              : [];
          });
          const current = stateFromPresence(items);
          if (!current) continue;
          const previous = membersRef.current;
          const next = current.state;
          // Entradas simultâneas podem passar da conferência do servidor.
          // Quem excedeu o limite, ou criou sobre um código já ocupado, sai.
          const ownIndex = next.members.findIndex((m) => m.id === initial.id);
          const excess =
            next.members.length > next.limit &&
            next.members.every((m) => m.id === initial.id || m.joinedAt <= initial.joinedAt);
          const collision =
            first &&
            initial.created &&
            next.members.some((m) => m.id !== initial.id && m.joinedAt < initial.joinedAt);
          if (excess || collision) {
            toast.error(
              excess
                ? "A sala está cheia."
                : "Esse código acabou de ser ocupado. Crie a sala novamente.",
            );
            exitedRef.current = true;
            void channel.presence.leave().catch(() => undefined);
            client.close();
            exit();
            return;
          }
          if (!first) {
            for (const member of next.members)
              if (member.id !== initial.id && !previous.some((m) => m.id === member.id))
                notice(member.nickname + " entrou.");
            for (const member of previous)
              if (member.id !== initial.id && !next.members.some((m) => m.id === member.id))
                notice(member.nickname + " saiu.");
            if (
              previous[0] &&
              next.members[0] &&
              previous[0].id !== next.members[0].id &&
              previous.some((m) => m.id === next.members[0]!.id)
            )
              notice(next.members[0].nickname + " assumiu como mestre.");
          }
          membersRef.current = next.members;
          if (first) initialized = true;
          // A configuração exibida vem do servidor, na entrada e nos eventos
          // de configuração dele, nunca da cópia declarada na presença de
          // outro participante.
          setState({
            ...next,
            name: dataRef.current.room.name,
            limit: dataRef.current.room.limit,
            locked: !!dataRef.current.room.verifier,
          });
        } while (refreshQueued && !stopped);
      } catch {
        /* A próxima mudança de presença ou reconexão reconcilia a lista. */
      } finally {
        refreshing = false;
      }
    }

    async function start() {
      try {
        await channel.subscribe("room", (message) => {
          if (stopped) return;
          const raw = typeof message.data === "string" ? safeParse(message.data) : message.data;
          const parsed = roomEventSchema.safeParse(raw);
          if (!parsed.success) return;
          const event = parsed.data;
          if (event.kind === "roll") {
            // Rolagens válidas são publicadas pelo servidor, nunca por clientes.
            if (message.clientId === "grimorio-server") append(event);
            return;
          }
          if (event.kind === "chat") {
            const member = membersRef.current.find((m) => m.id === event.sender);
            if (message.clientId === event.sender && member)
              append({ ...event, nickname: member.nickname, character: member.characters[0]! });
            return;
          }
          if (event.kind === "kick") {
            // Expulsão válida é publicada pelo servidor, depois de conferir
            // que quem pediu é o mestre de verdade.
            if (event.target === initial.id && message.clientId === "grimorio-server") {
              toast.error("Você foi removido da sala.");
              exitedRef.current = true;
              void channel.presence.leave().catch(() => undefined);
              client.close();
              exit();
            }
            return;
          }
          // config: nome, senha e limite só mudam pelo servidor, a pedido do
          // mestre de verdade; evento de cliente é ignorado.
          if (message.clientId !== "grimorio-server") return;
          const passwordChanged = dataRef.current.room.verifier !== event.room.verifier;
          const nameChanged = dataRef.current.room.name !== event.room.name;
          const changed =
            passwordChanged || nameChanged || dataRef.current.room.limit !== event.room.limit;
          dataRef.current = { ...dataRef.current, room: event.room };
          setState((old) => ({
            ...old,
            name: event.room.name,
            limit: event.room.limit,
            locked: !!event.room.verifier,
          }));
          if (passwordChanged)
            notice(event.room.verifier ? "Senha atualizada." : "Senha removida.");
          if (nameChanged) notice("Nome da sala atualizado.");
          if (changed && entered)
            void channel.presence.update(dataRef.current).catch(() => undefined);
        });
        await channel.presence.subscribe(() => {
          if (initialized) void refresh();
        });
        await channel.presence.enter(dataRef.current);
        entered = true;
        await refresh(true);
        if (!stopped) setConnected(true);
      } catch {
        if (!stopped) toast.error("Não foi possível conectar à sala.");
      }
    }

    const onConnected = () => {
      if (!stopped && entered) setConnected(true);
    };
    const onDisconnected = () => {
      if (!stopped) setConnected(false);
    };
    client.connection.on("connected", onConnected);
    client.connection.on("disconnected", onDisconnected);
    client.connection.on("suspended", onDisconnected);
    client.connection.on("failed", onDisconnected);
    void start();

    return () => {
      stopped = true;
      client.connection.off("connected", onConnected);
      client.connection.off("disconnected", onDisconnected);
      client.connection.off("suspended", onDisconnected);
      client.connection.off("failed", onDisconnected);
      if (!exitedRef.current) {
        void channel.presence.leave().catch(() => undefined);
      }
      client.close();
      if (clientRef.current === client) clientRef.current = null;
      if (channelRef.current === channel) channelRef.current = null;
    };
  }, [initial, exit]);

  const chat = useCallback(
    async (text: string) => {
      const channel = channelRef.current;
      if (!channel) return false;
      const entry: Entry = {
        id: crypto.randomUUID(),
        sender: initial.id,
        nickname: dataRef.current.nickname,
        character: dataRef.current.characters[0]!,
        kind: "chat",
        at: Date.now(),
        text: text.trim(),
      };
      try {
        await channel.publish("room", entry);
        return true;
      } catch {
        toast.error("Não foi possível enviar a mensagem.");
        return false;
      }
    },
    [initial.id],
  );

  const updateProfile = useCallback(async (profile: Profile) => {
    const channel = channelRef.current;
    if (!channel) return false;
    const next = { ...dataRef.current, ...profile };
    try {
      await channel.presence.update(next);
      dataRef.current = next;
      return true;
    } catch {
      toast.error("Não foi possível atualizar os personagens na sala.");
      return false;
    }
  }, []);

  const applyRoom = useCallback(async (room: RoomConfig) => {
    dataRef.current = { ...dataRef.current, room };
    setState((old) => ({
      ...old,
      name: room.name,
      limit: room.limit,
      locked: !!room.verifier,
    }));
    await channelRef.current?.presence.update(dataRef.current).catch(() => undefined);
  }, []);

  const kick = useCallback(
    async (target: string) => {
      const reply = await sendRoom({
        action: "kick",
        code: initial.code,
        id: initial.id,
        secret: initial.secret,
        target,
      });
      if (!reply.ok) {
        toast.error(reply.error);
        if (reply.ended) exit();
        return false;
      }
      return reply.action === "kick";
    },
    [initial.code, initial.id, initial.secret, exit],
  );

  const changeConfig = useCallback(
    async (patch: { roomName?: string; password?: string }) => {
      const reply = await sendRoom({
        action: "config",
        code: initial.code,
        id: initial.id,
        secret: initial.secret,
        roomName: patch.roomName ?? dataRef.current.room.name,
        limit: dataRef.current.room.limit,
        ...(patch.password === undefined ? {} : { password: patch.password }),
      });
      if (!reply.ok) {
        toast.error(reply.error);
        if (reply.ended) exit();
        return false;
      }
      if (reply.action !== "config") return false;
      await applyRoom(reply.room);
      return true;
    },
    [initial.code, initial.id, initial.secret, exit, applyRoom],
  );

  const changePassword = useCallback(
    (password: string) => changeConfig({ password }),
    [changeConfig],
  );

  const renameRoom = useCallback(
    (name: string) => changeConfig({ roomName: name.trim().slice(0, 48) }),
    [changeConfig],
  );

  return { state, feed, connected, chat, updateProfile, kick, changePassword, renameRoom, leave };
}

function safeParse(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
