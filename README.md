# Simple Solana Indexer

Nest-based Solana indexer for a single program. It loads an Anchor IDL, decodes matching instructions from chain data, stores indexed transactions in Postgres through Kysely, and exposes a small HTTP API for reads.

## What Runs Here

This service supports three runtime modes:

- `api`: serve health and transaction endpoints only
- `indexer`: run the indexing loop only
- `both`: run the API and indexer in one process

That split is the main operating model of this repo. The same codebase can be used as a local dev server, a dedicated indexer worker, or a combined service for small deployments.

## Architecture

### End-to-End Data Flow

The service has one write path and one read path:

1. The indexer resolves the Anchor IDL from a local file or on-chain IDL account.
2. The indexer selects a bounded input set, either a signature range or a slot range.
3. The Solana module fetches confirmed transactions from the configured RPC endpoint.
4. Each transaction is filtered to the target program and decoded against the loaded IDL.
5. The persistence layer writes one transaction record plus its decoded instruction rows into Postgres.
6. The API reads those persisted rows back out and serves them through the `/transactions` endpoints.

The important boundary is that Solana RPC is only used on the ingestion side. API reads never go back to chain; they operate entirely on the indexed Postgres state.

### Module Responsibilities

- `src/main.ts` is the runtime entrypoint. It chooses whether the process starts the API server, the indexer loop, or both.
- `src/app.module.ts` is the composition root. It wires shared modules so the same application graph can support read-only, write-only, or combined execution.
- `src/modules/config` validates environment variables with Zod and converts deployment input into strongly typed runtime config.
- `src/modules/solana` owns blockchain-facing concerns: RPC client setup, IDL loading, program identification, and decoding raw instruction data into named IDL instructions with parsed arguments.
- `src/modules/indexing` orchestrates ingestion. It turns the configured signature range or slot range into work, fetches transactions, invokes decoding, and hands normalized results to persistence.
- `src/modules/persistence` owns Postgres access through Kysely, including migrations and repository-style writes and reads.
- `src/modules/transactions` is the read model used by the HTTP layer. It provides query methods for listing transactions, applying filters, and fetching a single indexed transaction.
- `src/apps/api` exposes the read model over HTTP and keeps transport concerns separate from indexing and storage logic.
- `src/modules/logger` provides the shared service logging used across both runtime modes.

This split keeps ingestion concerns isolated from query serving. The indexer can evolve around RPC and decoding behavior, while the API remains a thin layer over already-materialized database state.

### Storage Design

Postgres is the system of record for indexed output. The schema is designed around two levels of data:

- transaction-level fields such as signature, slot, signer, block time, success state, and the raw Solana transaction payload
- decoded instruction-level fields such as instruction name, instruction index, and parsed instruction arguments

That shape matches how the service is queried. A client can fetch a transaction as one logical document, while the storage layer still keeps instruction rows structured enough for filtering by instruction name and related metadata.

The database is intentionally the only persistent state in the system:

- the indexer does not maintain a separate queue or cache
- replayability comes from rerunning the indexer for a chosen signature set or slot range
- the API depends on stored indexed rows, not live RPC calls

Operationally, this means the service behaves like a bounded backfill indexer plus a read API on top of the resulting dataset. If you need to reindex, you change the input range and write a fresh view of chain data into Postgres.

## Quick Start

Install dependencies and build once:

```bash
pnpm install
pnpm build
```

Set the required environment:

```bash
export DATABASE_URL="postgres://postgres:postgres@localhost:5432/indexer"
export SOLANA_RPC_URL="https://your-solana-rpc"
```

Choose one indexing input mode:

```bash
export INDEXER_SIGNATURE_FROM="older-boundary-signature"
export INDEXER_SIGNATURE_TO="newer-boundary-signature"
unset INDEXER_SLOT_FROM
unset INDEXER_SLOT_TO
```

or:

```bash
export INDEXER_SLOT_FROM="312345000"
export INDEXER_SLOT_TO="312345999"
unset INDEXER_SIGNATURE_FROM
unset INDEXER_SIGNATURE_TO
```

