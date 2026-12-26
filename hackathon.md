# Release Evidence Room — Build Break Week 2

**The problem.** A green checklist does not tell a reviewer what the docs actually say, which incident blocked the release, or who made the decision. The room puts those three records in one place without conflating them.

**Design.** The light, MCPay-inspired workspace uses warm paper, white panels, fine rules, a single cobalt action color, and compact status colors. Host Grotesk gives release titles a distinct editorial voice; Geist carries reading text; JetBrains Mono makes statuses, identifiers, and UTC event timestamps easy to scan. The failure is visible without hiding passing checks.

## Run locally

Requires Node.js 22+ and npm.

```sh
npm ci
npm run dev
```

Visit http://localhost:3000. No login or vendor keys are needed. Local rooms are stored in `.data/evidence-room.json` across server restarts; run one server process per local data directory. This is a shared demo workspace, not an authenticated production release gate. Do not enter private information.

- **Convex:** Run `npx convex dev` to configure a deployment and set `NEXT_PUBLIC_CONVEX_URL`. This switches room storage to indexed Convex tables and subscribes the workspace to room changes. Local rooms are not migrated. Rebuild for a production server after changing the public URL.
- **Firecrawl:** Set server-only `FIRECRAWL_API_KEY` to call Firecrawl's markdown scrape API. Without it, the scan fetches public HTML and extracts quoted paragraphs with source URLs. Live sources are labeled with the adapter used. Quoting is not independent verification of what a source claims.
- **Sentry:** Set server-only `SENTRY_DSN` to send the synthetic checkout error as a Sentry event. Without it, the same fixture is captured locally. The room's incident ID, count, and retry resolution are a demo rollup, not a read or write of the corresponding remote Sentry issue.

## 90-second walkthrough

1. Open **Checkout Idempotency & Webhook Retry**. See three passing checks alongside the failed Sentry check.
2. Select **Retry Failed Check**, then **Verify Retry**. The rail records both steps and the resolved fixture stays on screen.
3. Assign a reviewer, enter a rationale, and choose **Approve Release** (or choose **Hold Release** without waiting for verification).
4. Copy or open the **Evidence Receipt**. Source quotations, incident state, and the human decision appear in separate sections. The permalink reflects current room state, and its SHA-256 fingerprint covers the displayed record rather than authenticating the reviewer.
5. Try **Auth Session Rotation** for a signed-off example, or paste a public docs URL and follow the full pending → running → failed → retried → verified path.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run start -- -p 3000
```

## Live integration verification

- **Convex (`CONVEX LIVE`):** Deployed `convex/schema.ts` and `convex/rooms.ts` with indexes (`rooms.by_room_id`, `checks.by_room`, `evidence.by_room`, `events.by_room`) to `https://effervescent-dalmatian-871.convex.cloud`. Verified `GET /api/rooms` seeded 3 rooms and persisted newly scanned rooms (`room_count: 3 -> 4`) in Convex, with the `CONVEX LIVE` badge rendered on `/`.
- **Firecrawl (`LIVE FIRECRAWL`):** Switched the adapter to Firecrawl v2 (`POST https://api.firecrawl.dev/v2/scrape`) and verified `POST /api/extract` against `https://docs.convex.dev/home`, returning 5 verbatim `LIVE FIRECRAWL` evidence quotes persisted into the live Convex room.
