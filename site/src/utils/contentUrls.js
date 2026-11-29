const invalidUrlCharacters = /[\\\s]/;

export function internalUrl(value) {
    if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")
        || invalidUrlCharacters.test(value)) return undefined;
    return value;
}

export function mediaUrl(value) {
    if (internalUrl(value)) return value;
    if (typeof value !== "string" || invalidUrlCharacters.test(value) || !value.startsWith("https://")) {
        return undefined;
    }

    try {
        const parsed = new URL(value);
        return parsed.hostname && !parsed.username && !parsed.password ? value : undefined;
    } catch {
        return undefined;
    }
}
