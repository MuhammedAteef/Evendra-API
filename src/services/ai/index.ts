import { env } from "../../config/enviroment.js";
import type { AIProvider } from "./ai-provider.interface.js";
import { GeminiProvider } from "./gemini.provider.js";

let activeProvider: AIProvider | null = null;

export const getAIProvider = (): AIProvider => {
    if (!activeProvider) {
        activeProvider = new GeminiProvider({
            apiKey: env.GEMINI_API_KEY,
            model: env.GEMINI_EMBEDDING_MODEL,
            dimensions: env.GEMINI_EMBEDDING_DIMENSIONS,
            timeoutMs: env.GEMINI_TIMEOUT_MS,
        });
    }
    return activeProvider;
};

export const setAIProvider = (provider: AIProvider | null): void => {
    activeProvider = provider;
};

export * from "./ai-provider.interface.js";
