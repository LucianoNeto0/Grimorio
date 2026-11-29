import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

import { reserveAiRequest } from "./ai/rateLimit";
import { generateWithGroq } from "./ai/orchestrator";
import type { GenerateResult } from "./ai/types";
import { resolveGeneration } from "./systems/registry";
import { SYSTEM_IDS } from "./systems/types";

export type { GeneratedCharacter } from "./ai/types";

const InputSchema = z
  .object({
    idea: z.string().trim().min(3).max(1200),
    system: z.string().trim().max(60).optional(),
    systemId: z.enum(SYSTEM_IDS).optional(),
    edition: z.string().trim().min(1).max(60).optional(),
    level: z.number().int().min(1).max(30).default(1),
  })
  .strict();

export const generateCharacter = createServerFn({ method: "POST" })
  .validator((data: unknown) => data)
  .handler(async ({ data }): Promise<GenerateResult> => {
    const requestId = crypto.randomUUID();
    const parsed = InputSchema.safeParse(data);
    const selection = parsed.success ? resolveGeneration(parsed.data) : null;
    if (!parsed.success || !selection) {
      return {
        ok: false,
        category: "invalid_input",
        message: "Confira a ideia, o sistema e o nível do personagem.",
        requestId,
        retryable: false,
      };
    }

    if (
      process.env["AI_GENERATION_ENABLED"] === "false" ||
      (process.env["VERCEL_ENV"] === "preview" && process.env["AI_ALLOW_PREVIEW"] !== "true") ||
      import.meta.env.VITE_ENABLE_AI === "false"
    ) {
      return {
        ok: false,
        category: "configuration",
        message: "A criação com IA está desativada neste ambiente.",
        requestId,
        retryable: false,
      };
    }

    const reservation = await reserveAiRequest();
    if (!reservation.ok) {
      console.info(
        JSON.stringify({ event: "ai_request_rejected", requestId, category: reservation.category }),
      );
      return {
        ok: false,
        category: reservation.category,
        message:
          reservation.category === "rate_limit"
            ? "O Grimório atingiu o limite de criações com IA para este período. Tente novamente mais tarde."
            : "A criação com IA está temporariamente indisponível. Tente novamente mais tarde.",
        requestId,
        retryable: reservation.retryable,
      };
    }

    try {
      return await generateWithGroq(parsed.data, requestId, selection, getRequest().signal);
    } catch {
      console.error(JSON.stringify({ event: "ai_request_failed", requestId, category: "unknown" }));
      return {
        ok: false,
        category: "unknown",
        message:
          "A criação com IA está temporariamente indisponível. Você pode tentar novamente ou continuar manualmente.",
        requestId,
        retryable: true,
      };
    }
  });
