import { describe, expect, it } from "vitest";
import { desktopChatPath, isDesktopAllowedPath } from "./desktopApp";

describe("isDesktopAllowedPath", () => {
  it("allows chat and blocks admin", () => {
    expect(isDesktopAllowedPath("/app/chat")).toBe(true);
    expect(isDesktopAllowedPath("/admin")).toBe(false);
    expect(isDesktopAllowedPath("/app/projects")).toBe(false);
    expect(isDesktopAllowedPath("/login")).toBe(true);
  });
});

describe("desktopChatPath", () => {
  it("includes desktop flag", () => {
    expect(desktopChatPath()).toContain("desktop=1");
  });
});