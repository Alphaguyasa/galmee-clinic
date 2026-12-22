import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast, themes, token } from "./galmee/contrast";

// The clinic's own pair, on top of the kit's token checks: the manila card-number tab keeps its colour in the
// dark theme, so the number on it must stay dark there too.
const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");

describe("manila card-number tab", () => {
  const { light, dark } = themes(css);
  it.each([
    ["light", light],
    ["dark", dark],
  ])("the number on the tab meets 4.5:1 in the %s theme", (_name, t) => {
    expect(contrast(token(t, "on-manila"), token(t, "folder-tab"))).toBeGreaterThanOrEqual(4.5);
  });
});
