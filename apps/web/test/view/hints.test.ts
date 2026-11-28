import { describe, expect, it } from "vitest";

import { type KeyValueStore } from "../../src/platform/platform.js";
import { firstHint, hintAfter, hintText, hintsKey } from "../../src/view/hints.js";

function memoryStore(entries: Record<string, string> = {}): KeyValueStore & {
  readonly map: Map<string, string>;
} {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

/** A store whose reads find nothing and whose writes are lost, as blocked storage. */
const failing: KeyValueStore = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

describe("hintsKey", () => {
  it("is the slug's hintsSeen key", () => {
    expect(hintsKey("beatana")).toBe("beatana:hintsSeen");
  });
});

describe("firstHint", () => {
  it("shows the first hint in battle 1 while the key is unset", () => {
    expect(firstHint(memoryStore(), "beatana", 1)).toBe(0);
  });

  it("shows none once seen, or after battle 1", () => {
    expect(
      firstHint(memoryStore({ "beatana:hintsSeen": "1" }), "beatana", 1),
    ).toBeNull();
    expect(firstHint(memoryStore(), "beatana", 2)).toBeNull();
  });

  it("shows them again when storage cannot be read", () => {
    expect(firstHint(failing, "beatana", 1)).toBe(0);
  });
});

describe("hintAfter", () => {
  it("dismisses each hint after its action, in turn, then stores the key", () => {
    const store = memoryStore();
    let hint = firstHint(store, "beatana", 1);

    hint = hintAfter(store, "beatana", hint, { t: "move", dir: "up" });
    expect(hint).toBe(1);
    hint = hintAfter(store, "beatana", hint, { t: "wait" });
    expect(hint).toBe(1);
    hint = hintAfter(store, "beatana", hint, { t: "strike" });
    expect(hint).toBe(2);
    hint = hintAfter(store, "beatana", hint, { t: "strike" });
    expect(hint).toBe(2);
    expect(store.map.has("beatana:hintsSeen")).toBe(false);
    hint = hintAfter(store, "beatana", hint, { t: "parry" });
    expect(hint).toBeNull();
    expect(store.map.get("beatana:hintsSeen")).toBe("1");
  });

  it("does nothing once no hint shows", () => {
    const store = memoryStore();

    expect(hintAfter(store, "beatana", null, { t: "parry" })).toBeNull();
    expect(store.map.size).toBe(0);
  });

  it("raises no error when the write fails", () => {
    expect(hintAfter(failing, "beatana", 2, { t: "parry" })).toBeNull();
  });
});

describe("hintText", () => {
  it("is each hint's line, and empty for none", () => {
    expect(hintText(0)).toBe("数字は攻撃が届くまでの拍数");
    expect(hintText(1)).toBe("近くに立つほど強く当たる");
    expect(hintText(2)).toBe("1のマスで弾くと反撃");
    expect(hintText(null)).toBe("");
  });
});
