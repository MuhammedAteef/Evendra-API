import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { logger } from "../../utils/logger.js";
import {
    AIConfigurationError,
    AIInvalidResponseError,
    AIProviderError,
    AIQuotaExceededError,
    AITimeoutError,
    type AIProvider,
    type EmbeddingOptions,
    type EmbeddingTaskType,
} from "./ai-provider.interface.js";

export interface EmbedContentClient {
    models: {
        embedContent(params: {
            model: string;
            contents: string;
            config?: {
                taskType?: string;
                title?: string;
                outputDimensionality?: number;
                abortSignal?: AbortSignal;
            };
        }): Promise<{
            embeddings?: Array<{ values?: number[] }>;
        }>;
    };
}

export interface GeminiProviderConfig {
    apiKey?: string;
    model?: string;
    dimensions?: number;
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
    cacheTtlMs?: number;
    maxCacheEntries?: number;
    client?: EmbedContentClient;
}

interface CacheEntry {
    vector: number[];
    expiresAt: number;
}

const DEFAULT_MODEL = "gemini-embedding-001";
const DEFAULT_DIMENSIONS = 768;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_RETRY_DELAY_MS = 300;
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 500;

export class GeminiProvider implements AIProvider {
    public readonly name = "gemini";
    public readonly model: string;
    public readonly dimensions: number;

    private readonly apiKey?: string;
    private readonly timeoutMs: number;
    private readonly maxRetries: number;
    private readonly baseRetryDelayMs: number;
    private readonly cacheTtlMs: number;
    private readonly maxCacheEntries: number;
    private readonly cache = new Map<string, CacheEntry>();
    private client?: EmbedContentClient;

    constructor(config: GeminiProviderConfig = {}) {
        this.apiKey = config.apiKey?.trim() || undefined;
        this.model = config.model?.trim() || DEFAULT_MODEL;
        this.dimensions = config.dimensions ?? DEFAULT_DIMENSIONS;
        this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
        this.baseRetryDelayMs = config.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS;
        this.cacheTtlMs = config.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
        this.maxCacheEntries = config.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES;
        this.client = config.client;
    }

    public isConfigured(): boolean {
        return Boolean(this.client || this.apiKey);
    }

    public clearCache(): void {
        this.cache.clear();
    }

    public async generateEmbedding(
        text: string,
        taskType: EmbeddingTaskType | string = "RETRIEVAL_DOCUMENT",
        options?: EmbeddingOptions
    ): Promise<number[]> {
        const normalizedText = text.trim();
        if (!normalizedText) {
            throw new AIInvalidResponseError("Cannot generate an embedding for empty text");
        }

        const expectedDimensions = options?.outputDimensionality ?? this.dimensions;
        if (!Number.isInteger(expectedDimensions) || expectedDimensions <= 0) {
            throw new AIInvalidResponseError("Embedding outputDimensionality must be a positive integer");
        }

        const client = this.getClient();
        const cacheKey = this.buildCacheKey(normalizedText, taskType, expectedDimensions, options?.title);
        const cached = this.getCachedEmbedding(cacheKey);
        if (cached) {
            return [...cached];
        }

        let lastError: AIProviderError | undefined;

        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
            try {
                const vector = await this.invokeEmbedContent(
                    client,
                    normalizedText,
                    taskType,
                    expectedDimensions,
                    options?.title
                );
                this.setCachedEmbedding(cacheKey, vector);
                return [...vector];
            } catch (error) {
                const mapped = this.mapError(error);
                lastError = mapped;

                if (!mapped.retryable || attempt === this.maxRetries) {
                    logger.warn(
                        {
                            provider: this.name,
                            model: this.model,
                            taskType,
                            attempt: attempt + 1,
                            code: mapped.code,
                            statusCode: mapped.statusCode,
                        },
                        "Gemini embedding generation failed"
                    );
                    throw mapped;
                }

                const delayMs = this.baseRetryDelayMs * Math.pow(2, attempt);
                await sleep(delayMs);
            }
        }

