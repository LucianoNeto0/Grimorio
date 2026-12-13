import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Crown, Dices, LogOut, Send, Settings, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useRpg } from "@/lib/rpg/useRpg";
import { DICE } from "@/lib/rpg/dice";
import { isLocalRasterImage } from "@/lib/rpg/storage";
import type { Profile, Reply, Roll, RoomRequest } from "@/lib/rpg/room";
import { sendRoom, useRoom } from "@/lib/rpg/useRoom";
import { Avatar, CardPicker, ExpandedCard, Hand, type Card } from "./RoomHand";

const field = "min-w-0 rounded-lg border border-input bg-card p-2 text-sm";
type Joined = Extract<Reply, { ok: true }>;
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
export default function DiceRoom() {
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
    setJoined(reply);
    setOpen(false);
    setPassword("");
    setDuplicate(false);
    setError("");
  }
  if (joined) return <Table initial={joined} cards={cards} ids={ids} select={setIds} exit={exit} />;
  return (
    <section className="panel flex flex-wrap items-center gap-3 p-4">
      <UsersRound className="size-6 text-primary" />
      <div className="flex-1">
        <h2 className="font-semibold">Sala de dados</h2>
        <p className="text-xs text-muted-foreground">Role com a mesa em tempo real.</p>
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
            <label className="grid gap-1 text-sm">
              Apelido
              <input
                required
                maxLength={48}
                className={field}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {joining ? (
                <label className="grid gap-1">
                  Código da sala
                  <input
                    required
                    minLength={6}
                    maxLength={6}
                    className={field}
                    value={code}
                    onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
                  />
                </label>
              ) : (
                <label className="grid gap-1">
                  Pessoas na sala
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
                Senha opcional
                <input
                  autoComplete="off"
                  type="password"
                  className={field}
                  maxLength={64}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </div>
            <CardPicker cards={cards} ids={ids} select={setIds} />
            {error && (
              <p role="alert" className="text-sm text-primary">
                {error}
              </p>
            )}
            <Button variant="hero" disabled={busy || !ids.length || !nickname.trim()}>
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
  const { state, feed, connected } = useRoom(initial, exit);
  const { session } = initial;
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
  async function submit(input: RoomRequest) {
    const result = await sendRoom(input);
    if (!result.ok) {
      toast.error(result.error);
      if (result.ended) exit();
    }
    return result.ok;
  }
  async function changeHand(next: string[]) {
    if (switching) return false;
    setSwitching(true);
    const nextHand = getHand(cards, next);
    const names = nextHand.map((c) => c.name).join("\0");
    const photo = nextHand[0]?.sheet.photo;
    const updated =
      (shared.current.names === names && shared.current.photo === photo) ||
      (await submit({ ...session, action: "profile", profile: await profile(nextHand) }));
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
    if ((await submit({ ...session, action: "roll", roll })) && test) setExpanded("");
  }
  const invite = window.location.origin + "/dados?sala=" + session.code;
  return (
    <div className="fixed inset-0 z-40 bg-background text-foreground">
      <div className="mx-auto flex h-dvh max-w-3xl flex-col gap-2 overflow-y-auto px-2 pt-2 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-5">
        <div className="flex items-center gap-1 border-b pb-1">
          <Button
            size="sm"
            variant="soft"
            title="Copiar convite"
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
          <span className="text-xs font-semibold">
            {state.members.length}/{state.limit}
          </span>
          <span role="status" className="ml-auto truncate text-xs text-muted-foreground">
            {connected ? "Ao vivo" : "Reconectando…"}
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Configurar sala e fichas"
            onClick={() => {
              setSelection(ids);
              setSettings(true);
            }}
          >
            <Settings />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Sair da sala"
            onClick={() => {
              void sendRoom({ ...session, action: "leave" });
              exit();
            }}
          >
            <LogOut />
          </Button>
        </div>
        <div className="flex shrink-0 gap-3 overflow-x-auto">
          {state.members.map((m, i) => (
            <div
              key={m.id}
              className="flex shrink-0 items-center gap-1.5 text-xs"
              title={m.characters.join(", ")}
            >
              <Avatar name={m.nickname} photo={m.avatar} />
              <div className="max-w-36">
                <strong className="flex items-center gap-1">
                  {!i && <Crown aria-label="Mestre" className="size-3 text-primary" />}
                  <span className="truncate">{m.nickname}</span>
                </strong>
                <p className="truncate text-muted-foreground">{m.characters[0]}</p>
              </div>
            </div>
          ))}
        </div>
        <div
          ref={log}
          role="log"
          className="panel min-h-28 flex-1 space-y-2 overflow-y-auto p-3 text-sm [overflow-wrap:anywhere]"
        >
          {!feed.length && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <Dices className="text-primary" />
              Toque no código para convidar a mesa.
              <br />
              As rolagens e mensagens aparecem aqui.
            </div>
          )}
          {feed.map((e) =>
            e.kind === "notice" ? (
              <p key={e.id} className="text-center text-xs text-muted-foreground">
                {e.text}
              </p>
            ) : e.kind === "chat" ? (
              <p key={e.id}>
                <strong className="text-primary">{e.nickname}</strong> {e.text}
              </p>
            ) : (
              <div key={e.id} className="flex items-center gap-3 rounded-xl bg-primary-soft p-3">
                <div className="min-w-0 flex-1">
                  <strong>
                    {e.nickname} · {e.character}
                  </strong>
                  <p className="text-xs">
                    {e.result.test ? "Ficha · " + e.result.test : "Mesa"} · {e.result.text}
                    {e.result.critical ? " · Crítico!" : ""}
                  </p>
                </div>
                <span className="numeral text-2xl">{e.result.total}</span>
              </div>
            ),
          )}
        </div>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setSending(true);
            if (await submit({ ...session, action: "chat", text })) setText("");
            setSending(false);
          }}
        >
          <input
            aria-label="Mensagem"
            className={field + " flex-1"}
            disabled={sending}
            placeholder="Conversar com a mesa…"
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button size="icon" aria-label="Enviar" disabled={!connected || !text.trim() || sending}>
            <Send />
          </Button>
        </form>
        <div className="flex items-center gap-2 text-xs">
          <label>
            Qtd.{" "}
            <input
              type="number"
              min={1}
              max={30}
              disabled={mode !== "normal"}
              className={field + " w-12 text-center"}
              value={mode === "normal" ? count : "2"}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
          <label>
            Mod.{" "}
            <input
              type="number"
              min={-9999}
              max={9999}
              className={field + " w-14 text-center"}
              value={mod}
              onChange={(e) => setMod(e.target.value)}
            />
          </label>
          <select
            className={field + " flex-1"}
            aria-label="Modo da rolagem"
            value={mode}
            onChange={(e) => setMode(e.target.value as Roll["mode"])}
          >
            <option value="normal">Normal</option>
            <option value="adv">Vantagem</option>
            <option value="dis">Desvantagem</option>
          </select>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {DICE.map((d) => (
            <Button
              className="px-0"
              size="sm"
              variant="hero"
              key={d}
              disabled={!connected || switching}
              onClick={() => void roll(d)}
            >
              d{d}
            </Button>
          ))}
        </div>
        <button
          className="eyebrow self-center text-primary"
          onClick={() => {
            setSelection(ids);
            setSettings(true);
          }}
        >
          Suas fichas · {hand.length}/5 {hand.length < 5 ? "＋" : ""}
        </button>
        <Hand
          cards={hand}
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
              participantes
            </DialogDescription>
            {master && (
              <>
                <form
                  className="flex gap-1"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await submit({ ...session, action: "password", password })) {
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
                    placeholder="Nova senha"
                    autoComplete="off"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <Button disabled={!password && !state.locked}>
                    {password ? "Salvar senha" : "Remover senha"}
                  </Button>
                </form>
                {state.members.slice(1).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">
                      {m.nickname} · {m.characters[0]}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void submit({ ...session, action: "kick", id: m.id })}
                    >
                      Expulsar
                    </Button>
                  </div>
                ))}
              </>
            )}
            <CardPicker cards={cards} ids={selection} select={setSelection} />
            <Button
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
