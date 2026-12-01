import { z } from "zod";
import { env } from "../config/env.js";

const pingResponse = z.object({
  success: z.literal(true),
  service: z.string().min(1),
  version: z.string().min(1),
});

type AiServiceStatus = "healthy" | "disabled" | "timeout" | "unavailable";

export async function checkAiService(requestId: string): Promise<AiServiceStatus> {
  const { AI_SERVICE_URL, INTERNAL_API_KEY, AI_SERVICE_TIMEOUT_MS } = env;
  if (!AI_SERVICE_URL || !INTERNAL_API_KEY) {
    return "disabled";
  }

  const signal = AbortSignal.timeout(AI_SERVICE_TIMEOUT_MS);
  try {
    const response = await fetch(new URL("/api/v1/internal/ping", AI_SERVICE_URL), {
      headers: {
        Accept: "application/json",
        "X-Internal-API-Key": INTERNAL_API_KEY,
        "X-Request-ID": requestId,
      },
      redirect: "error",
      signal,
    });

    if (!response.ok) {
      await response.body?.cancel();
      return "unavailable";
    }

    return pingResponse.safeParse(await response.json()).success
      ? "healthy"
      : "unavailable";
  } catch {
    return signal.aborted ? "timeout" : "unavailable";
  }
}
