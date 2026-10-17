import { createApp } from "./app.js";
import { createMemoryStore } from "./memoryStore.js";
import { startPoller } from "./poller.js";

const store = createMemoryStore();
const app = createApp({ store });
const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => console.log(`API listening on :${port}`));
startPoller({ store, intervalMs: Number(process.env.POLL_MS ?? 60_000) });