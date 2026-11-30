import { fetchJsonV2 } from "./client-v2.js";

export async function loadBilling(id: string) {
  return fetchJsonV2(`/billing/${id}`);
}
