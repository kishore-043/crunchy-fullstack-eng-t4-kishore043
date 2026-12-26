import { useCallback, useEffect, useState } from "react";
import {
  createItem,
  deleteItem,
  fetchHealth,
  fetchItems,
  fetchMetrics,
  getApiBaseUrl,
  toggleItemStatus,
} from "./api.js";

export default function App() {
  const [health, setHealth] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  const apiBase = getApiBaseUrl();

  const refreshDashboard = useCallback(async () => {
    try {
      setError("");
      const [h, m, list] = await Promise.all([
        fetchHealth(apiBase),
        fetchMetrics(apiBase),
        fetchItems(apiBase),
      ]);
      setHealth(h);
      setMetrics(m.data || null);
      setItems(list.data || []);
    } catch (err) {
      setError(`Backend unreachable: ${err.message}`);
    }
  }, [apiBase]);

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await createItem(title.trim(), apiBase);
    if (!res.success) {
      setError(res.error?.message || "Failed to create item");
      return;
    }
    setTitle("");
    await refreshDashboard();
  }

  async function handleToggle(item) {
    await toggleItemStatus(item, apiBase);
    await refreshDashboard();
  }

  async function handleDelete(id) {
    await deleteItem(id, apiBase);
    await refreshDashboard();
  }

  const envName = health?.data?.environment || "unknown";
  const gitSha = health?.data?.gitSha || "unknown";

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 820, margin: "40px auto", padding: "0 20px", color: "#111827" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e5e7eb", paddingBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0 }}>Crunchy Release Board</h1>
          <p style={{ margin: "4px 0 0", color: "#6b7280", fontSize: 14 }}>
            Multi-stage Docker · CI/CD · Staging → Production · Rollback Ready
          </p>
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: 999, background: envName === "production" ? "#fee2e2" : "#dbeafe", color: envName === "production" ? "#991b1b" : "#1e40af", fontWeight: 700, fontSize: 12, textTransform: "uppercase" }}>
            {envName}
          </span>
          <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>SHA: {gitSha.slice(0, 7)}</div>
        </div>
      </header>

      {error && (
        <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca" }}>
          {error}
        </div>
      )}

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 20 }}>
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Container Health</h2>
          <p style={{ margin: 0, fontSize: 14 }}>
            Status: <strong>{health?.ok ? "HEALTHY (200)" : `UNHEALTHY (${health?.status || "N/A"})`}</strong>
          </p>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "#6b7280" }}>
            Uptime: {health?.data?.uptimeSeconds ?? 0}s · Version: {health?.data?.version || "1.0.0"}
          </p>
        </div>

        <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Error-Rate Telemetry</h2>
          <p style={{ margin: 0, fontSize: 14 }}>
            5xx Error Rate: <strong>{metrics?.errorRatePct ?? 0}%</strong> (threshold {metrics?.errorRateThresholdPct ?? 5}%)
          </p>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "#6b7280" }}>
            Requests: {metrics?.totalRequests ?? 0} · 5xx: {metrics?.serverErrors5xx ?? 0} · Avg Latency: {metrics?.avgLatencyMs ?? 0}ms
          </p>
        </div>
      </section>

      <section style={{ marginTop: 24, border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Deployment Checklist Items</h2>
          <button type="button" onClick={refreshDashboard} style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer" }}>
            Refresh
          </button>
        </div>

        <form onSubmit={handleAdd} style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add release task..."
            style={{ flex: 1, padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db" }}
          />
          <button type="submit" style={{ padding: "8px 16px", borderRadius: 6, border: "none", background: "#4f46e5", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            Add
          </button>
        </form>

        <ul style={{ listStyle: "none", padding: 0, marginTop: 16 }}>
          {items.map((item) => (
            <li key={item._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderTop: "1px solid #f3f4f6" }}>
              <span style={{ textDecoration: item.status === "done" ? "line-through" : "none" }}>
                {item.title} <small style={{ color: "#6b7280" }}>({item.status})</small>
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => handleToggle(item)} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer" }}>
                  {item.status === "done" ? "Reopen" : "Complete"}
                </button>
                <button type="button" onClick={() => handleDelete(item._id)} style={{ padding: "4px 10px", borderRadius: 6, border: "none", background: "#fee2e2", color: "#991b1b", cursor: "pointer" }}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
