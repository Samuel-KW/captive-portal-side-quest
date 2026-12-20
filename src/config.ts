/// <reference types="vite/client" />
export const config = {
	gameUrl: import.meta.env.VITE_GAME_URL,
	loadTimeoutMs: 5000,
	playTimeoutMs: 15000,
	apiTimeoutMs: 8000,
} as const;
