import { useCallback, useEffect, useRef, useState } from "react";
import {
  Copy,
  Crown,
  Dices,
  Lock,
  LogOut,
  Minus,
  Plus,
  Send,
  Settings,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useRpg } from "@/lib/rpg/useRpg";
import { DICE } from "@/lib/rpg/dice";
import { isLocalRasterImage } from "@/lib/rpg/storage";
import type { JoinedRoom, Profile, Roll } from "@/lib/rpg/room";
import { sendRoom, useRoom } from "@/lib/rpg/useRoom";
import { Avatar, CardPicker, ExpandedCard, Hand, type Card } from "./RoomHand";

const field =
  "min-w-0 rounded-xl border border-input bg-surface-high px-3 py-2 text-sm outline-none transition focus:border-primary focus:shadow-[var(--shadow-glow)]";
type Joined = JoinedRoom;
function getHand(cards: Card[], ids: string[]) {
  return ids.flatMap((id) => cards.filter((c) => c.id === id));
}
async function profile(cards: Card[]): Promise<Profile> {
  const characters = cards.map((c) => c.name.slice(0, 48));
  const photo = cards[0]?.sheet.photo;
  if (isLocalRasterImage(photo)) {
    try {
      const image = new Image();
      image.src = photo;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 40;
      canvas.getContext("2d")!.drawImage(image, 0, 0, 40, 40);
      const avatar = canvas.toDataURL("image/jpeg", 0.55);
      if (avatar.length <= 2200) return { characters, avatar };
    } catch {
      /* Use the initial if the browser cannot decode the portrait. */
    }
  }
  return { characters, avatar: "" };
}
export default function DiceRoom({
  onJoinedChange,
}: {
  onJoinedChange?: (joined: boolean) => void;
}) {
  const { sheet, activePreset, presets, ready } = useRpg();
  const [open, setOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [limit, setLimit] = useState(8);
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [joined, setJoined] = useState<Joined | null>(null);
  const nicknameRef = useRef<HTMLInputElement>(null);
  const cards = [
    { id: activePreset?.id ?? "current", data: sheet, name: activePreset?.name ?? "Ficha aberta" },
    ...presets.filter((p) => p.id !== activePreset?.id),
  ].map((p) => ({
    id: p.id,
    sheet: p.data,
    name: p.data.head.find((f) => f.l.toLowerCase() === "nome")?.v.trim() || p.name,
  }));
  const exit = useCallback(() => {
    setJoined(null);
    setOpen(false);
    setPassword("");
    setError("");
  }, []);
  useEffect(() => {
    const invitation = new URLSearchParams(window.location.search).get("sala");
    if (invitation) {
      setCode(invitation.toUpperCase().slice(0, 6));
      setJoining(true);
      setOpen(true);
    }
  }, []);
  useEffect(() => {
    if (ready) setIds([activePreset?.id ?? "current"]);
  }, [ready, activePreset?.id]);
  useEffect(() => {
    onJoinedChange?.(!!joined);
  }, [joined, onJoinedChange]);
  async function enter() {
    setBusy(true);
    const person = { nickname, password, profile: await profile(getHand(cards, ids)) };
    const reply = await sendRoom(
      joining
        ? { ...person, action: "join", code, acceptDuplicate: duplicate }
        : { ...person, action: "create", limit },
    );
    setBusy(false);
    if (!reply.ok) {
      setError(reply.error);
      setDuplicate(!!reply.duplicate);
      return;
    }
    if (reply.action !== "create" && reply.action !== "join") return;
    setJoined(reply.joined);
    setOpen(false);
    setPassword("");
    setDuplicate(false);
    setError("");
  }
  if (joined) return <Table initial={joined} cards={cards} ids={ids} select={setIds} exit={exit} />;
  return (
    <section className="panel flex flex-wrap items-center gap-3 p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary shadow-[var(--shadow-glow)]">
        <UsersRound className="size-6" />
      </span>
      <div className="min-w-40 flex-1">
        <h2 className="font-display text-lg font-bold">Sala de dados</h2>
        <p className="text-xs text-muted-foreground">
          Role com a mesa em tempo real, sem conta: só nickname e código.
        </p>
      </div>
      <div className="flex gap-2">
        {[false, true].map((join) => (
          <Button
            key={String(join)}
            variant={join ? "outline" : "hero"}
            onClick={() => {
              setJoining(join);
              setOpen(true);
              setError("");
              setDuplicate(false);
            }}
          >
            {join ? "Entrar" : "Criar sala"}
          </Button>
        ))}
      </div>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <DialogContent>
          <DialogTitle>{joining ? "Entrar na sala" : "Criar sala de dados"}</DialogTitle>
          <DialogDescription>
            O grupo vê seu apelido, os nomes dos personagens e a miniatura do primeiro. Suas fichas
            ficam neste aparelho e são atualizadas automaticamente ao editar.
          </DialogDescription>
          <div
            role="tablist"
            aria-label="Criar ou entrar"
            className="grid grid-cols-2 gap-1 rounded-xl border bg-surface-high p-1"
          >
            {[false, true].map((join) => (
              <button
                key={String(join)}
                type="button"
                role="tab"
                aria-selected={joining === join}
                onClick={() => {
                  setJoining(join);
                  setError("");
                  setDuplicate(false);
                }}
                className={
                  "rounded-lg px-3 py-1.5 text-sm font-semibold transition " +
                  (joining === join
                    ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {join ? "Entrar" : "Criar sala"}
              </button>
            ))}
          </div>
          <form
            className="grid min-w-0 gap-3"
            onChange={() => {
              setDuplicate(false);
              setError("");
            }}
            onSubmit={(e) => {
              e.preventDefault();
              void enter();
            }}
          >
            <label className="grid gap-1">
              <span className="eyebrow">Apelido</span>
              <input
                ref={nicknameRef}
                required
                maxLength={48}
                className={field}
                placeholder="Como a mesa te conhece"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {joining ? (
                <label className="grid gap-1">
                  <span className="eyebrow">Código da sala</span>
                  <input
                    required
                    minLength={6}
                    maxLength={6}
                    className={
                      field +
                      " text-center font-display text-base font-bold tracking-[0.3em] uppercase"
                    }
                    placeholder="ABC123"
                    value={code}
                    onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
                  />
                </label>
              ) : (
                <label className="grid gap-1">
                  <span className="eyebrow">Pessoas na sala</span>
                  <select
                    className={field}
                    value={limit}
                    onChange={(e) => setLimit(+e.target.value)}
                  >
                    {Array.from({ length: 15 }, (_, i) => (
                      <option key={i}>{i + 1}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="grid gap-1">
                <span className="eyebrow">Senha opcional</span>
                <input
                  autoComplete="off"
                  type="password"
                  className={field}
                  placeholder={joining ? "Se a sala tiver" : "Sem senha"}
                  maxLength={64}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </div>
            <CardPicker cards={cards} ids={ids} select={setIds} />
            {duplicate && (
              <div className="flex items-start gap-2 rounded-xl border border-primary/50 bg-primary-soft p-3 text-sm">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Já tem alguém com esse apelido na sala.</p>
                  <p className="text-xs text-muted-foreground">
                    Apelido repetido é permitido. Troque para não confundir a mesa ou entre assim
                    mesmo.
                  </p>
                  <button
                    type="button"
                    className="mt-1 text-xs font-bold text-primary underline underline-offset-2"
                    onClick={() => {
                      setDuplicate(false);
                      setError("");
                      nicknameRef.current?.focus();
                      nicknameRef.current?.select();
                    }}
                  >
                    Trocar apelido
                  </button>
                </div>
              </div>
            )}
            {error && !duplicate && (
              <p
                role="alert"
                className="rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-sm font-semibold text-destructive"
              >
                {error}
              </p>
            )}
            <Button variant="hero" size="lg" disabled={busy || !ids.length || !nickname.trim()}>
              {busy
                ? "Conectando…"
                : duplicate
                  ? "Manter apelido e entrar"
                  : joining
                    ? "Entrar na sala"
                    : "Criar sala"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <span className="eyebrow mr-0.5">{label}</span>
      <button
        type="button"
        aria-label={"Diminuir " + label}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        className="grid size-8 place-items-center rounded-full border bg-surface-high transition hover:border-primary disabled:opacity-40"
      >
        <Minus size={14} />
      </button>
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        disabled={disabled}
        className="numeral w-10 bg-transparent text-center text-base outline-none disabled:opacity-60"
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
      />
      <button
        type="button"
        aria-label={"Aumentar " + label}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        className="grid size-8 place-items-center rounded-full border bg-surface-high transition hover:border-primary disabled:opacity-40"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function Table({
  initial,
  cards,
  ids,
  select,
  exit,
}: {
  initial: Joined;
  cards: Card[];
  ids: string[];
  select: (ids: string[]) => void;
  exit: () => void;
}) {
  const room = useRoom(initial, exit);
  const { state, feed, connected } = room;
  const session = initial;
  const [text, setText] = useState("");
  const [settings, setSettings] = useState(false);
  const [password, setPassword] = useState("");
  const [selection, setSelection] = useState(ids);
  const [expanded, setExpanded] = useState("");
  const [mode, setMode] = useState<Roll["mode"]>("normal");
  const [count, setCount] = useState("1");
  const [mod, setMod] = useState("0");
  const [sending, setSending] = useState(false);
  const [switching, setSwitching] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const hand = getHand(cards, ids);
  const shared = useRef({ names: hand.map((c) => c.name).join("\0"), photo: hand[0]?.sheet.photo });
  const card = hand.find((c) => c.id === expanded);
  const master = state.members[0]?.id === session.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [feed, expanded]);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  async function changeHand(next: string[]) {
    if (switching) return false;
    setSwitching(true);
    const nextHand = getHand(cards, next);
    const names = nextHand.map((c) => c.name).join("\0");
    const photo = nextHand[0]?.sheet.photo;
    const updated =
      (shared.current.names === names && shared.current.photo === photo) ||
      (await room.updateProfile(await profile(nextHand)));
    setSwitching(false);
    if (updated) {
      shared.current = { names, photo };
      select(next);
      return true;
    }
    return false;
  }
  async function roll(sides: number, bonus = Number(mod), test?: string) {
    if (!connected) {
      toast.error("Aguarde a reconexão.");
      return;
    }
    if (test && !(await changeHand(ids))) return;
    const roll: Roll = {
      sides,
      count: test || mode !== "normal" ? 1 : Number(count),
      mode,
      mod: bonus,
      ...(test ? { test: test.slice(0, 100) } : {}),
    };
    const reply = await sendRoom({
      action: "roll",
      code: session.code,
      id: session.id,
      character: hand[0]?.name,
      roll,
    });
    if (!reply.ok) {
      toast.error(reply.error);
      if (reply.ended) exit();
      return;
    }
    if (test) setExpanded("");
  }
  const invite = window.location.origin + "/dados?sala=" + session.code;
  const openSettings = () => {
    setSelection(ids);
    setSettings(true);
  };
  return (
    <div className="fixed inset-0 z-40 bg-background text-foreground">
      <div className="mx-auto flex h-dvh max-w-3xl flex-col gap-2 overflow-y-auto overscroll-none px-2 pt-2 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-5">
        <div className="panel flex shrink-0 items-center gap-1.5 px-2 py-1.5">
          <Button
            size="sm"
            variant="soft"
            title="Copiar convite"
            className="font-display text-sm font-bold tracking-[0.18em]"
            onClick={() =>
              navigator.clipboard.writeText(invite).then(
                () => toast.success("Convite copiado"),
                () => window.prompt("Link da sala", invite),
              )
            }
          >
            <Copy />
            {session.code}
          </Button>
          <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
            <UsersRound size={13} />
            {state.members.length}/{state.limit}
            {state.locked && (
              <Lock size={12} aria-label="Sala com senha" className="text-primary" />
            )}
          </span>
          <span
            role="status"
            className="ml-auto flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap"
          >
            <span
              aria-hidden
              className={
                "size-2 rounded-full " +
                (connected
                  ? "bg-advantage shadow-[0_0_8px_var(--advantage)]"
                  : "animate-pulse bg-primary")
              }
            />
            <span className={connected ? "text-advantage" : "text-muted-foreground"}>
              {connected ? "Ao vivo" : "Reconectando…"}
            </span>
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Configurar sala e fichas"
            onClick={openSettings}
          >
            <Settings />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Sair da sala"
            onClick={() => {
              void room.leave();
              exit();
            }}
          >
            <LogOut />
          </Button>
        </div>
        <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {state.members.map((m, i) => (
            <div
              key={m.id}
              title={
                m.characters.join(", ") +
                (i === 0 ? " · mestre" : i === 1 ? " · assume se o mestre sair" : "")
              }
              className={
                "flex shrink-0 items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-xs transition " +
                (m.id === session.id
                  ? "border-primary/60 bg-primary-soft"
                  : "border-border bg-surface-high/60")
              }
            >
              <Avatar name={m.nickname} photo={m.avatar} />
              <div className="max-w-36 leading-tight">
                <strong className="flex items-center gap-1">
                  {!i && <Crown aria-label="Mestre" className="size-3 shrink-0 text-primary" />}
                  <span className="truncate">
                    {m.nickname}
                    {m.id === session.id ? " (você)" : ""}
                  </span>
                </strong>
                <p className="truncate text-[11px] text-muted-foreground">{m.characters[0]}</p>
              </div>
            </div>
          ))}
        </div>
        <div
          ref={log}
          role="log"
          aria-live="polite"
          className="panel min-h-28 flex-1 space-y-2 overflow-y-auto p-3 text-sm [overflow-wrap:anywhere]"
        >
          {!feed.length && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                <Dices className="size-6" />
              </span>
              <p>
                Toque no código para convidar a mesa.
                <br />
                As rolagens e mensagens aparecem aqui.
              </p>
            </div>
          )}
          {feed.map((e) =>
            e.kind === "notice" ? (
              <p
                key={e.id}
                className="animate-feed-in py-0.5 text-center text-xs text-muted-foreground italic"
              >
                {e.text}
              </p>
            ) : e.kind === "chat" ? (
              <div
                key={e.id}
                className={
                  "animate-feed-in flex " +
                  (e.sender === session.id ? "justify-end" : "justify-start")
                }
              >
                <p
                  className={
                    "max-w-[85%] rounded-2xl px-3 py-1.5 " +
                    (e.sender === session.id
                      ? "rounded-br-md bg-primary-soft"
                      : "rounded-bl-md bg-surface-high")
                  }
                >
                  <strong className="mr-1.5 text-primary">{e.nickname}</strong>
                  {e.text}
                </p>
              </div>
            ) : (
              <div
                key={e.id}
                className={
                  "animate-feed-in flex items-center gap-3 rounded-2xl border p-3 " +
                  (e.result.critical
                    ? "border-primary bg-primary-soft shadow-[var(--shadow-glow)]"
                    : "border-border bg-surface-high/70")
                }
              >
                <div className="min-w-0 flex-1">
                  <strong className="block truncate">
                    {e.nickname}{" "}
                    <span className="font-normal text-muted-foreground">· {e.character}</span>
                  </strong>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="tag">
                      {e.result.test ? "Ficha · " + e.result.test : "Mesa"}
                    </span>
                    <span>
                      {e.result.mode === "adv"
                        ? "Vantagem · "
                        : e.result.mode === "dis"
                          ? "Desvantagem · "
                          : ""}
                      {e.result.count}d{e.result.sides}
                      {e.result.mod
                        ? " " + (e.result.mod > 0 ? "+" : "−") + " " + Math.abs(e.result.mod)
                        : ""}
                    </span>
                    {e.result.critical && (
                      <span className="font-bold text-advantage">Crítico!</span>
                    )}
                  </p>
                  <p className="mt-1.5 flex flex-wrap gap-1" aria-label={e.result.text}>
                    {e.result.dice.map((die, i) => {
                      const discarded =
                        e.result.mode !== "normal" && i !== e.result.dice.indexOf(e.result.kept);
                      return (
                        <span
                          key={i}
                          title={discarded ? "Dado descartado" : "Dado que contou"}
                          className={
                            "numeral grid size-9 place-items-center rounded-lg border text-base font-semibold " +
                            (discarded
                              ? "border-border text-muted-foreground line-through decoration-2 opacity-70"
                              : "border-primary/70 bg-primary-soft text-primary")
                          }
                        >
                          {die}
                        </span>
                      );
                    })}
                  </p>
                </div>
                <span className="numeral text-4xl text-primary">{e.result.total}</span>
              </div>
            ),
          )}
        </div>
        <form
          className="flex shrink-0 gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setSending(true);
            if (await room.chat(text)) setText("");
            setSending(false);
          }}
        >
          <input
            aria-label="Mensagem"
            className={field + " flex-1 !rounded-full px-4"}
            disabled={sending}
            placeholder="Conversar com a mesa…"
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            size="icon"
            className="shrink-0 rounded-full"
            aria-label="Enviar"
            disabled={!connected || !text.trim() || sending}
          >
            <Send />
          </Button>
        </form>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <Stepper
            label="Qtd."
            value={mode === "normal" ? Number(count) || 1 : 2}
            min={1}
            max={30}
            disabled={mode !== "normal"}
            onChange={(v) => setCount(String(v))}
          />
          <Stepper
            label="Mod."
            value={Number(mod) || 0}
            min={-9999}
            max={9999}
            onChange={(v) => setMod(String(v))}
          />
          <div
            role="group"
            aria-label="Modo da rolagem"
            className="ml-auto grid grid-cols-3 gap-1 rounded-full border bg-surface-high p-1"
          >
            {(
              [
                ["normal", "Normal"],
                ["adv", "Vantagem"],
                ["dis", "Desvant."],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={
                  "rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition " +
                  (mode === value
                    ? value === "adv"
                      ? "bg-advantage/20 text-advantage"
                      : value === "dis"
                        ? "bg-life/15 text-life"
                        : "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid shrink-0 grid-cols-7 gap-1.5">
          {DICE.map((d) => (
            <Button
              className="numeral h-11 rounded-xl px-0 text-base transition active:scale-95"
              variant="outline"
              key={d}
              disabled={!connected || switching}
              aria-label={"Rolar d" + d}
              onClick={() => void roll(d)}
            >
              d{d}
            </Button>
          ))}
        </div>
        <Hand
          cards={hand}
          onAdd={openSettings}
          open={async (c) => {
            if (switching) return;
            if (c.id !== ids[0] && !(await changeHand([c.id, ...ids.filter((id) => id !== c.id)])))
              return;
            setExpanded(c.id);
          }}
        />
        {card && (
          <ExpandedCard
            key={card.id}
            card={card}
            close={() => {
              setExpanded("");
              void changeHand(ids);
            }}
            check={(test, sides, bonus) => void roll(sides, bonus, test)}
          />
        )}
        <Dialog open={settings} onOpenChange={setSettings}>
          <DialogContent>
            <DialogTitle>Sala {session.code}</DialogTitle>
            <DialogDescription>
              {state.locked ? "Com senha" : "Sem senha"} · {state.members.length} de {state.limit}{" "}
              participantes. Se o mestre sair, a primeira pessoa que entrou depois dele assume com
              os mesmos poderes. A sala só fecha quando fica vazia.
            </DialogDescription>
            {master && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <p className="eyebrow">Senha da sala</p>
                  <form
                    className="flex gap-1.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await room.changePassword(password)) {
                        setPassword("");
                        toast.success("Configuração salva");
                      }
                    }}
                  >
                    <input
                      className={field + " flex-1"}
                      aria-label="Nova senha"
                      type="password"
                      maxLength={64}
                      placeholder={state.locked ? "Nova senha" : "Definir senha"}
                      autoComplete="off"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <Button disabled={!password && !state.locked}>
                      {password ? "Salvar senha" : "Remover senha"}
                    </Button>
                  </form>
                </div>
                {state.members.length > 1 && (
                  <div className="space-y-1.5">
                    <p className="eyebrow">Participantes</p>
                    {state.members.slice(1).map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-2 rounded-xl border bg-surface-high/60 p-1.5 pl-2 text-sm"
                      >
                        <Avatar name={m.nickname} photo={m.avatar} />
                        <span className="min-w-0 flex-1 truncate">
                          <strong>{m.nickname}</strong>{" "}
                          <span className="text-muted-foreground">· {m.characters[0]}</span>
                        </span>
                        <Button variant="outline" size="sm" onClick={() => void room.kick(m.id)}>
                          Expulsar
                        </Button>
                      </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground">
                      Sem login, expulsar é uma barreira leve: quem tiver o código e a senha pode
                      voltar com outro apelido.
                    </p>
                  </div>
                )}
              </div>
            )}
            <CardPicker cards={cards} ids={selection} select={setSelection} />
            <Button
              variant="hero"
              disabled={!selection.length}
              onClick={async () => {
                if (await changeHand(selection)) setSettings(false);
              }}
            >
              Atualizar mão
            </Button>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
