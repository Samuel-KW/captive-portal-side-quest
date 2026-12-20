# captive-portal-side-quest

A fun dependency-free captive portal for OPNsense. The only development dependencies are TypeScript and Vite.

## Development

Install Node.js 22.13 or later, then:

```sh
npm install
npm run dev
npm run build
```

The production output is `dist/`. Zip the **contents** of this directory for OPNsense.

## Configure OPNsense

Go to **Services > Captive Portal > Administration > Templates**. Upload the ZIP as a new custom template.

## Game contract

Send a message **from the game iframe** after the game is loaded and another on completion:

```ts
// If you know the origin, use that instead of a wildcard
window.parent.postMessage('LOADED', '*');
window.parent.postMessage('COMPLETED', '*');
```