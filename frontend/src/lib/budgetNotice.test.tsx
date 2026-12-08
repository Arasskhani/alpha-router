/**
 * @vitest-environment happy-dom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import BudgetNoticeModal from "../components/BudgetNoticeModal";
import { checkBudgetNotice, presentBudgetNotice, resetBudgetNoticeState } from "./budgetNotice";
import { resetBudgetNoticeHost } from "./budgetNoticeHost";
import { resetToastHost, showToast } from "./toastHost";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const acks: unknown[] = [];
let budgetResponse: unknown = { budget_notice: null };

vi.mock("../api", () => ({
  api: vi.fn(async (path: string, init?: RequestInit) => {
    if (path === "/api/user/budget") return budgetResponse;
    acks.push(JSON.parse(String(init?.body || "{}")));
    return {};
  }),
}));

let host: HTMLDivElement;
let root: Root;

const NOTICE_50 = {
  level: 50,
  percent: 52.4,
  remaining_percent: 47.6,
  tone: "warning",
  monthly_budget_usd: 100,
  used_usd: 52.4,
  remaining_usd: 47.6,
};

function mountModal() {
  act(() => {
    root.render(<BudgetNoticeModal />);
  });
}

function openNotice(notice: typeof NOTICE_50) {
  act(() => {
    presentBudgetNotice(notice);
  });
}

function clickAcknowledge() {
  const btn = document.querySelector(".budget-notice-actions .primary-button") as HTMLButtonElement | null;
  expect(btn).toBeTruthy();
  act(() => {
    btn!.click();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  acks.length = 0;
  resetBudgetNoticeState();
  resetBudgetNoticeHost();
  resetToastHost();
  budgetResponse = { budget_notice: null };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("presentBudgetNotice", () => {
  it("opens a blocking modal with usage figures", () => {
    mountModal();
    openNotice(NOTICE_50);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    expect(document.body.textContent).toContain("52%");
    expect(document.body.textContent).toContain("$47.60 left");
  });

  it("does not acknowledge until the user confirms", () => {
    mountModal();
    openNotice(NOTICE_50);
    expect(acks).toHaveLength(0);
  });

  it("does not repeat the same threshold in one tab", () => {
    mountModal();
    openNotice(NOTICE_50);
    openNotice(NOTICE_50);
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(acks).toHaveLength(0);
  });

  it("still speaks up at the next threshold", async () => {
    mountModal();
    openNotice(NOTICE_50);
    clickAcknowledge();
    await act(async () => {
      await Promise.resolve();
    });
    expect(acks).toEqual([{ level: 50 }]);

    openNotice({
      ...NOTICE_50,
      level: 90,
      percent: 91,
      remaining_usd: 9,
      tone: "danger",
    });
    expect(document.body.textContent).toMatch(/almost exhausted/i);
  });

  it("colours 90% as danger on the progress bar", () => {
    mountModal();
    openNotice({
      ...NOTICE_50,
      level: 90,
      percent: 91,
      remaining_usd: 9,
    });
    expect(document.querySelector(".budget-notice-meter--90")).toBeTruthy();
  });

  it("colours 25% as ok on the progress bar", () => {
    mountModal();
    openNotice({ ...NOTICE_50, level: 25, percent: 26, tone: "ok" });
    expect(document.querySelector(".budget-notice-meter--25")).toBeTruthy();
  });

  it("ignores anything that is not a notice", () => {
    mountModal();
    for (const value of [undefined, null, {}, { level: 0 }, "70", { level: Number.NaN }]) {
      presentBudgetNotice(value);
    }
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(acks).toHaveLength(0);
  });

  it("acknowledges on button press", async () => {
    mountModal();
    openNotice(NOTICE_50);
    clickAcknowledge();
    await act(async () => {
      await Promise.resolve();
    });
    expect(acks).toEqual([{ level: 50 }]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("the shared toast host", () => {
  it("queues rather than replacing, so one message cannot erase another", () => {
    showToast({ eyebrow: "Chat ready", title: "A reply arrived" });
    expect(document.querySelectorAll(".app-toast")).toHaveLength(1);
  });

  it("drops the oldest once more than three are on screen", () => {
    for (const n of [1, 2, 3, 4]) showToast({ eyebrow: "E", title: `t${n}` });
    const visible = Array.from(document.querySelectorAll(".app-toast")).map((t) => t.textContent);
    expect(visible).toHaveLength(3);
    expect(visible.join(" ")).not.toContain("t1");
    expect(visible.join(" ")).toContain("t4");
  });

  it("clears a toast when its time is up", () => {
    showToast({ eyebrow: "E", title: "t", ttlMs: 1000 });
    expect(document.querySelectorAll(".app-toast")).toHaveLength(1);
    vi.advanceTimersByTime(1001);
    expect(document.querySelectorAll(".app-toast")).toHaveLength(0);
  });

  it("is a button only when there is somewhere to go", () => {
    showToast({ eyebrow: "E", title: "plain" });
    showToast({ eyebrow: "E", title: "clickable", onClick: () => {} });
    const [plain, clickable] = document.querySelectorAll(".app-toast");
    expect(plain.tagName).toBe("DIV");
    expect(clickable.tagName).toBe("BUTTON");
  });
});

describe("checkBudgetNotice", () => {
  it("releases the in-tab guard once the server has nothing outstanding", async () => {
    mountModal();
    openNotice(NOTICE_50);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();

    budgetResponse = { budget_notice: null };
    await act(async () => {
      await checkBudgetNotice();
    });

    openNotice(NOTICE_50);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });

  it("shows whatever the server reports as outstanding", async () => {
    mountModal();
    budgetResponse = { budget_notice: NOTICE_50 };
    await act(async () => {
      await checkBudgetNotice();
    });
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });
});