const items = new Map();

export function createItem(body) {
  if (!body || typeof body !== "object" || typeof body.name !== "string") {
    return { status: 400, error: "name is required" };
  }
  const id = body.id ?? `item-${items.size + 1}`;
  if (items.has(id)) return { status: 201, item: items.get(id), replay: true };
  const item = { id, name: body.name };
  items.set(id, item);
  return { status: 201, item, replay: false };
}

export function getItem(id) {
  const item = items.get(id);
  return item ? { status: 200, item } : { status: 404, error: "not found" };
}

export function reset() {
  items.clear();
}
