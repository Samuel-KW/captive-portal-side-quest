export interface PortalResponse {
	clientState: "NOT_AUTHORIZED" | "AUTHORIZED" | "UNKNOWN"
	ipAddress: string
}

export interface PortalStatusResponse extends PortalResponse {
	authType?: "none" | string
	zoneid?: number
	sessionId?: string
	authenticated_via?: string
	userName?: string
	startTime?: number
	macAddress?: string | null
	packets_in?: number
	packets_out?: number
	bytes_in?: number
	bytes_out?: number
	last_accessed?: number
	acc_session_timeout?: number | null
	acc_idle_timeout?: number | null
	ipAddresses?: string[]	
}

export interface PortalLogonResponse extends PortalResponse {
    zoneid: string
    authenticated_via: string
    userName: string // anonymous@x.x.x.x
    macAddress: string | null,
    startTime: number,
    sessionId: string,
}

export interface PortalLogoffResponse extends PortalResponse {
	clientState: "UNKNOWN"
}

export type PortalResponses = PortalStatusResponse | PortalLogonResponse | PortalLogoffResponse;

export async function portalRequest(action: 'status' | 'logon' | 'logoff', timeoutMs: number, user = '', password = ''): Promise<PortalResponses> {
	const controller = new AbortController();
	const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
	try {
		const response = await fetch(`/api/captiveportal/access/${action}/`, {
			method: 'POST',
			credentials: 'same-origin',
			cache: 'no-store',
			headers: { 'Accept': 'application/json' },
			body: new URLSearchParams({ user, password }),
			signal: controller.signal,
		});
		if (!response.ok) throw new Error(`Portal HTTP ${response.status}`);
		const data: unknown = await response.json();
		if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid portal response');
		
		return data as PortalResponses;
	} finally {
		window.clearTimeout(timeout);
	}
}

// OPNsense supplies a host/path rather than a complete URL in redirurl.
// TODO verify is redirect is nessesary
export function redirectTarget(locationHref: string): string | null {
	const raw = new URL(locationHref).searchParams.get('redirurl');
	if (!raw || /[\x00-\x20\\]/.test(raw) || raw.startsWith('/')) return null;
	try {
		const target = new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`);
		if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password || !target.hostname) return null;
		// Reject other URL schemes, while accepting ordinary host:port redirects.
		if (/^[a-z][a-z\d+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw) && !/^[^/:?#]+:\d+(?:[/?#]|$)/.test(raw)) return null;
		target.searchParams.set('refresh', '');
		return target.href;
	} catch { return null; }
}
