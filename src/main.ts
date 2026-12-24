import { config } from './config.js';
import { transition, canConnect, parseGameMessage } from './gate.js';
import type { GateState, GateEvent } from './gate.js';
import { portalRequest, redirectTarget, type PortalStatusResponse } from './api.js';
import { themes, selectTheme } from './themes.js';
import { fingerprint } from './util.js';

function element<T extends HTMLElement = HTMLElement>(id: string): T {
	const node = document.getElementById(id);
	if (!node) throw new Error(`Missing portal element: ${id}`);
	return node as T;
}
const frame = element<HTMLIFrameElement>('game');
const form = element<HTMLFormElement>('connect-form');
const connect = element<HTMLButtonElement>('connect');
const retry = element<HTMLButtonElement>('retry');
const disconnect = element<HTMLButtonElement>('disconnect');
const credentials = element('credentials');
const username = form.elements.namedItem('user') as HTMLInputElement;
const password = form.elements.namedItem('password') as HTMLInputElement;
const error = element('error');
const gameOrigin = new URL(config.gameUrl).origin;
if (gameOrigin === location.origin) throw new Error('The activity must use a separate origin.');

type Session = 'checking' | 'unknown' | 'anonymous' | 'credentials' | 'authorized';
let session: Session = 'checking';
let state: GateState = 'loading';
let busy = false;
let gameStarted = false;
let timer: number | undefined;
let loadedAt = 0;
let startedAt = 0;
let redirecting = false;

function applyTheme() {
	const id = selectTheme(new Date());
	const theme = themes[id];
	document.documentElement.dataset.theme = id;
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.color);
}

function showError(message = '') {
	error.textContent = message;
	error.hidden = !message;
}

function setStatus(message: string) {
	const status = element('status-title');
	if (status.textContent !== message) status.textContent = message;
}

function render() {
	const authorized = session === 'authorized';
	const eligible = session === 'anonymous' || session === 'credentials';
	const gateOpen = canConnect(state);
	const completed = state === 'completed';
	element('game-section').hidden = !gameStarted || authorized;
	form.hidden = !eligible || !gateOpen;
	retry.hidden = session !== 'unknown';
	disconnect.hidden = !authorized || redirecting;
	connect.disabled = busy || !eligible || !gateOpen;
	retry.disabled = busy;
	disconnect.disabled = busy;
	const needsCredentials = session === 'credentials';
	credentials.hidden = !needsCredentials;
	username.disabled = password.disabled = !needsCredentials || busy;
	username.required = password.required = needsCredentials;
	const label = busy ? 'Connecting…' : completed ? 'Connect to Wi-Fi' : 'Skip & connect';
	if (connect.firstChild) connect.firstChild.textContent = `${label} `;
	const showCover = state === 'loading' || state === 'load-timeout';
	element('game-cover').hidden = !showCover;
	element('game-stage').dataset.state = state;
	frame.tabIndex = showCover ? -1 : 0;
	frame.inert = showCover || authorized;
	if (showCover) frame.setAttribute('aria-hidden', 'true'); else frame.removeAttribute('aria-hidden');
	element('loading-dots').hidden = state !== 'loading';
	const coverTitle = element('cover-title');
	const coverText = state === 'load-timeout' ? 'Activity unavailable' : 'Loading activity…';
	if (coverTitle.textContent !== coverText) coverTitle.textContent = coverText;

	if (authorized) setStatus(redirecting ? 'Connected. Redirecting…' : busy ? 'Disconnecting…' : 'Connected to Wi-Fi');
	else if (session === 'checking') setStatus('Checking connection…');
	else if (session === 'unknown') setStatus(''); // The error message explains the problem.
	else if (busy) setStatus('Connecting…');
	else if (completed) setStatus('Activity complete');
	else if (gateOpen) setStatus('');
	else setStatus('Skip available shortly');
}

