# kitbag

**Keep the original. Edit the draft.** Freeze a settings snapshot, make a writable copy, and update a nested field without changing the original. Kitbag gives you path access, change detection, cloning, freezing, and value checks in one JavaScript package with no runtime dependencies.

## Quick start: edit a frozen snapshot

Install Kitbag from npm:

```sh
npm install kitbag
```

Save this as `example.mjs` in your project and run `node example.mjs`. Validate a proposed profile name with `isString` and `isEmpty` before applying it to a writable draft. The original stays frozen:

```js
import { deepCloneUnfreeze, deepFreeze, get, isEmpty, isString, set } from "kitbag";

const original = deepFreeze({ profile: { name: "Arya" } });
const draft = deepCloneUnfreeze(original);
const proposedName = "Sansa"; // Input from a profile editor.

if (!isString(proposedName) || isEmpty(proposedName)) {
  throw new Error("Enter a non-blank profile name.");
}

set(draft, "profile.name", proposedName);

console.log(get(draft, "profile.name")); // Sansa
console.log(get(original, "profile.name")); // Arya
```

Try this with a settings object of your own. Use `hasChanged` to check whether a plain-object draft differs from the snapshot before saving it.

## Recognize promise-like results

When a hook can return either a plain value or a promise-like object, pass its return value to `isThenable`. It recognizes a callable `then`, including one inherited by an object or function, without invoking it.

```js
import { isThenable } from "kitbag";

function save() {
  return Promise.resolve("saved");
}

async function saveAsync() {
  return "saved";
}

const pending = save();
const adapterResult = { then: pending.then.bind(pending) };

console.log(isThenable(pending)); // true
console.log(isThenable(saveAsync())); // true
console.log(isThenable(adapterResult)); // true
console.log(isThenable("saved")); // false
```

## Choose your entry point

### Node.js: ESM or CommonJS

Use the `kitbag` entry point for compiled JavaScript. The package declares Node.js 20.9 or later and provides TypeScript declarations for both module formats. The quick start uses ESM. In CommonJS, use `require`:

```js
const { isString } = require("kitbag");
console.log(isString("Arya")); // true
```

### Browser script

Load the UMD bundle from UNPKG. The bundle supports CommonJS and AMD. In a page with neither loader, a classic script exposes `Kitbag` without requiring other scripts:

```html
<script src="https://unpkg.com/kitbag@1.0.0/dist/index.min.js"></script>
<script>
  console.log(Kitbag.get({ profile: { name: "Arya" } }, "profile.name"));
</script>
```

### TypeScript source

With Bun or a tool that transpiles TypeScript dependencies, import `kitbag/source` to use the unbundled TypeScript. For ordinary Node.js use `kitbag`, which loads compiled JavaScript.

```ts
import { isFiniteNumber } from "kitbag/source";

console.log(isFiniteNumber(42)); // true
```

## API

Import these functions from `kitbag`. Use the path helpers to work with nested fields, the copy helpers to keep an original separate from a draft, and the validators to check values before using them.

### Read, write, and select properties

| Function | Behavior |
| --- | --- |
| `get(object, path, defaultValue?)` | Reads a dot-separated path, including existing array indices. If a lookup returns `undefined`, returns `defaultValue ?? null`. A non-object target or a path that is not a non-empty string returns `defaultValue` directly. |
| `set(object, path, value)` | Writes in place at a dot-separated path and creates objects for missing or falsy intermediate segments. It skips writes with `__proto__`, `constructor`, or `prototype` path segments. Use trusted objects and paths appropriate for your application. |
| `pick(source, keys)` | Returns a new object containing the selected own properties. It skips missing and inherited properties. |

### Compare, freeze, and copy values