        throw lastError ?? new AIProviderError("Failed to generate embedding", { code: "AI_UNKNOWN_ERROR" });
    }

    private getClient(): EmbedContentClient {
        if (this.client) {
            return this.client;
        }
        if (!this.apiKey) {
            throw new AIConfigurationError("GEMINI_API_KEY is not configured");
        }
        this.client = new GoogleGenAI({ apiKey: this.apiKey });
        return this.client;
    }

    private async invokeEmbedContent(
        client: EmbedContentClient,
        text: string,
        taskType: string,
        outputDimensionality: number,
        title?: string
    ): Promise<number[]> {
        const controller = new AbortController();
        let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

        const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => {
                controller.abort();
                reject(new AITimeoutError(`Gemini embedding request timed out after ${this.timeoutMs}ms`));
            }, this.timeoutMs);
        });

        try {
            const config: {
                taskType: string;
                outputDimensionality: number;
                abortSignal: AbortSignal;
                title?: string;
            } = {
                taskType,
                outputDimensionality,
                abortSignal: controller.signal,
            };

            if (title && taskType === "RETRIEVAL_DOCUMENT") {
                config.title = title;
            }

            const response = await Promise.race([
                client.models.embedContent({
                    model: this.model,
                    contents: text,
                    config,
                }),
                timeoutPromise,
            ]);

            return this.validateEmbeddingResponse(response, outputDimensionality);
        } finally {
            if (timeoutHandle) {
                clearTimeout(timeoutHandle);
            }
        }
    }

    private validateEmbeddingResponse(
        response: { embeddings?: Array<{ values?: number[] }> } | null | undefined,
        expectedDimensions: number
    ): number[] {
        const values = response?.embeddings?.[0]?.values;
        if (!Array.isArray(values) || values.length === 0) {
            throw new AIInvalidResponseError("Gemini response did not include embedding values");
        }

        if (values.length !== expectedDimensions) {
            throw new AIInvalidResponseError(
                `Expected ${expectedDimensions} embedding dimensions, received ${values.length}`
            );
        }

        for (let i = 0; i < values.length; i++) {
            if (typeof values[i] !== "number" || !Number.isFinite(values[i])) {
                throw new AIInvalidResponseError(`Embedding contains non-finite value at index ${i}`);
            }
        }

        return values;
    }

    private mapError(error: unknown): AIProviderError {
        if (error instanceof AIProviderError) {
            return error;
        }

        const err = error as { status?: number; statusCode?: number; code?: string; message?: string; name?: string } | undefined;
        const message = err?.message || "Unknown Gemini API error";
        const lowerMessage = message.toLowerCase();
        const status = err?.status ?? err?.statusCode;

        if (err?.name === "AbortError" || lowerMessage.includes("timeout") || lowerMessage.includes("timed out") || lowerMessage.includes("aborted")) {
            return new AITimeoutError("Gemini embedding request timed out", error);
        }

        if (
            status === 429 ||
            lowerMessage.includes("429") ||
            lowerMessage.includes("resource_exhausted") ||
            lowerMessage.includes("quota") ||
            lowerMessage.includes("rate limit")
        ) {
            return new AIQuotaExceededError("Gemini API quota or rate limit exceeded", error);
        }

        if (
            status === 401 ||
            status === 403 ||
            lowerMessage.includes("api key") ||
            lowerMessage.includes("permission_denied") ||
            lowerMessage.includes("unauthenticated")
        ) {
            return new AIProviderError("Gemini API authentication failed", {
                code: "AI_AUTH_ERROR",
                statusCode: 502,
                retryable: false,
                cause: error,
            });
        }

        const retryable =
            status === 500 ||
            status === 502 ||
            status === 503 ||
            status === 504 ||
            lowerMessage.includes("network") ||
            lowerMessage.includes("fetch failed") ||
            lowerMessage.includes("econnreset") ||
            lowerMessage.includes("etimedout") ||
            lowerMessage.includes("unavailable");

        return new AIProviderError(`Gemini embedding request failed: ${message}`, {
            code: retryable ? "AI_TRANSIENT_ERROR" : "AI_PROVIDER_ERROR",
            statusCode: 502,
            retryable,
            cause: error,
        });
    }

    private buildCacheKey(text: string, taskType: string, dimensions: number, title?: string): string {
        return createHash("sha256")
            .update(`${this.model}|${taskType}|${dimensions}|${title ?? ""}|${text}`)
            .digest("hex");
    }

    private getCachedEmbedding(key: string): number[] | null {
        const entry = this.cache.get(key);
        if (!entry) {
            return null;
        }
        if (entry.expiresAt <= Date.now()) {
            this.cache.delete(key);
            return null;
        }
        return entry.vector;
    }

    private setCachedEmbedding(key: string, vector: number[]): void {
        if (this.cacheTtlMs <= 0 || this.maxCacheEntries <= 0) {
            return;
        }
        if (this.cache.size >= this.maxCacheEntries) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey) {
                this.cache.delete(oldestKey);
            }
        }
        this.cache.set(key, {
            vector: [...vector],
            expiresAt: Date.now() + this.cacheTtlMs,
        });
    }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
