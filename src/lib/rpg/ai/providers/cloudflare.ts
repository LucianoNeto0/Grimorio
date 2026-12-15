import { createOpenAiCompatibleProvider } from "./openaiCompatible";
import { groqSchemaForProfile } from "../groqSchema";
import type { RpgSystemProfile } from "../../systems/types";

export const DEFAULT_CLOUDFLARE_MODEL = "@cf/openai/gpt-oss-120b";

export function createCloudflareProvider(
  apiToken: string,
  accountId: string,
  model: string = DEFAULT_CLOUDFLARE_MODEL,
  profile?: RpgSystemProfile,
) {
  if (!/^[A-Za-z0-9_-]+$/.test(accountId)) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID has an invalid format");
  }
  return createOpenAiCompatibleProvider({
    name: "cloudflare",
    model,
    apiKey: apiToken,
    baseUrl: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1`,
    maxTokensField: "max_tokens",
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
