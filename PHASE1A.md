# Phase 1A: Local PostgreSQL catalog foundation

This phase creates the local catalog schema and import tooling. It does not change the storefront API or frontend. All operational scripts load the existing `.env` through Node.js 24's native `--env-file=.env` option. Never put production credentials in this file.

## Local configuration

Set `PGHOST=localhost`, `PGPORT=5432`, and `PGDATABASE=double_dot_phase1_test` in `.env`, plus your local `PGUSER` and `PGPASSWORD`. `database.json` contains fixed, credential-free target defaults. The connection helper rejects configuration outside that local target, then checks `current_database()`, `inet_server_port()`, and `inet_server_addr()` on the actual connection. Only the expected database on loopback (`127.0.0.1`, `::1`, or IPv4-mapped loopback) is accepted.

## Commands (Windows PowerShell)

Run these from the project root in a normal Windows terminal. The scripts fail closed if the live SQL identity check fails.

```powershell
npm run phase1a:connection
npm run phase1a:migrate
npm run phase1a:import
npm run phase1a:verify
npm run test
npm run test:db
```

The database-backed test command requires the migration to have been run. Its fixture writes, idempotency check, reviewed-record conflict fixture, and validation rollback are enclosed in transactions and rolled back. It uses a random fixture ID and never updates an existing product.

## Migration safety

The migration creates only `products`, `product_audiences`, `product_colors`, `product_variants`, `product_images`, `product_recommendations`, and `product_unconfirmed_fields`. Rollback issues non-cascading drops for those seven tables only, in dependency order. If an unrelated object depends on one, PostgreSQL refuses the drop. The `phase1a_migrations` ledger is owned by the migration tool and is retained by rollback; unrelated database objects are not targeted.

## Import safeguards

The importer validates the complete 19-product source catalog before opening its transaction. It stores the original source as JSONB plus the original key list, so missing keys remain distinguishable from explicit nulls. Rupee values become integer paise. Imported products are drafts; no variants are created and no stock is assumed. Images retain their input filenames and positions.

An existing product is skipped only when it is still a Phase 1A draft, has the importer marker and exact source hash, and its child rows match the source mapping. Any other existing ID, reviewed status, changed source, or inconsistent child data causes a conflict and transaction rollback. The importer never updates an existing product.
