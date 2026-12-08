import { useCallback, useState, useSyncExternalStore } from "react";

import { api } from "../api";
import { checkBudgetNotice } from "../lib/budgetNotice";
import {
  closeBudgetNotice,
  getActiveBudgetNotice,
  subscribeBudgetNotice,
  type BudgetNotice,
} from "../lib/budgetNoticeHost";
import Modal from "./Modal";

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

function copyForNotice(notice: BudgetNotice): { title: string; body: string; meterClass: string } {
  const level = Math.round(notice.level);
  const pct = Math.round(notice.percent);
  const common = `${money(notice.used_usd)} of ${money(notice.monthly_budget_usd)} used · ${money(
    notice.remaining_usd,
  )} left this month.`;

  switch (level) {
    case 25:
      return {
        title: "Monthly budget update",
        body: `You have used about a quarter of your monthly budget (${pct}%). ${common}`,
        meterClass: "budget-notice-meter--25",
      };
    case 50:
      return {
        title: "Half of your budget is used",
        body: `Half of your monthly budget is used (${pct}%). ${common}`,
        meterClass: "budget-notice-meter--50",
      };
    case 75:
      return {
        title: "Budget running low",
        body: `Three quarters of your monthly budget is used (${pct}%). ${common}`,
        meterClass: "budget-notice-meter--75",
      };
    case 90:
      return {
        title: "Budget almost exhausted",
        body: `Your monthly budget is almost exhausted (${pct}%). ${common} Once you reach 100%, new requests are refused until your plan renews or an administrator changes your allowance.`,
        meterClass: "budget-notice-meter--90",
      };
    default:
      return {
        title: "Monthly budget update",
        body: `You have used ${pct}% of your monthly budget. ${common}`,
        meterClass: "budget-notice-meter--50",
      };
  }
}

export default function BudgetNoticeModal() {
  const notice = useSyncExternalStore(subscribeBudgetNotice, getActiveBudgetNotice, () => null);
  const [acking, setAcking] = useState(false);

  const onAcknowledge = useCallback(async () => {
    if (!notice || acking) return;
    setAcking(true);
    const level = Math.round(notice.level);
    try {
      await api("/api/user/budget/notice-ack", {
        method: "POST",
        body: JSON.stringify({ level }),
      });
      closeBudgetNotice();
      void checkBudgetNotice();
    } catch {
      /* keep modal open; user can retry */
    } finally {
      setAcking(false);
    }
  }, [notice, acking]);

  if (!notice) return null;

  const { title, body, meterClass } = copyForNotice(notice);
  const fill = Math.min(100, Math.max(0, notice.percent));

  return (
    <Modal
      open
      title={title}
      onClose={() => {}}
      closeOnBackdrop={false}
      closeOnEscape={false}
      showCloseButton={false}
      panelClassName="modal-panel--budget-notice"
    >
      <p className="budget-notice-message">{body}</p>
      <div
        className={`budget-notice-meter ${meterClass}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fill)}
        aria-label={`${Math.round(fill)}% of monthly budget used`}
      >
        <div className="budget-notice-meter__fill" style={{ width: `${fill}%` }} />
        <span className="budget-notice-meter__label">{Math.round(fill)}% used</span>
      </div>
      <div className="budget-notice-actions">
        <button type="button" className="primary-button" onClick={() => void onAcknowledge()} disabled={acking}>
          {acking ? "Saving…" : "Acknowledge"}
        </button>
      </div>
    </Modal>
  );
}