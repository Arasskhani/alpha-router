import { api } from "../api";
import {
  closeBudgetNotice,
  openBudgetNotice,
  type BudgetNotice,
} from "./budgetNoticeHost";

/**
 * Tell the user when their monthly budget is running down.
 *
 * The server decides *whether* there is something to say; this module decides
 * when to surface the blocking modal. Nothing is marked as shown on the server
 * until the user presses Acknowledge on the blocking budget modal.
 */

type BudgetResponse = {
  monthly_budget_usd: number;
  used_usd: number;
  reserved_usd: number;
  remaining_usd: number | null;
  budget_notice?: BudgetNotice | null;
};

/**
 * Levels already opened in this tab. The server-side record is authoritative
 * across sessions; this only stops the same warning appearing twice before the
 * acknowledgement has landed.
 */
const shownLevels = new Set<number>();

function isBudgetNotice(value: unknown): value is BudgetNotice {
  if (!value || typeof value !== "object") return false;
  const level = (value as { level?: unknown }).level;
  return typeof level === "number" && Number.isFinite(level) && level > 0;
}

/** Open the budget modal if needed. Safe to call with anything. */
export function presentBudgetNotice(notice: unknown): void {
  if (!isBudgetNotice(notice)) return;
  const level = Math.round(notice.level);
  if (shownLevels.has(level)) return;
  shownLevels.add(level);
  openBudgetNotice(notice);
}

/**
 * Ask the server whether anything is outstanding.
 *
 * This — not the chat stream — is the authority. Image, video and speech spend
 * never passes through a chat turn, so a user who only generates media would
 * otherwise never hear anything at all.
 */
export async function checkBudgetNotice(): Promise<void> {
  try {
    const data = await api<BudgetResponse>("/api/user/budget");
    if (isBudgetNotice(data?.budget_notice)) {
      presentBudgetNotice(data.budget_notice);
      return;
    }
    shownLevels.clear();
    closeBudgetNotice();
  } catch {
    /* budget state is advisory here — never surface a failure to fetch it */
  }
}

/** Test seam. */
export function resetBudgetNoticeState(): void {
  shownLevels.clear();
}

export type { BudgetNotice };