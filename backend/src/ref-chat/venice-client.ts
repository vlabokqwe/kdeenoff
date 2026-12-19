/**
 * Minimal OpenAI-compatible client for Venice.ai (`https://api.venice.ai/api/v1`).
 * Uses standard Web `fetch` and `AbortController` so it compiles in both NestJS and Worker targets.
 */

export const VENICE_API_BASE = "https://api.venice.ai/api/v1";

export interface VeniceChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface VeniceModelInfo {
  id: string;
  name: string;
  type: string;
  uncensored: boolean;
  traits: string[];
  contextTokens: number | null;
}

export interface VeniceChatResult {
  ok: boolean;
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  error?: string;
  status?: number;
}

const UNCENSORED_RE = /uncensored|dolphin|abliterated|lust|heretic|unfiltered/i;

export async function listVeniceModels(
  apiKey: string,
): Promise<{ ok: true; models: VeniceModelInfo[]; defaultUncensored: string } | { ok: false; error: string }> {
  const key = String(apiKey || "").trim();
  if (!key) return { ok: false, error: "Venice API key is not configured" };

  const headers = {
    authorization: `Bearer ${key}`,
    accept: "application/json",
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const [modelsRes, traitsRes] = await Promise.all([
      fetch(`${VENICE_API_BASE}/models?type=text`, { headers, signal: ctrl.signal }),
      fetch(`${VENICE_API_BASE}/models/traits?type=text`, { headers, signal: ctrl.signal }).catch(() => null),
    ]);

    if (!modelsRes.ok) {
      const bodyText = await modelsRes.text().catch(() => "");
      const hint = bodyText ? `: ${bodyText.slice(0, 180)}` : "";
      return { ok: false, error: `Venice API returned ${modelsRes.status}${hint}` };
    }

    const modelsJson = (await modelsRes.json()) as {
      data?: Array<{
        id?: string;
        type?: string;
        model_spec?: {
          name?: string;
          traits?: string[];
          availableContextTokens?: number;
          capabilities?: {
            supportsResponseSchema?: boolean;
            supportsFunctionCalling?: boolean;
          };
        };
      }>;
    };

    const traitToModelId: Record<string, string> = {};
    if (traitsRes && traitsRes.ok) {
      const traitsJson = (await traitsRes.json()) as { data?: Record<string, string> };
      if (traitsJson?.data && typeof traitsJson.data === "object") {
        for (const [trait, modelId] of Object.entries(traitsJson.data)) {
          if (typeof modelId === "string" && modelId.trim()) {
            traitToModelId[trait] = modelId.trim();
          }
        }
      }
    }

    const modelTraitsMap = new Map<string, Set<string>>();
    for (const [trait, modelId] of Object.entries(traitToModelId)) {
      let set = modelTraitsMap.get(modelId);
      if (!set) {
        set = new Set();
        modelTraitsMap.set(modelId, set);
      }
      set.add(trait);
    }

    const rawList = Array.isArray(modelsJson?.data) ? modelsJson.data : [];
    const models: VeniceModelInfo[] = [];
    for (const row of rawList) {
      const id = String(row?.id || "").trim();
      if (!id) continue;
      const type = String(row?.type || "text").toLowerCase();
      if (type && type !== "text") continue;
      const specTraits = Array.isArray(row?.model_spec?.traits)
        ? row.model_spec!.traits!.map((t) => String(t || "").trim()).filter(Boolean)
        : [];
      const mappedTraits = Array.from(modelTraitsMap.get(id) || []);
      const allTraits = Array.from(new Set([...specTraits, ...mappedTraits]));
      const name = String(row?.model_spec?.name || id).trim();
      const uncensored =
        allTraits.some((t) => UNCENSORED_RE.test(t) || t === "most_uncensored") ||
        UNCENSORED_RE.test(id) ||
        UNCENSORED_RE.test(name);
      const ctx = Number(row?.model_spec?.availableContextTokens);
      models.push({
        id,
        name,
        type: type || "text",
        uncensored,
        traits: allTraits,
        contextTokens: Number.isFinite(ctx) && ctx > 0 ? ctx : null,
      });
    }

    models.sort((a, b) => {
      if (a.uncensored !== b.uncensored) return a.uncensored ? -1 : 1;
      const aMost = a.traits.includes("most_uncensored") ? 1 : 0;
      const bMost = b.traits.includes("most_uncensored") ? 1 : 0;
      if (aMost !== bMost) return bMost - aMost;
      return a.id.localeCompare(b.id);
    });

    const defaultUncensored =
      traitToModelId.most_uncensored ||
      models.find((m) => m.uncensored)?.id ||
      models[0]?.id ||
      "venice-uncensored";

    return { ok: true, models, defaultUncensored };
  } catch (err) {
    const msg = (err as Error)?.name === "AbortError" ? "Venice API request timed out" : String((err as Error)?.message || err);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function sendVeniceCompletion(
  apiKey: string,
  payload: Record<string, unknown>,
): Promise<VeniceChatResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`${VENICE_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        content: "",
        model: String(payload.model || ""),
        promptTokens: 0,
        completionTokens: 0,
        status: res.status,
        error: `Venice HTTP ${res.status}${errText ? `: ${errText.slice(0, 220)}` : ""}`,
      };
    }

    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{
        message?: { content?: string };
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
      };
    };

    const rawContent = String(data?.choices?.[0]?.message?.content || "").trim();
    const cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    return {
      ok: true,
      content: cleaned,
      model: String(data?.model || payload.model || ""),
      promptTokens: Math.max(0, Math.trunc(Number(data?.usage?.prompt_tokens) || 0)),
      completionTokens: Math.max(0, Math.trunc(Number(data?.usage?.completion_tokens) || 0)),
    };
  } catch (err) {
    const msg =
      (err as Error)?.name === "AbortError"
        ? "Venice chat completion timed out"
        : String((err as Error)?.message || err);
    return {
      ok: false,
      content: "",
      model: String(payload.model || ""),
      promptTokens: 0,
      completionTokens: 0,
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callVeniceChat(opts: {
  apiKey: string;
  model: string;
  messages: VeniceChatMessage[];
  temperature?: number;
  maxTokens?: number;
}): Promise<VeniceChatResult> {
  const apiKey = String(opts.apiKey || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      content: "",
      model: opts.model,
      promptTokens: 0,
      completionTokens: 0,
      error: "missing_venice_api_key",
    };
  }

  const model = String(opts.model || "venice-uncensored").trim() || "venice-uncensored";
  const basePayload: Record<string, unknown> = {
    model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.92,
    top_p: 0.95,
    max_tokens: opts.maxTokens ?? 550,
    venice_parameters: {
      include_venice_system_prompt: false,
      enable_web_search: "off",
      disable_thinking: true,
      strip_thinking_response: true,
    },
  };

  const first = await sendVeniceCompletion(apiKey, basePayload);
  if (first.ok) return first;

  // Retry once with minimal venice_parameters if the selected model rejects newer flags
  if (
    first.status === 400 &&
    /venice_parameters|disable_thinking|strip_thinking_response|enable_web_search/i.test(
      first.error || "",
    )
  ) {
    return sendVeniceCompletion(apiKey, {
      ...basePayload,
      venice_parameters: {
        include_venice_system_prompt: false,
      },
    });
  }

  return first;
}

export function extractJsonFromLlm(raw: string): unknown {
  let s = String(raw || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();
  if (!s) return null;

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  if (fenceMatch) s = fenceMatch[1].trim();

  const tryParse = (candidate: string): unknown | undefined => {
    try {
      return JSON.parse(candidate);
    } catch {
      // Repair common trailing commas emitted by open-weight models
      const repaired = candidate.replace(/,\s*([}\]])/g, "$1");
      try {
        return JSON.parse(repaired);
      } catch {
        return undefined;
      }
    }
  };

  const direct = tryParse(s);
  if (direct !== undefined) return direct;

  const objStart = s.indexOf("{");
  const objEnd = s.lastIndexOf("}");
  if (objStart >= 0 && objEnd > objStart) {
    const parsed = tryParse(s.slice(objStart, objEnd + 1));
    if (parsed !== undefined) return parsed;
  }

  const arrStart = s.indexOf("[");
  const arrEnd = s.lastIndexOf("]");
  if (arrStart >= 0 && arrEnd > arrStart) {
    const parsed = tryParse(s.slice(arrStart, arrEnd + 1));
    if (parsed !== undefined) return parsed;
  }

  return null;
}

export interface VeniceAccountBalanceInfo {
  accessPermitted: boolean;
  apiTier: string;
  balances: {
    usd: number | null;
    diem: number | null;
    bundledCredits: number | null;
  };
  keyExpiration: string;
  nextEpochBegins: string;
}

export interface VeniceRemoteKeyInfo {
  id: string;
  description: string;
  apiKeyType: "ADMIN" | "INFERENCE" | string;
  lastSixChars: string;
  createdAt: string;
  expiresAt: string;
  consumptionLimits: {
    usd: number | null;
    diem: number | null;
  };
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export async function getVeniceRateLimitsAndBalances(
  apiKey: string,
): Promise<{ ok: true; info: VeniceAccountBalanceInfo } | { ok: false; error: string; status?: number }> {
  const key = String(apiKey || "").trim();
  if (!key) return { ok: false, error: "Venice API key is not configured" };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const res = await fetch(`${VENICE_API_BASE}/api_keys/rate_limits`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${key}`,
        accept: "application/json",
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        error: `Venice HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 180)}` : ""}`,
      };
    }
    const json = (await res.json()) as {
      data?: {
        accessPermitted?: boolean;
        apiTier?: { id?: string } | string;
        balances?: {
          USD?: number;
          DIEM?: number;
          BUNDLED_CREDITS?: number;
          usd?: number;
          diem?: number;
          bundledCredits?: number;
        };
        keyExpiration?: string | null;
        nextEpochBegins?: string | null;
      };
    };
    const d = json?.data ?? {};
    const bal = d.balances ?? {};
    const apiTier =
      typeof d.apiTier === "string"
        ? d.apiTier
        : String(d.apiTier?.id || "");
    return {
      ok: true,
      info: {
        accessPermitted: d.accessPermitted !== false,
        apiTier,
        balances: {
          usd: toNullableNumber(bal.USD ?? bal.usd),
          diem: toNullableNumber(bal.DIEM ?? bal.diem),
          bundledCredits: toNullableNumber(bal.BUNDLED_CREDITS ?? bal.bundledCredits),
        },
        keyExpiration: String(d.keyExpiration || ""),
        nextEpochBegins: String(d.nextEpochBegins || ""),
      },
    };
  } catch (err) {
    const msg =
      (err as Error)?.name === "AbortError"
        ? "Venice balance check timed out"
        : String((err as Error)?.message || err);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function listVeniceApiKeys(
  adminKey: string,
): Promise<{ ok: true; keys: VeniceRemoteKeyInfo[] } | { ok: false; error: string; status?: number }> {
  const key = String(adminKey || "").trim();
  if (!key) return { ok: false, error: "Venice Admin API key is not configured" };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const res = await fetch(`${VENICE_API_BASE}/api_keys`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${key}`,
        accept: "application/json",
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        error: `Venice HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 180)}` : ""}`,
      };
    }
    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        description?: string;
        apiKeyType?: string;
        last6Chars?: string;
        lastSixChars?: string;
        createdAt?: string;
        expiresAt?: string | null;
        consumptionLimits?: { usd?: number | null; diem?: number | null };
        consumptionLimit?: { usd?: number | null; diem?: number | null };
      }>;
    };
    const rawList = Array.isArray(json?.data) ? json.data : [];
    const keys: VeniceRemoteKeyInfo[] = [];
    for (const row of rawList) {
      const id = String(row?.id || "").trim();
      if (!id) continue;
      const limits = row?.consumptionLimits ?? row?.consumptionLimit ?? {};
      keys.push({
        id,
        description: String(row?.description || "").trim(),
        apiKeyType: String(row?.apiKeyType || "INFERENCE").toUpperCase(),
        lastSixChars: String(row?.lastSixChars ?? row?.last6Chars ?? "").trim(),
        createdAt: String(row?.createdAt || ""),
        expiresAt: String(row?.expiresAt || ""),
        consumptionLimits: {
          usd: toNullableNumber(limits.usd),
          diem: toNullableNumber(limits.diem),
        },
      });
    }
    return { ok: true, keys };
  } catch (err) {
    const msg =
      (err as Error)?.name === "AbortError"
        ? "Venice key list request timed out"
        : String((err as Error)?.message || err);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function postCreateVeniceKey(
  adminKey: string,
  body: Record<string, unknown>,
): Promise<
  | {
      ok: true;
      id: string;
      apiKey: string;
      description: string;
      lastSixChars: string;
      expiresAt: string;
    }
  | { ok: false; error: string; status?: number }
> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(`${VENICE_API_BASE}/api_keys`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        error: `Venice HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 220)}` : ""}`,
      };
    }
    const json = (await res.json()) as {
      data?: {
        id?: string;
        apiKey?: string;
        description?: string;
        last6Chars?: string;
        lastSixChars?: string;
        expiresAt?: string | null;
      };
    };
    const d = json?.data ?? {};
    const apiKey = String(d.apiKey || "").trim();
    const id = String(d.id || "").trim();
    if (!apiKey) {
      return { ok: false, error: "Venice API did not return a plaintext apiKey in the response." };
    }
    return {
      ok: true,
      id,
      apiKey,
      description: String(d.description || body.description || ""),
      lastSixChars: String(d.lastSixChars ?? d.last6Chars ?? "").trim() || apiKey.slice(-6),
      expiresAt: String(d.expiresAt || body.expiresAt || ""),
    };
  } catch (err) {
    const msg =
      (err as Error)?.name === "AbortError"
        ? "Venice key creation timed out"
        : String((err as Error)?.message || err);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function createVeniceInferenceKey(
  adminKey: string,
  opts: {
    description: string;
    expiresAtIso?: string;
    usdLimit?: number;
    diemLimit?: number;
  },
): Promise<
  | {
      ok: true;
      id: string;
      apiKey: string;
      description: string;
      lastSixChars: string;
      expiresAt: string;
    }
  | { ok: false; error: string; status?: number }
> {
  const key = String(adminKey || "").trim();
  if (!key) return { ok: false, error: "Venice Admin API key is not configured" };

  const baseBody: Record<string, unknown> = {
    apiKeyType: "INFERENCE",
    description: String(opts.description || "KDeenOff Ref Chat Auto").slice(0, 100),
  };

  if (opts.expiresAtIso) {
    baseBody.expiresAt = opts.expiresAtIso;
  }

  const limitObj: Record<string, number> = {};
  if (typeof opts.usdLimit === "number" && Number.isFinite(opts.usdLimit) && opts.usdLimit > 0) {
    limitObj.usd = Number(opts.usdLimit.toFixed(2));
  }
  if (typeof opts.diemLimit === "number" && Number.isFinite(opts.diemLimit) && opts.diemLimit > 0) {
    limitObj.diem = Number(opts.diemLimit.toFixed(4));
  }
  const hasLimits = Object.keys(limitObj).length > 0;
  if (hasLimits) {
    baseBody.consumptionLimit = limitObj;
    baseBody.limitPeriod = "MONTH";
  }

  const first = await postCreateVeniceKey(key, baseBody);
  if (first.ok) return first;

  // Retry once on schema quirks around consumptionLimit / limitPeriod / expiresAt
  if (
    (first.status === 400 || first.status === 422) &&
    /consumptionLimit|limitPeriod|expiresAt|date|invalid/i.test(first.error || "")
  ) {
    const retryBody: Record<string, unknown> = {
      apiKeyType: "INFERENCE",
      description: baseBody.description,
    };
    if (opts.expiresAtIso) {
      retryBody.expiresAt = opts.expiresAtIso.slice(0, 10);
    }
    if (hasLimits) {
      retryBody.consumptionLimit = limitObj;
    }
    const second = await postCreateVeniceKey(key, retryBody);
    if (second.ok) return second;

    if (
      (second.status === 400 || second.status === 422) &&
      hasLimits &&
      /consumptionLimit|limitPeriod|invalid/i.test(second.error || "")
    ) {
      const thirdBody: Record<string, unknown> = {
        apiKeyType: "INFERENCE",
        description: baseBody.description,
        consumptionLimits: limitObj,
        ...(opts.expiresAtIso ? { expiresAt: opts.expiresAtIso.slice(0, 10) } : {}),
      };
      return postCreateVeniceKey(key, thirdBody);
    }
    return second;
  }

  return first;
}

export async function revokeVeniceApiKey(
  adminKey: string,
  keyId: string,
): Promise<{ ok: true } | { ok: false; error: string; status?: number }> {
  const key = String(adminKey || "").trim();
  const id = String(keyId || "").trim();
  if (!key) return { ok: false, error: "Venice Admin API key is not configured" };
  if (!id) return { ok: false, error: "Key ID is required" };

  const attempt = async (withBody: boolean) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8500);
    try {
      const url = withBody
        ? `${VENICE_API_BASE}/api_keys`
        : `${VENICE_API_BASE}/api_keys?id=${encodeURIComponent(id)}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: {
          authorization: `Bearer ${key}`,
          accept: "application/json",
          ...(withBody ? { "content-type": "application/json" } : {}),
        },
        ...(withBody ? { body: JSON.stringify({ id }) } : {}),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        return {
          ok: false as const,
          status: res.status,
          error: `Venice HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 180)}` : ""}`,
        };
      }
      return { ok: true as const };
    } catch (err) {
      const msg =
        (err as Error)?.name === "AbortError"
          ? "Venice revoke request timed out"
          : String((err as Error)?.message || err);
      return { ok: false as const, error: msg };
    } finally {
      clearTimeout(timer);
    }
  };

  const first = await attempt(false);
  if (first.ok) return first;
  if (first.status === 400) return attempt(true);
  return first;
}
