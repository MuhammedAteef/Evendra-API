export type EmbeddingTaskType =
    | "RETRIEVAL_DOCUMENT"
    | "RETRIEVAL_QUERY"
    | "SEMANTIC_SIMILARITY"
    | "CLASSIFICATION"
    | "CLUSTERING";

export interface EmbeddingOptions {
    title?: string;
    outputDimensionality?: number;
}

export interface AIProvider {
    readonly name: string;
    readonly model: string;
    readonly dimensions: number;
    generateEmbedding(
        text: string,
        taskType: EmbeddingTaskType | string,
        options?: EmbeddingOptions
    ): Promise<number[]>;
    isConfigured(): boolean;
}

export class AIProviderError extends Error {
    public readonly code: string;
    public readonly statusCode: number;
    public readonly retryable: boolean;

    constructor(
        message: string,
        options: {
            code: string;
            statusCode?: number;
            retryable?: boolean;
            cause?: unknown;
        }
    ) {
        super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
        this.name = "AIProviderError";
        this.code = options.code;
        this.statusCode = options.statusCode ?? 502;
        this.retryable = options.retryable ?? false;
        Error.captureStackTrace(this, this.constructor);
    }
}

export class AIConfigurationError extends AIProviderError {
    constructor(message: string) {
        super(message, { code: "AI_NOT_CONFIGURED", statusCode: 503, retryable: false });
        this.name = "AIConfigurationError";
    }
}

export class AIQuotaExceededError extends AIProviderError {
    constructor(message = "AI embedding quota or rate limit exceeded", cause?: unknown) {
        super(message, { code: "AI_QUOTA_EXCEEDED", statusCode: 429, retryable: true, cause });
        this.name = "AIQuotaExceededError";
    }
}

export class AITimeoutError extends AIProviderError {
    constructor(message = "AI embedding request timed out", cause?: unknown) {
        super(message, { code: "AI_TIMEOUT", statusCode: 504, retryable: true, cause });
        this.name = "AITimeoutError";
    }
}

export class AIInvalidResponseError extends AIProviderError {
    constructor(message = "AI provider returned an invalid embedding response", cause?: unknown) {
        super(message, { code: "AI_INVALID_RESPONSE", statusCode: 502, retryable: false, cause });
        this.name = "AIInvalidResponseError";
    }
}
