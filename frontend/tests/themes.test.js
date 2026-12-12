import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const css = readFileSync(
  new URL("../src/styles/convene-theme.css", import.meta.url),
  "utf8",
);
function luminance(hex) {
  const [r, g, b] = hex.match(/../g).map((pair) => {
    const value = parseInt(pair, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
for (const palette of ["midnight", "graphite", "ember", "grove", "orchid"]) {
  test(palette + " dark palette keeps text and controls readable", () => {
    const block = (selector) => css.split(selector + " {")[1].split("}")[0];
    const tokens =
      block('[data-convene-palette="dark-' + palette + '"]') +
      block('[data-convene-palette^="dark-"]');
    const brightness = (key) =>
      luminance(
        tokens.match(new RegExp("--color-" + key + ": #([a-f0-9]{6});"))[1],
      );
    for (const surface of ["bg-primary", "bg-secondary", "hover", "sidebar"]) {
      for (const text of [
        "text-primary",
        "text-secondary",
        "text-muted",
        "primary-accent",
        "success",
        "error",
        "gold",
      ]) {
        assert.ok(
          (brightness(text) + 0.05) / (brightness(surface) + 0.05) >= 4.5,
          text + " on " + surface,
        );
      }
    }
  });
}
