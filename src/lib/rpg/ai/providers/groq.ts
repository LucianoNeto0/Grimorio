import { createOpenAiCompatibleProvider } from "./openaiCompatible";
import { groqSchemaForProfile } from "../groqSchema";
import type { RpgSystemProfile } from "../../systems/types";

export function createGroqProvider(apiKey: string, model: string, profile?: RpgSystemProfile) {
  return createOpenAiCompatibleProvider({
    name: "groq",
    model,
    apiKey,
    baseUrl: "https://api.groq.com/openai/v1",
    maxTokensField: "max_completion_tokens",
    jsonObject: false,
    jsonSchema: true,
    responseFormat: {
      type: "json_schema",
      json_schema: {
        name: "grimorio_character",
        strict: true,
        schema: groqSchemaForProfile(profile),
      },
    },
    extraBody: { reasoning_effort: "low" },
  });
}
