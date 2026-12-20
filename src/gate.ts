export type GateState = 'loading' | 'playing' | 'load-timeout' | 'play-timeout' | 'completed';
export type GateEvent = 'LOADED' | 'COMPLETED' | 'LOAD_TIMEOUT' | 'PLAY_TIMEOUT';

export function transition(state: GateState, event: GateEvent): GateState {
	if (state === 'completed') return state;
	if (event === 'COMPLETED') return 'completed';
	if (state === 'loading') {
		if (event === 'LOADED') return 'playing';
		if (event === 'LOAD_TIMEOUT') return 'load-timeout';
	}
	if (state === 'playing' && event === 'PLAY_TIMEOUT') return 'play-timeout';
	if (state === 'load-timeout' && event === 'LOADED') return 'play-timeout';
	return state;
}

export function canConnect(state: GateState): boolean {
	return state === 'load-timeout' || state === 'play-timeout' || state === 'completed';
}

export function parseGameMessage(data: unknown): 'LOADED' | 'COMPLETED' | null {
	const value = typeof data === 'object' && data !== null && 'type' in data ? data.type : data;
	return value === 'LOADED' || value === 'COMPLETED' ? value : null;
}
