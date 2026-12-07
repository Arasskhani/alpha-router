/**
 * @vitest-environment happy-dom
 *
 * "View source" on a citation opens a blob URL, which runs on the app's own
 * origin and keeps none of the response's headers. An HTML or SVG source opened
 * that way ran its script as the signed-in user, so only types that cannot run
 * script are opened in a tab; anything else is downloaded.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({ api: vi.fn(), authFetch: vi.fn() }));

import { authFetch } from "../api";
import { citationViewType, openAgentCitationSource } from "./agentChat";

let clicked: Array<{ target: string; download: string; type: string }>;
let blobs: Map<string, Blob>;

beforeEach(() => {
  clicked = [];
  blobs = new Map();
  let n = 0;
  (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (blob: Blob) => {
    const url = `blob:test/${n++}`;
    blobs.set(url, blob);
    return url;
  };
  (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ target: this.target, download: this.download, type: blobs.get(this.href)?.type ?? "" });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(authFetch).mockReset();
});

function serve(type: string) {
  vi.mocked(authFetch).mockResolvedValue(
    new Response("<script>alert(1)</script>", { status: 200, headers: { "Content-Type": type } }),
  );
}

const citation = { citation_id: "c1", file_name: "page.html" };

describe("opening a cited source", () => {
  it.each(["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "application/octet-stream", ""])(
    "downloads %j instead of opening it, even when asked to view",
    async (type) => {
      serve(type);
      await openAgentCitationSource("run-1", citation, "view");
      expect(clicked).toHaveLength(1);
      expect(clicked[0].target).toBe("");
      expect(clicked[0].download).toBe("page.html");
    },
  );

  it.each([
    ["application/pdf", "application/pdf"],
    ["text/plain; charset=utf-8", "text/plain;charset=utf-8"],
    ["image/png", "image/png"],
  ])("opens %s in a tab, as exactly that type", async (type, opened) => {
    serve(type);
    await openAgentCitationSource("run-1", { citation_id: "c1", file_name: "x" }, "view");
    expect(clicked[0].target).toBe("_blank");
    expect(clicked[0].download).toBe("");
    expect(clicked[0].type).toBe(opened);
  });

  it("downloads when asked to download", async () => {
    serve("application/pdf");
    await openAgentCitationSource("run-1", { citation_id: "c1", file_name: "policy.pdf" }, "download");
    expect(clicked[0].download).toBe("policy.pdf");
    expect(clicked[0].target).toBe("");
  });
});

describe("citationViewType", () => {
  it("knows only the passive types", () => {
    expect(citationViewType("APPLICATION/PDF")).toBe("application/pdf");
    expect(citationViewType("text/html")).toBeNull();
    expect(citationViewType("toString")).toBeNull();
    expect(citationViewType(null)).toBeNull();
  });
});
