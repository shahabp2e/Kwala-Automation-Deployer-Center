# Kwala Automation

Production dashboard for deploying and monitoring Kwala blockchain workflows.

## Stack

- **Frontend** — Next.js 14 (App Router, TypeScript, Tailwind CSS)
- **Backend** — Express.js (TypeScript, SQLite via libsql)
- **Blockchain** — ethers.js v6, Kwala EVM network

## Project Structure

```
kwala-automation/
├── backend/          # Express API server (port 3001)
│   ├── src/
│   │   ├── index.ts          # Routes & SSE
│   │   ├── deployService.ts  # Deploy logic & wallet
│   │   ├── db.ts             # SQLite (history, stats)
│   │   ├── yamlProcessor.ts  # YAML pre-processing
│   │   └── workflowState.ts  # In-memory state
│   └── .env.example
├── frontend/         # Next.js dashboard (port 3000)
│   ├── app/          # Pages & API proxy routes
│   ├── components/   # UI components
│   └── .env.example
├── config/
│   ├── config.example.json   # ← copy to config.json and fill in
│   └── credentials.json      # ← create manually (never committed)
└── data/
    └── yaml_workflows/       # Place your .yaml workflow files here
```

## Setup

### 1. Config files

```bash
cp config/config.example.json config/config.json
# Fill in your RPC URL, contract address, API base URLs
```

Create `config/credentials.json`:
```json
{
  "deployer": {
    "privateKey": "0xYOUR_PRIVATE_KEY"
  }
}
```

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open **http://localhost:3000**

## Features

- Deploy single or all workflows with one click
- Real-time console logs via SSE
- Auto wallet recharge when balance is low
- Deployment history with per-run logs
- YAML upload (drag & drop or paste)
- SQLite-backed stats & charts
