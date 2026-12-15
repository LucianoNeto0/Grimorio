import { useServerFn } from "@tanstack/react-start";
import { CircleAlert, Loader2, Sparkles, Wand2 } from "lucide-react";
import { useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { generateCharacter } from "@/lib/rpg/ai.functions";
import type { AiErrorCategory, GeneratedCharacter } from "@/lib/rpg/ai/types";
import { createTemplateCharacter } from "@/lib/rpg/ai/templates";
import { creationGuide, creationGuideText } from "@/lib/rpg/creationGuide";
import { sheetFromAi } from "@/lib/rpg/fromAi";
import { DND5E_EDITION, SYSTEMS, T20_EDITION } from "@/lib/rpg/systems/catalog";
import { raceGuides } from "@/lib/rpg/systems/raceGuide";
import {
  createDndStarter,
  dndStarterSkillChoices,
  recommendDndStarters,
} from "@/lib/rpg/systems/dnd5e/starterCatalog";
import {
  createGuidedT20Starter,
  recommendT20Starters,
} from "@/lib/rpg/systems/tormenta20/starterCatalog";
import { SYSTEM_IDS, type RpgSystemId, type RuleViolation } from "@/lib/rpg/systems/types";
import { useRpg } from "@/lib/rpg/useRpg";
import { cn } from "@/lib/utils";

const IDEAS = [
  "Uma ladina halfling que rouba dos nobres para alimentar órfãos",
  "Um paladino anão amaldiçoado que perdeu a fé",
  "Uma maga elfa que estuda magia proibida dos sonhos",
  "Um bardo meio-orc que conta histórias para esconder o passado",
];

const errorMessages: Record<AiErrorCategory, string> = {
  invalid_input: "Confira a ideia, o sistema e o nível do personagem.",
  rate_limit: "O Grimório atingiu o limite de criações com IA para este período.",
  provider_rate_limit: "A IA atingiu o limite de uso. Tente novamente mais tarde.",
  provider_timeout: "A IA demorou mais que o esperado. Tente novamente.",
  provider_unavailable:
    "A IA está temporariamente indisponível. Você pode tentar novamente ou criar uma ficha manualmente.",
  provider_auth: "A criação por IA não está configurada corretamente neste ambiente.",
  provider_bad_request: "A IA não conseguiu processar essa solicitação. Tente simplificar a ideia.",
  provider_model_not_found:
    "A criação por IA está temporariamente indisponível. Tente novamente mais tarde.",
  invalid_output:
    "A IA respondeu em um formato incompleto. Tente novamente com uma descrição mais simples.",
  rule_validation:
    "A ficha ainda contém regras incompatíveis após a tentativa de correção. Revise a ideia ou continue com uma ficha básica.",
  configuration: "A criação por IA não está configurada neste ambiente.",
  rate_limit_store:
    "A criação por IA está temporariamente indisponível. Tente novamente mais tarde.",
  deadline_exceeded: "A criação demorou mais que o esperado. Tente novamente.",
  unknown:
    "Não foi possível gerar a ficha agora. Você pode tentar novamente ou continuar manualmente.",
};

export function AiDialog({
  open,
  onOpenChange,
  origin,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  origin?: CSSProperties | undefined;
}) {
  const { sheet, replaceSheet, setActiveId } = useRpg();
  const generate = useServerFn(generateCharacter);
  const inFlight = useRef(false);
  const [idea, setIdea] = useState("");
  const [systemId, setSystemId] = useState<RpgSystemId>("generic");
  const [level, setLevel] = useState(1);
  const maxLevel = SYSTEMS[systemId].maxLevel;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localOpen, setLocalOpen] = useState(false);
  const [starterName, setStarterName] = useState("");
  const [raceName, setRaceName] = useState("");
  const [alternateEquipment, setAlternateEquipment] = useState<Record<string, boolean>>({});
  const [starterSkills, setStarterSkills] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{
    character: GeneratedCharacter;
    usedFallback: boolean;
    localStarter?: boolean;
    manualRaceTip?: string;
    violations?: RuleViolation[];
  } | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const hasLocalCatalog = systemId === "dnd5e" || systemId === "tormenta20";
  const raceGuide = hasLocalCatalog ? raceGuides[systemId] : null;
  const selectedRace = raceGuide?.races.find((race) => race.name === raceName);
  const localCards =
    systemId === "tormenta20"
      ? recommendT20Starters(idea, selectedRace?.name).map((starter) => ({
          ...starter,
          equipmentChoice: "Começar sem armadura",
          skillChoices: undefined,
          build: (alternate: boolean) => createGuidedT20Starter(starter, alternate),
        }))
      : recommendDndStarters(idea, selectedRace?.name).map((starter) => ({
          ...starter,
          equipmentChoice: starter.id === "human-fighter" ? "Usar a espada com as duas mãos" : "",
          skillChoices: dndStarterSkillChoices[starter.id]?.filter(
            (skill) => starter.race !== "Alto elfo" || skill !== "Percepção",
          ),
          build: (alternate: boolean, skill?: string) =>
            createDndStarter(starter, alternate, skill),
        }));
  const matchingCards =
    selectedRace && systemId === "tormenta20"
      ? localCards.filter((starter) => selectedRace.starterRaces?.includes(starter.race))
      : localCards;
  const guide = result
    ? creationGuide(
        result.character,
        result.character.systemId ?? systemId,
        result.localStarter ? 1 : level,
        result.violations,
        result.localStarter ? "catalog" : result.usedFallback ? "template" : "ai",
      )
    : null;

  const run = async () => {
    if (inFlight.current || idea.trim().length < 3) return;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    setRequestId(null);
    try {
      const r = await generate({ data: { idea, systemId, level } });
      setRequestId(r.requestId);
      if (r.ok) setResult(r);
      else {
        setError(
          r.category === "rule_validation" ? r.message : (errorMessages[r.category] ?? r.message),
        );
        if (hasLocalCatalog) setLocalOpen(true);
      }
    } catch {
      setError("Não foi possível falar com a IA agora. Tente novamente.");
      if (hasLocalCatalog) setLocalOpen(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const useTemplate = () => {
    setResult({
      character: createTemplateCharacter({ idea, system: SYSTEMS[systemId].label, level }),
      usedFallback: true,
    });
    setError(null);
  };

  const previewLocalStarter = (character: GeneratedCharacter) => {
    const nome = starterName.trim() || character.nome;
    setResult({ character: { ...character, nome }, usedFallback: true, localStarter: true });
    setError(null);
    setRequestId(null);
  };

  const previewManualRace = () => {
    if (!selectedRace || !hasLocalCatalog) return;
    setResult({
      usedFallback: true,
      manualRaceTip: selectedRace.tip,
      character: {
        nome: starterName.trim() || "Nome a escolher",
        raca: selectedRace.name,
        classe: "",
        nivel: level,
        vida: 1,
        mana: 0,
        atributos: [],
        pericias: [],
        itens: [],
        habilidades: [],
        historia: "",
        systemId,
        edition: systemId === "dnd5e" ? DND5E_EDITION : T20_EDITION,
        validationStatus: "unchecked",
      },
    });
    setError(null);
    setRequestId(null);
  };

  const apply = () => {
    if (!result || !guide) return;
    const localNotes = [
      ...(result.manualRaceTip ? [`${result.character.raca}: ${result.manualRaceTip}`] : []),
      ...((result.localStarter || result.manualRaceTip) && idea.trim()
        ? [`Sua ideia original: ${idea.trim()}`]
        : []),
    ];
    const nextSheet = sheetFromAi(
      result.character,
      sheet.photo,
      [...localNotes, creationGuideText(guide)].join("\n\n"),
    );
    if (result.manualRaceTip) {
      const resources = nextSheet.secs.find((section) => section.type === "bar");
      if (resources) resources.rows = [];
    }
    replaceSheet(nextSheet);
    setActiveId(null);
    toast.success(`${result.character.nome} entrou na aventura!`, {
      description: "Salve em Personagens para não perder.",
    });
    setResult(null);
    setIdea("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !loading && onOpenChange(v)}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto rounded-panel sm:max-w-lg"
        style={origin}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 font-display text-xl">
            <span className="grid size-10 shrink-0 place-items-center rounded-nested bg-arcane text-arcane-foreground shadow-[0_10px_30px_-10px_color-mix(in_oklch,var(--arcane)_55%,transparent)]">
              <Sparkles className="size-5" />
            </span>
            Criar personagem com IA
          </DialogTitle>
          <DialogDescription>
            Conte o que já imaginou. Você recebe um rascunho e sugestões para terminar a ficha. Sua
            ideia é enviada a um provedor de IA, Groq ou Cloudflare, quando você pede uma geração.
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="ai-idea" className="eyebrow">
                Sua ideia
              </label>
              <Textarea
                id="ai-idea"
                value={idea}
                maxLength={1200}
                disabled={loading}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Ex.: Quero lutar corpo a corpo. Que raça e classe você sugere?"
                aria-describedby="ai-idea-help"
                className="mt-1.5 min-h-24 rounded-nested bg-surface-high focus-visible:border-arcane focus-visible:ring-arcane/40"
              />
              <p id="ai-idea-help" className="mt-1 text-xs text-muted-foreground">
                Uma pergunta ou um estilo de jogo já basta. Se você já escolheu nome, raça, classe
                ou história, conte também.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {IDEAS.map((i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={loading}
                    onClick={() => setIdea(i)}
                    className={cn(
                      "rounded-full border border-border bg-muted px-2.5 py-1 text-left text-xs text-muted-foreground transition-all hover:border-arcane/60 hover:text-foreground active:scale-95",
                      idea === i && "border-arcane bg-arcane-soft text-foreground",
                    )}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="eyebrow">Sistema</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {SYSTEM_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    disabled={loading}
                    aria-pressed={systemId === id}
                    onClick={() => {
                      setSystemId(id);
                      setRaceName("");
                      setLevel((current) => Math.min(current, SYSTEMS[id].maxLevel));
                      setError(null);
                      setRequestId(null);
                    }}
                    className={cn(
                      "rounded-full border border-border bg-surface-high px-3.5 py-2 text-sm font-semibold transition-all hover:border-arcane/60 active:scale-95",
                      systemId === id &&
                        "border-arcane bg-arcane text-arcane-foreground shadow-[0_10px_30px_-10px_color-mix(in_oklch,var(--arcane)_55%,transparent)]",
                    )}
                  >
                    {SYSTEMS[id].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-nested border border-border bg-surface-high px-4 py-2.5">
              <span className="font-semibold">Nível</span>
              <div className="flex items-center gap-2">
                <Button
                  size="icon-sm"
                  variant="outline"
                  onClick={() => setLevel((l) => Math.max(1, l - 1))}
                  disabled={loading || level <= 1}
                  aria-label="Diminuir nível"
                >
                  −
                </Button>
                <span className="numeral w-8 text-center text-xl">{level}</span>
                <Button
                  size="icon-sm"
                  variant="outline"
                  onClick={() => setLevel((l) => Math.min(maxLevel, l + 1))}
                  disabled={loading || level >= maxLevel}
                  aria-label="Aumentar nível"
                >
                  +
                </Button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="animate-feed-in space-y-2 rounded-nested border border-life/40 bg-life/10 px-4 py-3 text-sm text-life"
              >
                <p className="flex items-start gap-2">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </p>
                {requestId && (
                  <p className="text-xs opacity-80">Código de diagnóstico: {requestId}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loading}
                    onClick={run}
                  >
                    Tentar novamente
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={useTemplate}>
                    Continuar com ficha básica
                  </Button>
                </div>
              </div>
            )}

            <Button
              variant="arcane"
              size="xl"
              className="w-full"
              disabled={loading || idea.trim().length < 3}
              onClick={run}
            >
              {loading ? (
                <>
                  <Loader2 className="animate-spin" /> Invocando personagem…
                </>
              ) : (
                <>
                  <Wand2 /> Gerar ficha
                </>
              )}
            </Button>
            {loading && (
              <div
                aria-live="polite"
                className="space-y-2 rounded-nested border border-arcane/30 bg-arcane-soft/40 p-4"
              >
                <div className="h-4 w-2/5 animate-pulse rounded-full bg-arcane/30" />
                <div className="h-3 w-4/5 animate-pulse rounded-full bg-arcane/20" />
                <div className="grid grid-cols-6 gap-1.5 pt-1">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-10 animate-pulse rounded-lg bg-arcane/20" />
                  ))}
                </div>
                <p className="pt-1 text-xs text-muted-foreground">
                  A IA está montando atributos, habilidades e história. Leva alguns segundos.
                </p>
              </div>
            )}
            {hasLocalCatalog && (
              <div className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  aria-expanded={localOpen}
                  onClick={() => setLocalOpen((open) => !open)}
                  disabled={loading}
                >
                  {localOpen
                    ? "Ocultar opções sem IA"
                    : `Ver opções de ${systemId === "dnd5e" ? "D&D" : "Tormenta20"} sem IA`}
                </Button>
                {localOpen && (
                  <section
                    aria-label={`Opções locais de ${SYSTEMS[systemId].label}`}
                    className="space-y-2"
                  >
                    <p className="text-xs text-muted-foreground">
                      {systemId === "tormenta20"
                        ? "Rascunhos de Tormenta20 Jogo do Ano no nível 1, com origem e perícias iniciais."
                        : "Opções de combate e suporte de D&D 5e (2014). Os rascunhos começam no nível 1."}
                    </p>
                    <label className="block space-y-1 text-sm">
                      <span>Nome do personagem (opcional)</span>
                      <input
                        className="w-full rounded-xl border border-border bg-surface-high px-3 py-2 outline-none transition-colors focus:border-arcane"
                        maxLength={40}
                        value={starterName}
                        onChange={(event) => setStarterName(event.target.value)}
                      />
                    </label>
                    {raceGuide && (
                      <div className="space-y-2">
                        <label className="block space-y-1 text-sm">
                          <span>Raça do personagem</span>
                          <select
                            className="w-full rounded-xl border border-border bg-surface-high px-3 py-2 outline-none transition-colors focus:border-arcane"
                            value={raceName}
                            onChange={(event) => setRaceName(event.target.value)}
                          >
                            <option value="">Ver rascunhos recomendados</option>
                            {raceGuide.races.map((race) => (
                              <option key={race.name}>{race.name}</option>
                            ))}
                          </select>
                        </label>
                        {selectedRace && (
                          <>
                            <p className="text-sm">{selectedRace.tip}</p>
                            <p className="text-xs text-muted-foreground">
                              {matchingCards.length
                                ? "Escolha uma classe abaixo para calcular a ficha de nível 1 desta raça."
                                : "Esta raça tem guia para preenchimento manual. Confira os atributos, traços e recursos no livro."}{" "}
                              <a
                                href={raceGuide.source}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                Ver regras de raça
                              </a>
                            </p>
                            {!matchingCards.length && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={previewManualRace}
                              >
                                Começar ficha manual · {selectedRace.name}
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {matchingCards.map((starter) => (
                      <div
                        key={starter.id}
                        className="space-y-2 rounded-nested border border-border bg-surface-high p-3.5 text-sm shadow-[var(--shadow-card)] transition-colors hover:border-primary/50"
                      >
                        <div>
                          <p className="font-display text-base font-semibold">
                            {starter.race} · {starter.characterClass}
                          </p>
                          <p className="mt-1">
                            <span className="tag">{starter.playStyle}</span>
                          </p>
                        </div>
                        <p className="text-muted-foreground">{starter.pitch}</p>
                        {starter.skillChoices && (
                          <label className="flex items-center gap-2">
                            <span>Perícia da classe</span>
                            <select
                              className="rounded-lg border border-border bg-surface-high p-1 outline-none focus:border-arcane"
                              value={starterSkills[starter.id] ?? starter.skillChoices[0]}
                              onChange={(event) =>
                                setStarterSkills({
                                  ...starterSkills,
                                  [starter.id]: event.target.value,
                                })
                              }
                            >
                              {starter.skillChoices.map((skill) => (
                                <option key={skill}>{skill}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {starter.equipmentChoice && (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={alternateEquipment[starter.id] ?? false}
                              onChange={(event) =>
                                setAlternateEquipment({
                                  ...alternateEquipment,
                                  [starter.id]: event.target.checked,
                                })
                              }
                            />
                            {starter.equipmentChoice}
                          </label>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="soft"
                          disabled={loading}
                          onClick={() =>
                            previewLocalStarter(
                              starter.build(
                                alternateEquipment[starter.id] ?? false,
                                starterSkills[starter.id],
                              ),
                            )
                          }
                        >
                          Ver rascunho · {starter.characterClass}
                        </Button>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="animate-rise-in space-y-4">
            <div className="relative overflow-hidden rounded-nested border border-arcane/30 bg-muted/60 p-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full bg-arcane-soft blur-2xl"
              />
              <p className="relative font-display text-2xl font-semibold">
                {result.character.nome}
              </p>
              {result.character.systemId && (
                <p className="text-sm text-muted-foreground">
                  {SYSTEMS[result.character.systemId].label}
                  {result.character.edition === DND5E_EDITION && " · 2014, SRD 5.1 (piloto)"}
                  {result.character.edition === T20_EDITION && " · Jogo do Ano"}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                {[
                  result.character.raca,
                  result.character.classe,
                  result.character.nivel && `Nível ${result.character.nivel}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="relative mt-3 grid grid-cols-6 gap-1.5">
                {result.character.atributos.slice(0, 6).map((a) => (
                  <div
                    key={a.nome}
                    className="rounded-xl border border-border bg-surface-high py-1.5 text-center"
                  >
                    <div className="eyebrow text-[10px]">{a.nome}</div>
                    <div className="numeral text-lg text-primary">{a.valor}</div>
                  </div>
                ))}
              </div>
              {result.character.habilidades.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {result.character.habilidades.slice(0, 6).map((h) => (
                    <span key={h.nome} className="tag">
                      {h.nome}
                    </span>
                  ))}
                </div>
              )}
              {result.character.historia && (
                <p className="mt-3 line-clamp-4 text-sm leading-relaxed">
                  {result.character.historia}
                </p>
              )}
              {result.character.systemData && result.character.systemId === "tormenta20" && (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="eyebrow">Origem</dt>
                    <dd>{result.character.systemData["origem"]}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">{result.localStarter ? "Defesa" : "Defesa base"}</dt>
                    <dd>
                      {result.character.systemData[result.localStarter ? "defesa" : "defesaBase"]}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">PV</dt>
                    <dd>{result.character.vida}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">PM</dt>
                    <dd>{result.character.mana}</dd>
                  </div>
                </dl>
              )}
              {result.character.systemData && result.character.systemId !== "tormenta20" && (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  {result.character.systemData["antecedente"] && (
                    <div>
                      <dt className="eyebrow">Antecedente</dt>
                      <dd>{result.character.systemData["antecedente"]}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="eyebrow">Proficiência</dt>
                    <dd>{result.character.systemData["bonusProficiencia"]}</dd>
                  </div>
                  {result.localStarter && (
                    <>
                      <div>
                        <dt className="eyebrow">Pontos de vida</dt>
                        <dd>{result.character.vida}</dd>
                      </div>
                      <div>
                        <dt className="eyebrow">Classe de Armadura</dt>
                        <dd>{result.character.systemData["classeArmadura"]}</dd>
                      </div>
                    </>
                  )}
                </dl>
              )}
            </div>
            {!!result.violations?.length && (
              <div
                role="status"
                className="rounded-xl border border-border bg-muted/60 px-3 py-2 text-sm"
              >
                <p className="font-semibold">Avisos da conferência automática</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {result.violations.map(({ code, path, message }, index) => (
                    <li key={`${code}:${path}:${index}`}>
                      {path === "historia" ? "História" : path} · {message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {guide && (
              <section
                aria-labelledby="creation-guide-title"
                className="space-y-3 rounded-xl border border-border bg-surface-high p-4 text-sm"
              >
                <div>
                  <h3 id="creation-guide-title" className="font-semibold">
                    Como terminar a ficha
                  </h3>
                  <p className="mt-1 text-muted-foreground">{guide.summary}</p>
                </div>
                {guide.calculations.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold">Como a ficha foi calculada</h4>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                      {guide.calculations.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {guide.tips.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-primary">Sugestões da IA</h4>
                    <ul className="mt-1 space-y-2">
                      {guide.tips.map(({ campo, sugestao, motivo }) => (
                        <li key={sugestao} className="rounded-lg bg-muted/60 px-3 py-2">
                          <p>
                            <span className="font-semibold">{campo}</span> · {sugestao}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">{motivo}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <h4 className="text-xs font-semibold">O que conferir no livro ou com o mestre</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                    {guide.checks.map((check) => (
                      <li key={check}>{check}</li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
            <p className="text-xs text-muted-foreground">
              Usar esta ficha substitui a ficha aberta agora. A foto é mantida.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setResult(null)}>
                Ajustar pedido
              </Button>
              <Button variant="hero" className="flex-1" onClick={apply}>
                Usar rascunho
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
