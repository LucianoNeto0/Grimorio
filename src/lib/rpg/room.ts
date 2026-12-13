import { z } from "zod";
import { DICE, fmtMod } from "./dice";

const name = z.string().trim().min(1).max(48);
const profile = z.object({
  characters: z.array(name).min(1).max(5),
  avatar: z
    .string()
    .max(2200)
    .regex(/^(?:data:image\/jpeg;base64,[A-Za-z0-9+/=]+)?$/),
});
const password = z.string().max(64);
const code = z.string().regex(/^[A-Z2-9]{6}$/);
const enter = { nickname: name, password, profile };
const roll = z.object({
  sides: z.number().refine((n) => DICE.some((d) => d === n)),
  count: z.int().min(1).max(30),
  mod: z.int().min(-9999).max(9999),
  mode: z.enum(["normal", "adv", "dis"]),
  test: z.string().trim().min(1).max(100).optional(),
});

export const DEFAULT_ROOM_NAME = "Mesa da aventura";

export const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    ...enter,
    limit: z.int().min(1).max(15),
    roomName: z.string().trim().max(48).optional(),
  }),
  z.object({ action: z.literal("join"), ...enter, code, acceptDuplicate: z.boolean() }),
  z.object({ action: z.literal("token"), code, id: z.uuid() }),
  z.object({ action: z.literal("password"), code, id: z.uuid(), password }),
  z.object({ action: z.literal("roll"), code, id: z.uuid(), character: name.optional(), roll }),
]);
export type RoomRequest = z.infer<typeof requestSchema>;
export type Profile = z.infer<typeof profile>;
export type Roll = z.infer<typeof roll>;

export const roomConfigSchema = z.object({
  // Nome da sala escolhido pelo mestre. O padrão vazio mantém compatibilidade
  // com presenças antigas, de antes do nome existir; a tela mostra um nome
  // padrão bonito quando está vazio.
  name: z.string().trim().max(48).default(""),
  limit: z.int().min(1).max(15),
  // Verificador scrypt da senha, ou vazio quando a sala não tem senha. Ele viaja
  // na presença do Ably como barreira leve; nunca é a senha em texto puro.
  verifier: z.string().max(512),
});
export type RoomConfig = z.infer<typeof roomConfigSchema>;

export const presenceDataSchema = profile.extend({
  nickname: name,
  joinedAt: z.number().int().nonnegative(),
  room: roomConfigSchema,
});
export type PresenceData = z.infer<typeof presenceDataSchema>;
export type Member = Profile & { id: string; nickname: string; joinedAt: number };
export type RoomState = { members: Member[]; name: string; limit: number; locked: boolean };
export type JoinedRoom = {
  code: string;
  id: string;
  channel: string;
  token: string;
  nickname: string;
  profile: Profile;
  joinedAt: number;
  created: boolean;
  room: RoomConfig;
};

export type Reply =
  | { ok: false; error: string; duplicate?: boolean; ended?: boolean }
  | { ok: true; action: "create" | "join"; joined: JoinedRoom }
  | { ok: true; action: "token"; token: string }
  | { ok: true; action: "password"; verifier: string }
  | { ok: true; action: "roll" };

export function resolveRoll(input: Roll, die: (sides: number) => number) {
  const { mode, sides, mod } = input;
  const count = mode === "normal" ? input.count : 2;
  const dice = Array.from({ length: count }, () => die(sides));
  const kept =
    mode === "adv"
      ? Math.max(...dice)
      : mode === "dis"
        ? Math.min(...dice)
        : dice.reduce((a, b) => a + b, 0);
  const label = mode === "normal" ? "" : mode === "adv" ? "Vantagem · " : "Desvantagem · ";
  const text =
    label +
    count +
    "d" +
    sides +
    " [" +
    dice.join(", ") +
    "]" +
    (mode === "normal" ? "" : " → " + kept) +
    fmtMod(mod);
  return {
    ...input,
    count,
    dice,
    kept,
    total: kept + mod,
    text,
    critical: (count === 1 || mode !== "normal") && kept === sides,
  };
}

const entryBase = {
  id: z.uuid(),
  sender: z.uuid(),
  nickname: name,
  character: name,
  at: z.number().int().nonnegative().optional(),
};
export const entrySchema = z.discriminatedUnion("kind", [
  z.object({ ...entryBase, kind: z.literal("chat"), text: z.string().trim().min(1).max(500) }),
  z.object({
    ...entryBase,
    kind: z.literal("roll"),
    result: z.object({
      sides: z.number(),
      count: z.int().min(1).max(30),
      mod: z.int().min(-9999).max(9999),
      mode: z.enum(["normal", "adv", "dis"]),
      test: z.string().max(100).optional(),
      dice: z.array(z.int().min(1)).min(1).max(30),
      kept: z.int(),
      total: z.int(),
      text: z.string().max(500),
      critical: z.boolean(),
    }),
  }),
]);
export type Entry = z.infer<typeof entrySchema>;

export const roomEventSchema = z.discriminatedUnion("kind", [
  entrySchema.options[0],
  entrySchema.options[1],
  z.object({ kind: z.literal("kick"), id: z.uuid(), target: z.uuid() }),
  z.object({ kind: z.literal("config"), id: z.uuid(), room: roomConfigSchema }),
]);
export type RoomEvent = z.infer<typeof roomEventSchema>;

export type PresenceItem = { id: string; data: PresenceData };

// A presença do Ably é a única fonte de participantes e da configuração da
// sala. A ordem de entrada define o mestre; a configuração válida é a cópia
// carregada pelo participante mais antigo.
export function stateFromPresence(items: PresenceItem[]): {
  state: RoomState;
  config: RoomConfig;
} | null {
  const byId = new Map<string, PresenceItem>();
  for (const item of items) {
    const previous = byId.get(item.id);
    if (!previous || item.data.joinedAt < previous.data.joinedAt) byId.set(item.id, item);
  }
  const ordered = [...byId.values()].sort(
    (a, b) => a.data.joinedAt - b.data.joinedAt || a.id.localeCompare(b.id),
  );
  const first = ordered[0];
  if (!first) return null;
  const config = first.data.room;
  return {
    config,
    state: {
      name: config.name,
      limit: config.limit,
      locked: !!config.verifier,
      members: ordered.map(({ id, data }) => ({
        id,
        nickname: data.nickname,
        characters: data.characters,
        avatar: data.avatar,
        joinedAt: data.joinedAt,
      })),
    },
  };
}
