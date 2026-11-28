# ATELIER

A multi-category e-commerce web application built with two independent applications:

- `frontend/` — Next.js (App Router, TypeScript, Tailwind CSS)
- `backend/` — Node.js & Express.js (TypeScript)

## Project Structure

```text
ATELIER/
├── frontend/          # Next.js App Router application
├── backend/           # Express.js TypeScript REST API
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js `>=20.0.0`
- npm `>=10.0.0`

## Getting Started

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Available scripts:
- `npm run dev` — Start development server with Nodemon + `tsx`
- `npm run build` — Compile TypeScript to `dist/`
- `npm start` — Run compiled production server (`dist/server.js`)
- `npm run typecheck` — Run TypeScript type checking

The API server runs on `http://localhost:5000` by default.
Health check: `GET http://localhost:5000/api/v1/health`

### 2. Frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

The web application runs on `http://localhost:3000` by default.
