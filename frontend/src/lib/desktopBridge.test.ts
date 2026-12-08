import { describe, expect, it } from "vitest";
import { safeWorkspaceFileName, suggestedCodeFilename } from "./desktopBridge";
import { speakableReply } from "./desktopVoiceCall";

describe("safeWorkspaceFileName", () => {
  it("keeps a plain file name", () => {
    expect(safeWorkspaceFileName("main.py")).toBe("main.py");
    expect(safeWorkspaceFileName("یادداشت.txt")).toBe("یادداشت.txt");
  });

  it("rejects paths", () => {
    expect(safeWorkspaceFileName("../secret.txt")).toBeNull();
    expect(safeWorkspaceFileName("folder/note.txt")).toBeNull();
    expect(safeWorkspaceFileName("")).toBeNull();
  });
});

describe("suggestedCodeFilename", () => {
  it("uses the language extension", () => {
    expect(suggestedCodeFilename("python")).toBe("snippet.py");
    expect(suggestedCodeFilename(undefined)).toBe("snippet.txt");
  });
});

describe("speakableReply", () => {
  it("drops code fences and limits length", () => {
    const spoken = speakableReply("Hello\n```py\nprint(1)\n```\n" + "word ".repeat(400));
    expect(spoken.startsWith("Hello")).toBe(true);
    expect(spoken.includes("print")).toBe(false);
    expect(spoken.length).toBeLessThanOrEqual(800);
  });
});
