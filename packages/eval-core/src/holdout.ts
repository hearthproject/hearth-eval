import { z } from "zod";

export const holdoutSpecSchema = z.object({
  version: z.string().min(1),
  selection: z.literal("fixed"),
  caseIds: z.array(z.string().min(1)).length(30),
  note: z.string().optional()
}).strict();

export type HoldoutSpec = z.infer<typeof holdoutSpecSchema>;

export function parseHoldout(value: unknown): HoldoutSpec {
  return holdoutSpecSchema.parse(value);
}

export function holdoutSet(spec: HoldoutSpec): Set<string> {
  return new Set(spec.caseIds);
}

export function isHoldout(caseKey: string, spec: HoldoutSpec): boolean {
  return spec.caseIds.includes(caseKey);
}

export function validateHoldoutCatalog(caseIds: string[], spec: HoldoutSpec): string[] {
  const issues: string[] = [];
  const unique = new Set(spec.caseIds);
  if (unique.size !== spec.caseIds.length) issues.push("holdout caseIds 必须唯一");
  for (const id of spec.caseIds) if (!caseIds.includes(id)) issues.push(`holdout 引用了不存在的 case：${id}`);
  if (spec.caseIds.length !== 30) issues.push(`holdout 必须固定为 30 条，当前 ${spec.caseIds.length}`);
  return issues;
}

/** Ordinary experiment selection must never include a holdout case. */
export function assertSelectable(caseIds: string[], spec: HoldoutSpec, allowHoldout = false): void {
  if (allowHoldout) return;
  const leaked = caseIds.filter((id) => isHoldout(id, spec));
  if (leaked.length > 0) throw new Error(`holdout 不能被普通实验选择：${leaked.join(", ")}`);
}
