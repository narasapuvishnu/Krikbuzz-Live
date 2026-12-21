# Krikbuzz Live — System Architecture

## 1. High-Level Overview

```text
+-------------------+       HTTPS / WSS       +-------------------------+
|   React + Vite    | <---------------------> |   Express + ws Server   |
|  (PWA / Tailwind) |                         |  (Simulator + AI + API) |
+-------------------+                         +-------------------------+
                                                |                     |
                                                v                     v
                                         +-------------+       +-------------+
                                         |  MongoDB    |       |    Redis    |
                                         | (Authorit.) |       | (Pub/Sub +  |
                                         +-------------+       |  Locks/RL)  |
                                         +-------------+       +-------------+
```

## 2. Walkthrough Questions

### 1. How does a reconnecting client receive missed deliveries without missing or duplicating any ball?
1. The client tracks `lastSeqRef` (the highest `seq` successfully applied) and reconnects to `/ws?matchId=demo&since=<lastSeq>`.
2. The server registers the connection in `replay` mode and captures the current `latestSeq` watermark from MongoDB.
3. Any live deliveries arriving while replay is in progress are buffered in-memory for that connection.
4. The server queries MongoDB for all `Ball` documents with `seq > since && seq <= watermark` in ascending order and sends them.
5. The server flushes buffered deliveries with `seq > watermark` in ascending order, skipping any `seq <= lastSentSeq`, and switches the connection to `live` mode.

### 2. How does the application prevent AI hallucinations?
- **Ball Commentary**: Only validated `BallEventDTO` fields (`striker`, `bowler`, `runs`, `isWicket`, `teamScore`, `wickets`, `overs`) are passed to the LLM with a strict single-sentence system prompt, plus a deterministic fallback.
- **Ask the Match**: Statistics (top scorer, most wickets, CRR, target, sixes, strike rate) are computed deterministically from MongoDB `Ball` and `Match` records. Unsupported or prompt-injection queries are refused with `"I don't have enough match data to answer that question accurately."`
- **Moderation**: Deterministic regex/spam checks run before optional AI JSON moderation (`{ allowed, reason }`).

### 3. What breaks first at 100,000 concurrent fans?
At 100,000 concurrent WebSocket connections, the primary bottlenecks are:
1. **Per-connection memory & OS file descriptors**: 100k open sockets on a single Node.js process will exhaust memory and `ulimit`/ephemeral ports; horizontal scaling behind a Layer-4/Layer-7 load balancer is required.
2. **Event serialization & fan-out**: Serializing JSON once per message (instead of per client) and avoiding blocking the event loop is critical.
3. **Slow clients & backpressure**: Clients on poor networks fill `ws.bufferedAmount`; our hub drops frames above 1 MB to protect server memory.
4. **Reconnection storms**: If all 100k clients disconnect simultaneously, exponential backoff with jitter prevents thundering-herd `GET /balls` / `since` replay queries against MongoDB.
5. **Redis Pub/Sub & MongoDB replay load**: Read replicas or caching recent balls in Redis sorted sets would be needed to offload MongoDB during mass reconnects.

*(Note: The current implementation is load-tested for 50 concurrent clients, not 100,000.)*

### 4. How do Redis and multiple WebSocket instances improve scalability?
- **Pub/Sub Fan-Out**: The simulator persists each ball to MongoDB and publishes to `match:events:<matchId>`. Every backend instance subscribes and forwards to its local WebSocket clients.
- **Distributed Rate Limiting**: Chat rate limits (5 messages / 10s) use Redis sorted sets (`ZREMRANGEBYSCORE` + `ZCARD`) so limits hold across all instances.
- **MongoDB as Source of Truth**: Redis Pub/Sub is ephemeral; MongoDB remains the durable store for `/ws?since=...` and `GET /api/matches/:id/balls?since=...` replay.

### 5. How are predictions locked and scored reliably?
- **Locking**: `submitPrediction` checks `Ball.exists({ matchId, matchCycleId, innings, over })` so predictions lock as soon as the first delivery (even an illegal wide/no-ball) of that over occurs.
- **Duplicate Prevention**: A unique compound index `{ userId, matchId, matchCycleId, innings, over }` on `Prediction` prevents concurrent duplicate submissions at the database level.
- **Idempotent Scoring**: `scoreCompletedOver` atomically transitions `Prediction` documents using `findOneAndUpdate({ _id, status: 'pending' }, { $set: { status: 'scored', ... } })`, ensuring an over can never award points twice.

### 6. How are simulator duplication and concurrent updates prevented?
When Redis is enabled, `CricketSimulator` acquires a short-TTL leader lock (`SET lock:simulator:demo <instanceId> PX <ttl> NX`) before ticking, ensuring only one backend instance generates deliveries at a time.
