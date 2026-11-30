import { fetchJsonV2 } from "./client-v2.js";

export async function loadNotify(id: string) {
  return fetchJsonV2(`/notify/${id}`);
}
