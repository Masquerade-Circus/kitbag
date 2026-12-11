import { describe, expect, test as it } from "bun:test";
import {
  deepCloneUnfreeze,
  deepFreeze,
  ensureIn,
  get,
  hasChanged,
  hasPattern,
  hasProperty,
  isFiniteNumber,
  isRecordOf,
  isString,
  isThenable,
  set,
} from "toolroom";

describe("toolroom", () => {
  describe("get", () => {
    it("should respect falsy default values", () => {
      const value = { profile: { name: "Arya" } };

      expect(get(value, "profile.age", 0)).toEqual(0);
      expect(get(value, "profile.enabled", false)).toEqual(false);
      expect(get(value, "profile.title", "")).toEqual("");
    });

    it("should return null for missing paths when no default value exists", () => {
      expect(get({ profile: { name: "Arya" } }, "profile.age")).toEqual(null);
    });

    it("should read a nested value through an existing array index", () => {
      expect(get({ users: [{ name: "Arya" }] }, "users.0.name", "unknown")).toBe("Arya");
    });
  });

  describe("set", () => {
    it("should block prototype pollution paths without modifying the target", () => {
      // Use a test-local prototype so a regression cannot contaminate other tests.
      class Target {}

      for (const segment of ["__proto__", "constructor.prototype", "prototype"]) {
        const target = new Target();
        const sibling = new Target();

        set(target, `${segment}.toolroomTestMarker`, true);

        expect(Reflect.ownKeys(target), segment).toEqual([]);
        expect(Reflect.has(sibling, "toolroomTestMarker"), segment).toBe(false);
        expect(Reflect.has({}, "toolroomTestMarker"), segment).toBe(false);
      }
    });

    it("should create intermediate objects for nested paths", () => {
      const target: Record<string, unknown> = {};

      set(target, "profile.house.name", "Stark");

      expect(target).toEqual({ profile: { house: { name: "Stark" } } });
    });
  });

  describe("hasChanged", () => {
    it("should return false for the same object reference", () => {
      const value = { name: "Arya" };

      expect(hasChanged(value, value)).toEqual(false);
    });

    it("should detect arrays with different lengths", () => {
      expect(hasChanged(["Arya"], ["Arya", "Sansa"])).toEqual(true);
    });

    it("should detect arrays with different values", () => {
      expect(hasChanged(["Arya", "Bran"], ["Arya", "Sansa"])).toEqual(true);
    });

    it("should detect objects with missing or extra own keys", () => {
      expect(hasChanged({ name: "Arya" }, { name: "Arya", title: "No One" })).toEqual(true);
      expect(hasChanged({ name: "Arya", title: "No One" }, { name: "Arya" })).toEqual(true);
    });

    it("should compare equivalent cyclic objects without overflowing", () => {
      const prev: { name: string; self?: unknown } = { name: "Arya" };
      const current: { name: string; self?: unknown } = { name: "Arya" };
      prev.self = prev;
      current.self = current;

      expect(hasChanged(prev, current)).toEqual(false);
    });

    it("should detect differences inside cyclic objects", () => {
      const prev: { profile: { name: string }; self?: unknown } = { profile: { name: "Arya" } };
      const current: { profile: { name: string }; self?: unknown } = { profile: { name: "Sansa" } };
      prev.self = prev;
      current.self = current;

      expect(hasChanged(prev, current)).toEqual(true);
    });

    it("should handle different cyclic topologies without overflowing", () => {
      const prev: { name: string; next?: unknown } = { name: "Arya" };
      const current: { name: string; next?: unknown } = { name: "Arya" };
      const currentNext: { name: string; next?: unknown } = { name: "Arya" };
      prev.next = prev;
      current.next = currentNext;
      currentNext.next = current;

      expect(typeof hasChanged(prev, current)).toEqual("boolean");
    });

    it("should compare own enumerable keys without treating prototypes as a special contract", () => {
      class Previous {
        value = 1;
      }
      class Current {
        value = 1;
      }

      expect(hasChanged(new Previous(), new Current())).toEqual(false);
    });

    it("should compare own enumerable keys instead of inherited enumerable keys", () => {
      const inherited: { inherited?: unknown } = {};
      inherited.inherited = inherited;
      const prev = Object.create(inherited);
      const current = Object.create(inherited);
      prev.own = "same";
      current.own = "same";

      expect(hasChanged(prev, current)).toEqual(false);
    });
  });

  describe("deepFreeze", () => {
    it("should handle cycles without throwing", () => {
      const value: { name: string; self?: unknown } = { name: "Arya" };
      value.self = value;

      expect(() => deepFreeze(value)).not.toThrow();
      expect(Object.isFrozen(value)).toEqual(true);
    });
  });

  describe("deepCloneUnfreeze", () => {
    it("should preserve cycles", () => {
      const value: { name: string; self?: unknown } = { name: "Arya" };
      value.self = value;
      deepFreeze(value);

      const clone = deepCloneUnfreeze(value);

      expect(clone).not.toBe(value);
      expect(clone.self).toBe(clone);
      expect(Object.isFrozen(clone)).toEqual(false);
    });

    it("should clone Date, Map, and Set values", () => {
      const date = new Date("2024-01-01T00:00:00.000Z");
      const mapValue = { name: "Arya" };
      const setValue = { name: "Sansa" };
      const value = {
        date,
        map: new Map([["profile", mapValue]]),
        set: new Set([setValue]),
      };

      const clone = deepCloneUnfreeze(value);

      expect(clone.date).not.toBe(date);
      expect(clone.date.getTime()).toEqual(date.getTime());
      expect(clone.map).not.toBe(value.map);
      expect(clone.map.get("profile")).toEqual(mapValue);
      expect(clone.map.get("profile")).not.toBe(mapValue);
      expect(clone.set).not.toBe(value.set);
      expect([...clone.set][0]).toEqual(setValue);
      expect([...clone.set][0]).not.toBe(setValue);
    });

    it("should not clone class instances unless requested", () => {
      class Profile {
        name = "Arya";
      }
      const profile = new Profile();
      const value = { profile };

      const clone = deepCloneUnfreeze(value);

      expect(clone).not.toBe(value);
      expect(clone.profile).toBe(profile);
    });
  });

  describe("validators", () => {
    it("should accept strings without coercing other values", () => {
      expect(isString(42)).toBe(false);
      expect(isString(null)).toBe(false);
      expect(isString("")).toBe(true);
      expect(isString("Arya")).toBe(true);
    });

    it("should accept only finite numbers", () => {
      expect(isFiniteNumber(NaN)).toBe(false);
      expect(isFiniteNumber(Infinity)).toBe(false);
      expect(isFiniteNumber("42")).toBe(false);
      expect(isFiniteNumber(0)).toBe(true);
    });

    it("should accept only values from the allowed list", () => {
      const allowed: readonly string[] = ["GET", "POST"];

      expect(ensureIn("DELETE", allowed)).toBe(false);
      expect(ensureIn("GET", allowed)).toBe(true);
    });

    describe("hasPattern", () => {
      it("should reject non-strings and strings that do not match", () => {
        expect(hasPattern(42, "[")).toBe(false);
        expect(hasPattern(" blue", "^blue$")).toBe(false);
      });

      it("should report an invalid pattern for a string", () => {
        expect(() => hasPattern("blue", "[")).toThrow(SyntaxError);
      });

      it("should accept a string that matches the pattern", () => {
        expect(hasPattern("blue", "^bl.*e$")).toBe(true);
      });
    });

    describe("hasProperty", () => {
      it("should reject non-objects even if a property is readable", () => {
        expect(hasProperty(null, "name")).toBe(false);
        expect(hasProperty("blue", "length")).toBe(false);
        expect(hasProperty(["blue"], "0")).toBe(false);
        expect(hasProperty(() => {}, "length")).toBe(false);
      });

      it("should reject missing properties and properties with an undefined value", () => {
        expect(hasProperty({}, "name")).toBe(false);
        expect(hasProperty({ name: void 0 }, "name")).toBe(false);
      });

      it("should accept readable own and inherited properties even with falsy values", () => {
        expect(hasProperty({ enabled: false }, "enabled")).toBe(true);
        expect(hasProperty(Object.create({ limit: 0 }), "limit")).toBe(true);
        expect(hasProperty({ value: null }, "value")).toBe(true);
      });
    });

    describe("isRecordOf", () => {
      it("should reject non-record values", () => {
        expect(isRecordOf(null, "boolean")).toBe(false);
        expect(isRecordOf([true], "boolean")).toBe(false);
        expect(isRecordOf(true, "boolean")).toBe(false);
        expect(isRecordOf(() => {}, "boolean")).toBe(false);
      });

      it("should reject any own or inherited enumerable value that fails the type check", () => {
        expect(isRecordOf({ active: true, archived: "false" }, "boolean")).toBe(false);
        expect(isRecordOf({ count: NaN }, "number")).toBe(false);
        expect(isRecordOf(Object.create({ archived: 0 }), "boolean")).toBe(false);
        expect(isRecordOf({ createdAt: "2026-01-01" }, Date)).toBe(false);
      });

      it("should propagate an invalid type descriptor just like is", () => {
        expect(() => isRecordOf({ active: true }, null)).toThrow(TypeError);
      });

      it("should accept a record whose enumerable values match a type name", () => {
        const value = Object.assign(Object.create({ archived: false }), { active: true });

        expect(isRecordOf<boolean>(value, "boolean")).toBe(true);
        expect(isRecordOf<string>({ name: "blue" }, "string")).toBe(true);
      });

      it("should accept a record whose values are instances of the requested constructor", () => {
        expect(isRecordOf<Date>({ createdAt: new Date("2026-01-01") }, Date)).toBe(true);
      });

      it("should accept an object with no enumerable string keys", () => {
        expect(isRecordOf<boolean>({}, "boolean")).toBe(true);
        expect(isRecordOf<boolean>({ [Symbol("ignored")]: "not a boolean" }, "boolean")).toBe(true);
      });
    });

    describe("isThenable", () => {
      it("should reject values without a callable then", () => {
        const invalidValues = [
          { label: "null", value: null },
          { label: "primitive", value: "value" },
          { label: "missing then", value: {} },
          { label: "non-callable then", value: { then: true } },
          { label: "plain function", value: () => {} },
        ];

        for (const { label, value } of invalidValues) {
          expect(isThenable(value), label).toBe(false);
        }
      });

      it("should propagate errors from reading then", () => {
        const value = {
          get then() {
            throw new RangeError();
          },
        };

        expect(() => isThenable(value)).toThrow(RangeError);
      });

      it("should accept native promises", () => {
        expect(isThenable(Promise.resolve(42))).toBe(true);
      });

      it("should detect callable then on objects and functions without invoking it", () => {
        let calls = 0;
        const then = () => {
          calls += 1;
        };

        expect(isThenable({ then })).toBe(true);
        expect(isThenable(Object.create({ then }))).toBe(true);
        expect(isThenable(Object.assign(() => {}, { then }))).toBe(true);
        expect(calls).toBe(0);
      });
    });
  });
});
