# Speciarium web app

React + TypeScript single-page application of [Speciarium](../README.md), built with Vite, with
Leaflet maps. The interface is in French.

## Prerequisites

Node.js 24, and the [API](../backend/README.md) running.

## Run

From `frontend/`:

```bash
npm ci
npm run dev       # http://localhost:5173
npm run build     # type check, production build and pre-rendering
npm run preview
```

The dev server proxies `/api`, `/media` and `/ws` to `http://localhost:8000` (override with
`BACKEND_URL`).

## Tests

```bash
npm run lint    # ESLint + i18n (missing / unused keys, hardcoded strings)
npx tsc -b
npm test
```
