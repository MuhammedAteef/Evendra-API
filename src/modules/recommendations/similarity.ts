export const isValidEmbedding = (
    value: unknown,
    expectedLength?: number
): value is number[] => {
    if (!Array.isArray(value) || value.length === 0) {
        return false;
    }

    if (expectedLength !== undefined && value.length !== expectedLength) {
        return false;
    }

    for (let i = 0; i < value.length; i++) {
        if (typeof value[i] !== "number" || !Number.isFinite(value[i])) {
            return false;
        }
    }

    return true;
};

export const cosineSimilarity = (a: readonly number[], b: readonly number[]): number | null => {
    if (a.length === 0 || b.length === 0 || a.length !== b.length) {
        return null;
    }

    let dotProduct = 0;
    let magnitudeASquared = 0;
    let magnitudeBSquared = 0;

    for (let i = 0; i < a.length; i++) {
        const valA = a[i];
        const valB = b[i];

        if (!Number.isFinite(valA) || !Number.isFinite(valB)) {
            return null;
        }

        dotProduct += valA * valB;
        magnitudeASquared += valA * valA;
        magnitudeBSquared += valB * valB;
    }

    if (magnitudeASquared === 0 || magnitudeBSquared === 0) {
        return null;
    }

    const similarity = dotProduct / (Math.sqrt(magnitudeASquared) * Math.sqrt(magnitudeBSquared));

    if (!Number.isFinite(similarity)) {
        return null;
    }

    return Math.max(-1, Math.min(1, similarity));
};

export interface ScoredCandidate<T> {
    item: T;
    similarity: number;
}

export const rankBySimilarity = <T>(
    queryEmbedding: readonly number[],
    candidates: readonly T[],
    getEmbedding: (item: T) => unknown,
    limit: number
): ScoredCandidate<T>[] => {
    if (!isValidEmbedding(queryEmbedding) || limit <= 0) {
        return [];
    }

    const scored: ScoredCandidate<T>[] = [];

    for (const item of candidates) {
        const candidateEmbedding = getEmbedding(item);
        if (!isValidEmbedding(candidateEmbedding, queryEmbedding.length)) {
            continue;
        }

        const similarity = cosineSimilarity(queryEmbedding, candidateEmbedding);
        if (similarity === null) {
            continue;
        }

        scored.push({ item, similarity });
    }

    scored.sort((a, b) => b.similarity - a.similarity);

    return scored.slice(0, limit);
};
