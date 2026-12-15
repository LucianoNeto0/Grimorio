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
// Segredo de sessão do participante, gerado pelo servidor na entrada e
// conhecido só por aquele cliente. A presença carrega apenas o hash dele,
// dentro da prova assinada, nunca o segredo.
const secret = z.string().min(20).max(128);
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
  z.object({ action: z.literal("token"), code, id: z.uuid(), secret }),
  z.object({ action: z.literal("kick"), code, id: z.uuid(), secret, target: z.uuid() }),
  z.object({
    action: z.literal("config"),
    code,
    id: z.uuid(),
    secret,
    roomName: z.string().trim().max(48),
    limit: z.int().min(1).max(15),
    // Ausente mantém a senha atual; texto troca a senha e vazio remove.
    password: password.optional(),
  }),
  z.object({
    action: z.literal("roll"),
    code,
    id: z.uuid(),
    secret,
    character: name.optional(),
    roll,
  }),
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

// Prova de identidade emitida pelo servidor na entrada: hash do segredo de
// sessão e assinatura HMAC sobre código, id, joinedAt e hash. Quem altera o
// joinedAt ou copia a prova de outro invalida a assinatura, e o servidor
// ignora essa presença para ordem, mestre e configuração. Presenças antigas,
// sem prova, continuam válidas como participante comum sem poderes.
export const identityProofSchema = z.object({
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  sig: z.string().min(20).max(128),
});
export type IdentityProof = z.infer<typeof identityProofSchema>;

export const presenceDataSchema = profile.extend({
  nickname: name,
  joinedAt: z.number().int().nonnegative(),
  room: roomConfigSchema,
  proof: identityProofSchema.optional(),
});
export type PresenceData = z.infer<typeof presenceDataSchema>;
export type Member = Profile & {
  id: string;
  nickname: string;
  joinedAt: number;
  // Verdadeiro quando a presença carrega prova de identidade. No servidor a
  // assinatura é conferida de verdade; no cliente é só a forma da prova, e os
  // poderes continuam decididos pelo servidor em cada ação.
  verified: boolean;
};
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
  secret: string;
  proof: IdentityProof;
};

export type Reply =
  | { ok: false; error: string; duplicate?: boolean; ended?: boolean }
  | { ok: true; action: "create" | "join"; joined: JoinedRoom }
  | { ok: true; action: "token"; token: string }
  | { ok: true; action: "kick" }
  | { ok: true; action: "config"; room: RoomConfig }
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

export type PresenceItem = {
  id: string;
  data: PresenceData;
  verified?: boolean;
  // Presença de cliente antigo, sem prova nenhuma. Diferente de prova
  // adulterada: a sala antiga continua valendo pela configuração dela até o
  // mestre antigo sair, e ninguém novo toma o controle no meio do caminho.
  legacy?: boolean;
};

// A presença do Ably é a única fonte de participantes e da configuração da
// sala. A ordem de entrada define o mestre, mas só entre presenças com prova
// de identidade válida: quem não tem prova, ou adulterou o joinedAt e
// invalidou a assinatura, entra depois de todos os provados e nunca define
// mestre nem configuração. Sem nenhum provado, sala antiga de clientes
// anteriores à prova, vale a ordem declarada como antes.
export function stateFromPresence(items: PresenceItem[]): {
  state: RoomState;
  config: RoomConfig;
} | null {
  const byId = new Map<string, PresenceItem>();
  for (const item of items) {
    const previous = byId.get(item.id);
    if (
      !previous ||
      (item.verified && !previous.verified) ||
      (!!item.verified === !!previous.verified && item.data.joinedAt < previous.data.joinedAt)
    )
      byId.set(item.id, item);
  }
  const ordered = [...byId.values()].sort(
    (a, b) =>
      Number(!!b.verified) - Number(!!a.verified) ||
      a.data.joinedAt - b.data.joinedAt ||
      a.id.localeCompare(b.id),
  );
  const first = ordered[0];
  if (!first) return null;
  const oldestVerified = ordered.find((item) => item.verified);
  const oldestLegacy = ordered
    .filter((item) => item.legacy)
    .sort((a, b) => a.data.joinedAt - b.data.joinedAt)[0];
  const config = (
    oldestLegacy && (!oldestVerified || oldestLegacy.data.joinedAt < oldestVerified.data.joinedAt)
      ? oldestLegacy
      : (oldestVerified ?? first)
  ).data.room;
  return {
    config,
    state: {
      name: config.name,
      limit: config.limit,
      locked: !!config.verifier,
      members: ordered.map((item) => ({
        id: item.id,
        nickname: item.data.nickname,
        characters: item.data.characters,
        avatar: item.data.avatar,
        joinedAt: item.data.joinedAt,
        verified: !!item.verified,
      })),
    },
  };
}
