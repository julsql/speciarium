# Speciarium web app

React + TypeScript app of [Speciarium](../README.md), built with Vite, with Leaflet maps. The interface
is in French.

## Features

- Species catalogue, map, photo upload and retrospective

## Getting started

### Prerequisites

Node.js 24, and the [API](../backend/README.md) running.

### Installation

From `frontend/`:

```bash
npm ci
```

### Run

```bash
npm run dev       # http://localhost:5173
npm run build     # type check, production build and pre-rendering
npm run preview
```

## Configuration

| Variable | Default | Role |
| --- | --- | --- |
| `BACKEND_URL` | `http://localhost:8000` | Target of the `/api`, `/media` and `/ws` proxy (development) |

## Tests

```bash
npm run lint    # ESLint + i18n checks
npx tsc -b
npm test
```