| Function | Behavior |
| --- | --- |
| `hasChanged(previous, current)` | Compares arrays by index and recursively compares values at an object's own enumerable string keys. It uses `Object.is` for non-object values and does not compare prototypes or collection contents such as `Map` entries. |
| `deepFreeze(value, freezeClassInstances?)` | Freezes the input and traversed properties in place and returns the original value. It skips objects that are already frozen, including their properties. Set `freezeClassInstances` to also walk non-plain prototypes. Freezing a `Map` or `Set` does not freeze its contents. |
| `deepCloneUnfreeze<T>(value, cloneClassInstances?)` | Makes a writable copy of plain objects and arrays, preserving shared references and cycles in supported structures. It also clones `Date`, `RegExp`, `Map`, and `Set`. Other class instances remain shared by default. Set `cloneClassInstances` to copy them with their prototype and property descriptors, without calling their constructors. Promises and weak collections remain shared. |

### Check types and object shape

| Function | Behavior |
| --- | --- |
| `isEmpty(value)` | Returns `true` for `null`, `undefined`, a string that is empty after trimming, an array of length zero, or an object with no own enumerable string keys. |
| `is<T>(value, type)` | Checks a type name without coercion or uses `instanceof` for a constructor. The names `"array"`, `"object"`, and `"number"` have specific checks: arrays, non-null non-array objects, and numbers other than `NaN`, respectively. A successful check narrows to `T` in TypeScript. |
| `isFunction(value)` | Checks whether `typeof value` is `"function"`. |
| `isString(value)` | Checks for a string primitive without converting other values to strings. |
| `isNumber(value)` | Checks for a number other than `NaN`. It accepts positive and negative infinity. |
| `isFiniteNumber(value)` | Checks for a finite number. It rejects `NaN`, infinities, and numeric strings. |
| `isBoolean(value)` | Checks for the primitive values `true` and `false` without coercion. |
| `isObject(value)` | Checks for a non-null object, excluding arrays and functions. It accepts class instances. |
| `isThenable(value)` | Narrows `unknown` to `PromiseLike<unknown>` in TypeScript when a non-null object or function has a callable `then`. It reads `then` without invoking it. If the lookup throws, the error propagates. |
| `hasProperty(value, property)` | Checks whether a non-null, non-array object has an own or inherited property whose value is not `undefined`. Values such as `false`, `0`, and `null` count as present. Functions are excluded. |
| `isRecordOf<T>(value, type)` | Checks each enumerable string-keyed value of a non-null, non-array object using `is<T>`, with a type name such as `"boolean"` or a constructor such as `Date`. It includes inherited enumerable keys, skips symbols, and accepts objects with no enumerable string keys. A successful check narrows to `Record<string, T>` in TypeScript. |

### Check lengths, patterns, ranges, and membership

| Function | Behavior |
| --- | --- |
| `hasLength(value, length)` | Checks whether a string or array has exactly `length` elements or code units, using its `.length` property. |
| `hasMinLength(value, length)` | Checks whether a string or array has a `.length` of at least `length`. |
| `hasMaxLength(value, length)` | Checks whether a string or array has a `.length` of at most `length`. |
| `hasLengthBetween(value, min, max)` | Checks whether a string or array has a `.length` between `min` and `max`, inclusive. |
| `hasPattern(value, pattern)` | Tests a string against a regular expression built from the `pattern` string. It returns `false` for non-strings or non-matches. An invalid pattern throws `SyntaxError` when `value` is a string. |
| `isLessThan(value, limit)` | Checks whether a number other than `NaN` is strictly below `limit`. |
| `isGreaterThan(value, limit)` | Checks whether a number other than `NaN` is strictly above `limit`. |
| `isBetween(value, min, max)` | Checks whether a number other than `NaN` lies between `min` and `max`, inclusive. |
| `ensureIn(value, allowed)` | Checks whether the allowed array includes `value`, using `Array.prototype.includes` without coercion. |

## Develop

1. Fork [Kitbag on GitHub](https://github.com/Masquerade-Circus/kitbag) and clone your fork.
2. Add or edit the code, tests, or docs for your change.
3. From the repository root, install dependencies, build, and run the tests:

   ```sh
   npm ci
   bun run build
   bun run test
   ```

4. Open a pull request against Kitbag. Explain what changed and how you checked it.

## License and origin

Apache-2.0. See [LICENSE](LICENSE). Masquerade Circus extracted these utilities from [Valyrian.js](https://github.com/Masquerade-Circus/valyrian.js) so developers can reuse them in other frameworks and tools.