function clearTimer() { window.clearTimeout(timer); timer = undefined; }
function schedule(deadline: number, event: GateEvent) {
	clearTimer();
	timer = window.setTimeout(() => dispatch(event), Math.max(0, deadline - Date.now()));
}
function dispatch(event: GateEvent) {
	if (!gameStarted || session === 'authorized') return;
	const previous = state;
	state = transition(state, event);
	if (state === previous) return;
	clearTimer();
	if (state === 'playing') {
		loadedAt = Date.now();
		schedule(loadedAt + config.playTimeoutMs, 'PLAY_TIMEOUT');
	}
	render();
}

function receiveMessage(event: MessageEvent<unknown>) {
	if (!gameStarted || event.origin !== gameOrigin || event.source !== frame.contentWindow) return;
	// Handle elapsed deadlines before accepting a delayed message (e.g. backgrounded mini-browser).
	checkDeadline();
	const message = parseGameMessage(event.data);
	if (message) dispatch(message);
}
function checkDeadline() {
	if (state === 'loading' && Date.now() >= startedAt + config.loadTimeoutMs) dispatch('LOAD_TIMEOUT');
	if (state === 'playing' && Date.now() >= loadedAt + config.playTimeoutMs) dispatch('PLAY_TIMEOUT');
}
function startGame() {
	if (gameStarted) return;
	gameStarted = true;
	window.addEventListener('message', receiveMessage);
	document.addEventListener('visibilitychange', checkDeadline);
	window.addEventListener('pageshow', checkDeadline);
	startedAt = Date.now();
	schedule(startedAt + config.loadTimeoutMs, 'LOAD_TIMEOUT');
	frame.src = `${config.gameUrl}?seed=${fingerprint}`;
}
function stopGame() {
	clearTimer();
	gameStarted = false;
	window.removeEventListener('message', receiveMessage);
	document.removeEventListener('visibilitychange', checkDeadline);
	window.removeEventListener('pageshow', checkDeadline);
	frame.removeAttribute('src');
}

async function checkSession() {
	if (busy) return;
	busy = true;
	session = 'checking';
	showError();
	render();
	try {
		const data = await portalRequest('status', config.apiTimeoutMs) as PortalStatusResponse;
		if (data.clientState === 'AUTHORIZED') { session = 'authorized'; stopGame(); }
		else if (typeof data.authType === 'string') {
			session = data.authType === 'none' ? 'anonymous' : 'credentials';
			startGame();
		} else throw new Error('Missing authentication type');
	} catch {
		session = 'unknown';
		// Keep the activity independent of an unavailable portal API.
		startGame();
		showError('Could not reach the network service. Please try again.');
	} finally { busy = false; render(); }
}

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	if (busy || !canConnect(state) || (session !== 'anonymous' && session !== 'credentials')) return;
	const requiresCredentials = session === 'credentials';
	const user = requiresCredentials ? username.value : '';
	const secret = requiresCredentials ? password.value : '';
	busy = true;
	showError();
	render();
	try {
		const data = await portalRequest('logon', config.apiTimeoutMs, user, secret);
		if (data.clientState !== 'AUTHORIZED') {
			showError(requiresCredentials ? 'Sign-in failed. Check your username and password.' : 'Wi-Fi sign-in failed. Please try again.');
			return;
		}
		session = 'authorized';
		stopGame();
		const target = redirectTarget(location.href);
		if (target) {
			redirecting = true;
			render();
			location.assign(target);
		}
	} catch {
		showError('Unable to reach the network service. Please try again.');
	} finally { password.value = ''; busy = false; render(); }
});
retry.addEventListener('click', () => void checkSession());
disconnect.addEventListener('click', async () => {
	if (busy || session !== 'authorized') return;
	busy = true;
	showError();
	render();
	try { await portalRequest('logoff', config.apiTimeoutMs); location.reload(); }
	catch { showError('Could not disconnect. Please try again.'); }
	finally { busy = false; render(); }
});

applyTheme();
// Query OPNsense first so an already-authorized guest never loads the activity.
void checkSession();
