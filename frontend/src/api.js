export function getApiBaseUrl(envObj = import.meta.env) {
  const configured = envObj?.VITE_API_BASE_URL || "";
  return configured.replace(/\/+$/, "");
}

export async function fetchHealth(baseUrl = getApiBaseUrl()) {
  const res = await fetch(`${baseUrl}/health`);
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

export async function fetchMetrics(baseUrl = getApiBaseUrl()) {
  const res = await fetch(`${baseUrl}/metrics`);
  return res.json();
}

export async function fetchItems(baseUrl = getApiBaseUrl()) {
  const res = await fetch(`${baseUrl}/api/v1/items`);
  return res.json();
}

export async function createItem(title, baseUrl = getApiBaseUrl()) {
  const res = await fetch(`${baseUrl}/api/v1/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  return res.json();
}

export async function toggleItemStatus(item, baseUrl = getApiBaseUrl()) {
  const nextStatus = item.status === "done" ? "open" : "done";
  const res = await fetch(`${baseUrl}/api/v1/items/${item._id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: nextStatus }),
  });
  return res.json();
}

export async function deleteItem(id, baseUrl = getApiBaseUrl()) {
  await fetch(`${baseUrl}/api/v1/items/${id}`, { method: "DELETE" });
}
