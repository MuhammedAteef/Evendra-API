export interface RecommendationCacheStore<T> {
    get(key: string): T | null;
    set(key: string, value: T, ttlMs?: number): void;
    deleteByPrefix(prefix: string): void;
    clear(): void;
}

interface CacheEntry<T> {
    value: T;
    expiresAt: number;
}

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 1000;

/**
 * Bounded in-memory TTL cache.
 * Implements RecommendationCacheStore so it can later be replaced by Redis.
 */
export class InMemoryRecommendationCache<T> implements RecommendationCacheStore<T> {
    private readonly store = new Map<string, CacheEntry<T>>();
    private readonly defaultTtlMs: number;
    private readonly maxEntries: number;

    constructor(defaultTtlMs: number = DEFAULT_TTL_MS, maxEntries: number = DEFAULT_MAX_ENTRIES) {
        this.defaultTtlMs = defaultTtlMs;
        this.maxEntries = maxEntries;
    }

    public get(key: string): T | null {
        const entry = this.store.get(key);
        if (!entry) {
            return null;
        }
        if (entry.expiresAt <= Date.now()) {
            this.store.delete(key);
            return null;
        }
        return entry.value;
    }

    public set(key: string, value: T, ttlMs: number = this.defaultTtlMs): void {
        if (ttlMs <= 0 || this.maxEntries <= 0) {
            return;
        }
        if (this.store.size >= this.maxEntries && !this.store.has(key)) {
            const oldestKey = this.store.keys().next().value;
            if (oldestKey !== undefined) {
                this.store.delete(oldestKey);
            }
        }
        this.store.set(key, {
            value,
            expiresAt: Date.now() + ttlMs,
        });
    }

    public deleteByPrefix(prefix: string): void {
        for (const key of this.store.keys()) {
            if (key.startsWith(prefix)) {
                this.store.delete(key);
            }
        }
    }

    public clear(): void {
        this.store.clear();
    }
}
