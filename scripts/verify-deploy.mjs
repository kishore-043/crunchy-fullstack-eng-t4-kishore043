const targetUrl = (process.env.TARGET_URL || "").replace(/\/+$/, "");
const maxAttempts = Number(process.env.VERIFY_MAX_ATTEMPTS || 24);
const intervalMs = Number(process.env.VERIFY_INTERVAL_MS || 5000);

if (!targetUrl) {
  console.error("TARGET_URL environment variable is required.");
  process.exit(1);
}

async function checkEndpoint(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const start = Date.now();
  console.log(`Verifying deployment health at ${targetUrl}...`);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const health = await checkEndpoint(`${targetUrl}/health`);
    const ready = await checkEndpoint(`${targetUrl}/ready`);

    if (health.ok && ready.ok) {
      const elapsedSec = ((Date.now() - start) / 1000).toFixed(1);
      console.log(
        `SUCCESS in ${elapsedSec}s: /health (${health.status}), /ready (${ready.status}), sha=${health.body?.gitSha || "unknown"}`
      );
      process.exit(0);
    }

    console.log(
      `Attempt ${attempt}/${maxAttempts}: /health=${health.status}, /ready=${ready.status} — waiting ${intervalMs}ms...`
    );
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  console.error(`FAILED: ${targetUrl} did not become healthy within ${(maxAttempts * intervalMs) / 1000}s.`);
  process.exit(1);
}

main();
