import WebSocket from 'ws';

const WS_URL = process.env.WS_URL || 'ws://localhost:5000/ws?matchId=demo';
const CLIENT_COUNT = 50;
const TEST_DURATION_MS = 10_000;

interface ClientRecord {
  id: number;
  seqs: number[];
  duplicates: number;
  latencies: number[];
}

async function runLoadTest() {
  console.log(`Connecting ${CLIENT_COUNT} WebSocket clients to ${WS_URL}...`);
  const records: ClientRecord[] = [];
  const sockets: WebSocket[] = [];

  for (let i = 0; i < CLIENT_COUNT; i++) {
    const rec: ClientRecord = { id: i, seqs: [], duplicates: 0, latencies: [] };
    records.push(rec);

    const ws = new WebSocket(WS_URL);
    sockets.push(ws);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type?: string; seq?: number; timestamp?: string };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        if (rec.seqs.includes(msg.seq)) {
          rec.duplicates++;
        } else {
          rec.seqs.push(msg.seq);
        }
        if (msg.timestamp) {
          rec.latencies.push(Math.max(0, Date.now() - new Date(msg.timestamp).getTime()));
        }
      }
    });
  }

  await new Promise((r) => setTimeout(r, TEST_DURATION_MS));

  // Test reconnection & replay on first 5 clients
  for (let i = 0; i < 5; i++) {
    const lastSeq = records[i].seqs[records[i].seqs.length - 1] ?? 0;
    sockets[i].close();
    await new Promise((r) => setTimeout(r, 2500));
    const reconnected = new WebSocket(`${WS_URL}&since=${lastSeq}`);
    await new Promise<void>((resolve) => {
      reconnected.on('open', () => setTimeout(() => { reconnected.close(); resolve(); }, 2500));
    });
  }

  sockets.forEach((s) => s.close());

  const allLatencies = records.flatMap((r) => r.latencies).sort((a, b) => a - b);
  const p95 = allLatencies[Math.floor(allLatencies.length * 0.95)] ?? 0;
  const maxLat = allLatencies[allLatencies.length - 1] ?? 0;
  const totalDuplicates = records.reduce((s, r) => s + r.duplicates, 0);

  console.log(`Load test complete:`);
  console.log(`- Clients: ${CLIENT_COUNT}`);
  console.log(`- Total ball frames received: ${allLatencies.length}`);
  console.log(`- Duplicate frames: ${totalDuplicates}`);
  console.log(`- P95 latency: ${p95}ms, Max latency: ${maxLat}ms`);
}

runLoadTest().catch(console.error);
