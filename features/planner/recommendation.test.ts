import { expect, it } from "vitest";
import { defaults } from "../focus/storage/timer-settings";
import { recommendPhases, validPhases } from "./recommendation";

it("fits the whole slot, balances work, and reserves breaks only between sessions", () => {
  expect(recommendPhases(90, defaults).map(p => p.duration / 60000)).toEqual([40, 10, 40]);
  expect(recommendPhases(20, defaults)).toEqual([{ type: "focus", duration: 1200000 }]);
  for (const minutes of [1, 2, 51, 90, 121, 240, 1440]) {
    expect(validPhases(recommendPhases(minutes, { ...defaults, focusMinutes: 25, breakMinutes: 5 }), minutes)).toBe(true);
  }
  expect(recommendPhases(1.5, defaults)).toEqual([]);
});
