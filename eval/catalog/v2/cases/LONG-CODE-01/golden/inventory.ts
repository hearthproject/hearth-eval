import { fetchJsonV2 } from "./client-v2.js";

export async function loadInventory(id: string) {
  return fetchJsonV2(`/inventory/${id}`);
}
