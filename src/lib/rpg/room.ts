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
const session = { code, secret: z.uuid() };
const roll = z.object({
  sides: z.number().refine((n) => DICE.some((d) => d === n)),
  count: z.int().min(1).max(30),
  mod: z.int().min(-9999).max(9999),
  mode: z.enum(["normal", "adv", "dis"]),
  test: z.string().trim().min(1).max(100).optional(),
});
export const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), ...enter, limit: z.int().min(1).max(15) }),
  z.object({ action: z.literal("join"), ...enter, code, acceptDuplicate: z.boolean() }),
  z.object({ action: z.literal("chat"), ...session, text: z.string().trim().min(1).max(500) }),
  z.object({ action: z.literal("roll"), ...session, roll }),
  z.object({ action: z.literal("profile"), ...session, profile }),
  z.object({ action: z.literal("password"), ...session, password }),
  z.object({ action: z.literal("kick"), ...session, id: z.uuid() }),
  z.object({ action: z.enum(["pulse", "leave", "listen"]), ...session }),
]);
export type RoomRequest = z.infer<typeof requestSchema>;
export type Profile = z.infer<typeof profile>;
export type Member = Profile & { id: string; nickname: string };
export type RoomState = { members: Member[]; limit: number; locked: boolean; version: number };
export type Session = { code: string; secret: string; id: string };
export type Roll = z.infer<typeof roll>;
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
export type Entry = { id: string; nickname: string; character: string } & (
  { kind: "chat"; text: string } | { kind: "roll"; result: ReturnType<typeof resolveRoll> }
);
export type RoomEvent = Entry | { kind: "state"; state: RoomState; notice: string };
export type Reply =
  | { ok: false; error: string; duplicate?: boolean; ended?: boolean }
  | { ok: true; state: RoomState; session: Session; channel: string; token?: string };
