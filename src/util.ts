function dailyFingerprint () {
    const values = [
        new Date().toISOString().slice(0, 10),
        navigator.userAgent,
        screen.width,
        screen.height,
        screen.colorDepth,
        navigator.platform,
    ];

    const input = values.join("|");

    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }

    return (hash >>> 0).toString(16).padStart(8, "0");
}

export const fingerprint = dailyFingerprint();