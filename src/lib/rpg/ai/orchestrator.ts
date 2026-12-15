import { CircuitBreaker } from "./circuitBreaker";
import { toProviderError } from "./errors";
import { parseCharacterOutput } from "./output";
import { computeBackoffMs, sleepWithSignal } from "./retry";
import { logAiEvent } from "./telemetry";
import type { LlmProvider } from "./provider";
import type { GeneratedCharacter, GenerateResult } from "./types";
import { createCloudflareProvider, DEFAULT_CLOUDFLARE_MODEL } from "./providers/cloudflare";
import { createGroqProvider } from "./providers/groq";
import { buildSystemPrompt, correctionFeedback } from "../systems/prompt";
import { resolveGeneration, type GenerationInput } from "../systems/registry";
import { validateCharacter } from "../systems/validation";

const circuits = new CircuitBreaker(
  positiveInt(process.env["AI_CIRCUIT_FAILURE_THRESHOLD"], 5),
  positiveInt(process.env["AI_CIRCUIT_COOLDOWN_MS"], 60_000),
);

function positiveInt(value: string | undefined, fallback: number) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

async function runProvider(
  provider: LlmProvider,
  prompt: string,
  requestId: string,
  deadlineAt: number,
  budget: { remaining: number; signal: AbortSignal | undefined },
  regenerated = false,
): Promise<GeneratedCharacter | "invalid_output" | "provider_rate_limit" | null> {
  const circuitKey = `${provider.name}:${provider.model}`;
  if (budget.remaining === 0 || budget.signal?.aborted) return null;
  if (!circuits.canRequest(circuitKey)) {
    logAiEvent({
      event: "ai_provider_skipped",
      requestId,
      provider: provider.name,
      model: provider.model,
      reason: "circuit_open",
    });
    return null;
  }
  const configuredRetries = regenerated ? 0 : Number(process.env["AI_MAX_RETRIES"] ?? 1);
  const retries =
    Number.isInteger(configuredRetries) && configuredRetries >= 0
      ? Math.min(2, configuredRetries)
      : 1;
  const baseMs = positiveInt(process.env["AI_BACKOFF_BASE_MS"], 1000);
  const maxBackoffMs = positiveInt(process.env["AI_BACKOFF_MAX_MS"], 4000);
  const providerTimeoutMs = positiveInt(process.env["AI_PROVIDER_TIMEOUT_MS"], 8000);

  for (let attempt = 0; attempt <= retries && budget.remaining > 0; attempt++) {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0 || budget.signal?.aborted) {
      circuits.cancelProbe(circuitKey);
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new DOMException("Provider timeout", "TimeoutError")),
      Math.min(providerTimeoutMs, remaining),
    );
    const startedAt = Date.now();
    try {
      budget.remaining--;
      const signal = budget.signal
        ? AbortSignal.any([controller.signal, budget.signal])
        : controller.signal;
      const response = await provider.generate({ prompt, signal, requestId });
      signal.throwIfAborted();
      const parsed =
        response.rawFinishReason && response.rawFinishReason !== "stop"
          ? { ok: false as const, message: "Provider did not finish normally" }
          : parseCharacterOutput(response.text, true);
      const elapsedMs = Date.now() - startedAt;
      logAiEvent({
        event: "ai_provider_attempt",
        requestId,
        provider: provider.name,
        model: provider.model,
        attempt,
        elapsedMs,
        regenerated,
        outputValid: parsed.ok,
        ...(!parsed.ok ? { category: "invalid_output", reason: parsed.message } : {}),
      });
      if (parsed.ok) {
        circuits.recordSuccess(circuitKey);
        return parsed.character;
      }
      const transition = circuits.recordFailure(circuitKey);
      if (transition.opened)
        logAiEvent({
          event: "ai_circuit_transition",
          requestId,
          provider: provider.name,
          model: provider.model,
          from: "closed",
          to: "open",
          count: transition.count,
        });
      return "invalid_output";
    } catch (error) {
      if (budget.signal?.aborted) {
        circuits.cancelProbe(circuitKey);
        return null;
      }
      const providerError = toProviderError(error, {
        provider: provider.name,
        model: provider.model,
        requestId,
      });
      const elapsedMs = Date.now() - startedAt;
      const failure = providerError.status === 429 ? "provider_rate_limit" : null;
      logAiEvent({
        event: "ai_provider_attempt",
        requestId,
        provider: provider.name,
        model: provider.model,
        attempt,
        elapsedMs,
        regenerated,
        category: providerError.category,
        status: providerError.status,
      });
      if (!providerError.retryable) {
        circuits.recordConfigurationFailure(circuitKey);
        return null;
      }
      const transition = circuits.recordFailure(circuitKey);
      if (transition.opened)
        logAiEvent({
          event: "ai_circuit_transition",
          requestId,
          provider: provider.name,
          model: provider.model,
          from: "closed",
          to: "open",
          count: transition.count,
        });
      if (attempt >= retries || budget.remaining === 0 || circuits.getState(circuitKey) === "open")
        return failure;
      const jitter = Math.min(300, positiveInt(process.env["AI_BACKOFF_JITTER_MS"], 300));
      const waitMs =
        providerError.retryAfterMs ?? computeBackoffMs(attempt, baseMs, maxBackoffMs, jitter);
      if (waitMs >= deadlineAt - Date.now()) return failure;
      try {
        const retryDeadline = AbortSignal.timeout(Math.max(1, deadlineAt - Date.now()));
        await sleepWithSignal(
          waitMs,
          budget.signal ? AbortSignal.any([retryDeadline, budget.signal]) : retryDeadline,
        );
      } catch {
        return failure;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function generateWithGroq(
  input: GenerationInput,
  requestId: string,
  selection = resolveGeneration(input),
  requestSignal?: AbortSignal,
): Promise<GenerateResult> {
  if (!selection) {
    return {
      ok: false,
      category: "invalid_input",
      message: "Confira a edição e o nível do personagem.",
      requestId,
      retryable: false,
    };
  }

  const key = process.env["GROQ_API_KEY"]?.trim();
  const model = process.env["GROQ_MODEL"]?.trim();
  const cloudflareToken = process.env["CLOUDFLARE_API_TOKEN"]?.trim();
  const cloudflareAccountId = process.env["CLOUDFLARE_ACCOUNT_ID"]?.trim();
  const cloudflareModel = process.env["CLOUDFLARE_MODEL"]?.trim() || DEFAULT_CLOUDFLARE_MODEL;
  const providers: LlmProvider[] = [];
  if (key && model) providers.push(createGroqProvider(key, model, selection.profile));
  if (cloudflareToken && cloudflareAccountId)
    providers.push(
      createCloudflareProvider(
        cloudflareToken,
        cloudflareAccountId,
        cloudflareModel,
        selection.profile,
      ),
    );
  if (!providers.length) {
    return {
      ok: false,
      category: "configuration",
      message: "A criação por IA não está configurada.",
      requestId,
      retryable: false,
    };
  }

  const deadlineAt =
    Date.now() + Math.min(25_000, positiveInt(process.env["AI_REQUEST_DEADLINE_MS"], 25_000));
  const prompt = buildSystemPrompt(input, selection);
  let result: GenerateResult;
  for (const provider of providers) {
    result = await generateWithProvider(provider, input, selection, requestId, prompt, deadlineAt, {
      remaining: providers.length === 1 ? 2 : 1,
      signal: requestSignal,
    });
    if (result.ok || requestSignal?.aborted || Date.now() >= deadlineAt) return result;
  }
  return result!;
}

async function generateWithProvider(
  provider: LlmProvider,
  input: GenerationInput,
  selection: NonNullable<ReturnType<typeof resolveGeneration>>,
  requestId: string,
  prompt: string,
  deadlineAt: number,
  budget: { remaining: number; signal: AbortSignal | undefined },
): Promise<GenerateResult> {
  const { id, profile, validationMode } = selection;
  const first = await runProvider(provider, prompt, requestId, deadlineAt, budget);
  if (!first || typeof first === "string") {
    return {
      ok: false,
      category: first ?? "provider_unavailable",
      message:
        first === "provider_rate_limit"
          ? "A IA atingiu o limite de uso. Você pode tentar novamente mais tarde."
          : "A IA não conseguiu gerar uma ficha completa agora.",
      requestId,
      retryable: true,
    };
  }

  const logValidation = (
    validation: ReturnType<typeof validateCharacter>,
    regenerated: boolean,
  ) => {
    const errorCount = validation.violations.filter(({ severity }) => severity === "error").length;
    logAiEvent({
      event: "rpg_rule_validation",
      requestId,
      systemId: id,
      edition: profile.edition,
      provider: provider.name,
      validationMode,
      regenerated,
      errorCount,
      warningCount: validation.violations.length - errorCount,
      violationCodes: [...new Set(validation.violations.map(({ code }) => code))].join(","),
    });
  };

  let validation;
  if (
    (validationMode !== "block" || !profile.extra) &&
    (first.nivel !== input.level || (first.systemId !== undefined && first.systemId !== id))
  ) {
    return {
      ok: false,
      category: "invalid_output",
      message: "A IA devolveu um nível ou sistema diferente do solicitado.",
      requestId,
      retryable: true,
    };
  }
  if (validationMode !== "off" && profile.extra) {
    validation = validateCharacter(first, profile, input.level);
    logValidation(validation, false);
    if (validationMode === "block" && !validation.ok) {
      const corrected = await runProvider(
        provider,
        `${prompt}\n\nCORRIJA A FICHA COMPLETA\n${correctionFeedback(validation.violations)}`,
        requestId,
        deadlineAt,
        budget,
        true,
      );
      if (corrected && typeof corrected !== "string") {
        validation = validateCharacter(corrected, profile, input.level);
        logValidation(validation, true);
      }
      if (!validation.ok) {
        return {
          ok: false,
          category: "rule_validation",
          requestId,
          retryable: true,
          message:
            corrected === "provider_rate_limit"
              ? "A IA atingiu o limite de uso enquanto corrigia a ficha. Você pode escolher uma opção local ou tentar mais tarde."
              : "Não foi possível obter uma ficha compatível com as regras do sistema. Revise a ideia ou escolha uma opção inicial.",
        };
      }
    }
  }

  const {
    systemId: _id,
    edition: _edition,
    systemData: _data,
    ...common
  } = validation?.normalizedCharacter ?? first;
  return {
    ok: true,
    character: {
      ...common,
      systemId: id,
      ...(profile.id === id ? { edition: profile.edition } : {}),
      ...(validation?.normalizedCharacter.systemData
        ? { systemData: validation.normalizedCharacter.systemData }
        : {}),
      validationStatus: !validation
        ? "unchecked"
        : validation.violations.length
          ? "review"
          : "valid",
    },
    requestId,
    usedFallback: false,
    ...(validation?.violations.length ? { violations: validation.violations } : {}),
  };
}
