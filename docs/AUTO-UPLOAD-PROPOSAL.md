# Proposal: automatic DareHop upload from GitHub releases (8 Dec 2026, not built yet)

> Copied from the claude.ai project "Game EcoSystem" (claude/darehop-auto-upload-proposal.md) on 2026-12-08.

Goal: publishing a GitHub release `<slug>@<x.y.z>` uploads the build to DareHop, waits for the 6 checks, sets the Coin packages and submits it for review, with no person or AI in between. Review and release stay with ops.

DareHop's developer routes accept only a Better Auth **cookie session** (`requireDeveloper` → `requireUser` → `auth.api.getSession`, `apps/api/src/http.ts`), so DareHop first needs **developer API tokens**.

## Part A — DareHop: developer API tokens (about one day)
- **Table** `developer_api_tokens` (migration 021): id, developer_id, created_by, name, prefix, token_hash (SHA-256; the token is never stored), scopes, game_ids (null = all), created_at, last_used_at, expires_at (30/90/365 days), revoked_at. Token format `dht_<prefix>_<32 random>`, shown once.
- **Scopes:** `games:read` (GET games, versions), `versions:write` (POST `/dev/games/:id/versions`), `versions:submit` (POST `/dev/versions/:id/submit`), `coins:write` (GET/PUT `/dev/games/:id/coin-packages`). Everything else stays cookie-only.
- **Auth:** `requireDeveloper(req, { scope })` accepts `Authorization: Bearer dht_…`, same studio rules as today (approved, not closed; inactive can't upload), checks scope and game; actor = `created_by` "via API token <name>"; `last_used_at`; rate limit 30/min, uploads 10/hour.
- **Endpoints (cookie only):** GET/POST `/dev/api-tokens`, DELETE `/dev/api-tokens/:id`. Ops: list and revoke a studio's tokens.
- **Console:** Settings → API tokens (create with name, scopes, games, expiry; copy once; list; revoke). Docs page "Upload from CI".
- **Tests:** create/list/revoke; expired, revoked, wrong scope, other studio's game, outside `game_ids`; upload/submit/coin-packages with a token; cookie routes refuse tokens; rate limit.

## Part B — this repo: upload step in `release.yml` (2–3 hours after A)
- Repo secret `DAREHOP_TOKEN`; variables `DAREHOP_API_URL` (the console's `/api` base) and `DAREHOP_AUTO_UPLOAD=true`. Optional GitHub environment "darehop" with the owner as required reviewer.
- Each game's `package.json` → `"darehop": { …, "gameId": "<DareHop game id>" }`.
- `scripts/darehop-upload.mjs <slug> <zip>`: GET the game → POST the version (multipart `version` + `file`; 409 = already uploaded) → poll `GET /dev/versions/:id` every 5 s up to 5 min, stop on a failed check → if `COIN_PACKS.md` differs from the console, PUT the full list (names retired packages) → POST submit → job summary.
- Only people with write access can create releases, so only they can upload. Revoking the token stops all uploads.

## Open questions
1. Token expiry default 90 days?
2. Set Coin packages automatically on release, or only report differences?
3. An approval click before upload, or fully automatic?
4. Is the test site's API reachable from GitHub's servers?
5. DareHop's code is not in a repo Claude can push to: add it to a session, or deliver Part A as a patch.
