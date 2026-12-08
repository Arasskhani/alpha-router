/**
 * Blocking budget-warning modal state. Callable from stream callbacks with no React tree.
 */

export type BudgetNotice = {
  level: number;
  percent: number;
  remaining_percent?: number;
  tone?: string;
  monthly_budget_usd: number;
  used_usd: number;
  remaining_usd: number;
};

let active: BudgetNotice | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeBudgetNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getActiveBudgetNotice(): BudgetNotice | null {
  return active;
}

export function openBudgetNotice(notice: BudgetNotice): void {
  active = notice;
  emit();
}

export function closeBudgetNotice(): void {
  if (!active) return;
  active = null;
  emit();
}

/** Test seam. */
export function resetBudgetNoticeHost(): void {
  active = null;
  emit();
}