Choose one IDL source:

```bash
export SOLANA_IDL_PATH="./idl.json"
```

or:

```bash
export SOLANA_IDL_ACCOUNT="<anchor-idl-account-address>"
unset SOLANA_IDL_PATH
```

Then start the mode you need:

```bash
pnpm start -- api
pnpm start -- indexer
pnpm start -- both
```

For iterative local development, use the watch scripts:

```bash
pnpm start:api
pnpm start:indexer
pnpm start:both
```

## Configuration Reference

Required:

```bash
export DATABASE_URL="postgres://postgres:postgres@localhost:5432/indexer"
export SOLANA_RPC_URL="https://your-solana-rpc"
```

For `APP_MODE=indexer` and `APP_MODE=both`, choose exactly one indexing input:

```bash
export INDEXER_SIGNATURE_FROM="older-boundary-signature"
export INDEXER_SIGNATURE_TO="newer-boundary-signature"
```

or:

```bash
export INDEXER_SLOT_FROM="312345000"
export INDEXER_SLOT_TO="312345999"
```

IDL source, exactly one:

```bash
export SOLANA_IDL_PATH="./idl.json"
```

or:

```bash
export SOLANA_IDL_ACCOUNT="<anchor-idl-account-address>"
```

Optional:

```bash
export PROGRAM_ID="<override-program-id-if-not-present-in-idl>"
```

`PROGRAM_ID` is only needed when the loaded IDL does not include `address`.

Runtime mode is selected via CLI argument: `pnpm start -- api`, `pnpm start -- indexer`, or `pnpm start -- both`.

## Running With Docker Compose

```bash
export SOLANA_RPC_URL="https://your-solana-rpc"
export INDEXER_SLOT_FROM="312345000"
export INDEXER_SLOT_TO="312345999"
docker compose up --build
```

The compose stack starts Postgres plus the app container. The app defaults to `APP_MODE=both`, runs migrations during startup, exposes the API on `http://localhost:3000`, and begins indexing in the same process.

To use an on-chain IDL account with Docker Compose instead of the bundled `idl.json`, explicitly disable the file path default and provide the account address:

```bash
export SOLANA_RPC_URL="https://your-solana-rpc"
export INDEXER_SLOT_FROM="312345000"
export INDEXER_SLOT_TO="312345999"
export SOLANA_IDL_PATH=""
export SOLANA_IDL_ACCOUNT="<anchor-idl-account-address>"
docker compose up --build
```

## HTTP Surface

Health check:

```bash
curl http://localhost:3000/health
```

Fetch one indexed transaction:

```bash
curl http://localhost:3000/transactions/5h6x...
```

List indexed transactions:

```bash
curl "http://localhost:3000/transactions"
```

Filter by instruction name:

```bash
curl "http://localhost:3000/transactions?instructionName=buy"
```

Filter by signer:

```bash
curl "http://localhost:3000/transactions?signer=8fjP..."
```

Paginate forward:

```bash
curl "http://localhost:3000/transactions?limit=20&cursorSignature=5h6x...&cursorSlot=312345678"
```

Example payload:

```json
{
  "signature": "5h6x...",
  "slot": "312345678",
  "signer": "8fjP...",
  "success": true,
  "blockTime": "2026-03-27T10:15:30.000Z",
  "rawTransaction": {},
  "decodedInstructions": [
    {
      "instructionName": "buy",
      "instructionIndex": 0,
      "args": {}
    }
  ]
}
```

## Code Map

- `src/main.ts`: selects `api`, `indexer`, or `both`
- `src/app.module.ts`: assembles the application root
- `src/apps/api`: HTTP controllers and API module
- `src/modules/config`: environment parsing and validation with Zod
- `src/modules/persistence`: database access, repositories, and migrations
- `src/modules/solana`: RPC access, IDL loading, and instruction decoding
- `src/modules/indexing`: indexing flow and backfill polling
- `src/modules/transactions`: read-side transaction queries
- `src/modules/logger`: shared logging setup
