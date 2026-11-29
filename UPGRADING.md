# Upgrading from 1.10 to 1.11

## Required changes in 1.11

### `updateview`: several targets are a list

`updateview` takes its targets as one argument: a selector or node, or a list of them. The options stay in front, as in 1.10. The same holds for `updateviewmicro`, `updateviewaf` and `updateviewsync`.

```ts
updateview(depth?, updatecontext?, targets?)

updateview('#todos', '#count')      // 1.10
updateview(['#todos', '#count'])    // 1.11
```

The compiler flags each call with more than one target. Calls with no target or one target are unchanged.

### An empty list updates nothing

Until 1.10, a list of targets computed at runtime and spread into the call updated the whole body when it was empty, because no targets meant body:

```ts
updateview(...changed.map(id => '#row' + id))   // 1.10: changed is empty, so body is updated
updateview(changed.map(id => '#row' + id))      // 1.11: changed is empty, so nothing is updated
```

`updateview()` without targets still updates body.

# Upgrading from 1.9 to 1.10

## Required changes in 1.10

### `updateview`: options come first

`updateview` takes its options before the targets: first a depth, then an update context, then the targets. The options apply to all targets of the call. The same holds for `updateviewmicro`, `updateviewaf` and `updateviewsync`.

```ts
updateview(depth?, updatecontext?, ...targets)

updateview(1, el)                       // unchanged
updateview({ resized: true })           // unchanged
updateview(1, { resized: true }, el)    // unchanged
```

Calls with an option after a target are now type errors. They did not do what they seemed to: an option applied only to the targets after it, so these were ignored for the target before it:

```ts
updateview(el, 1)                       // 1.9: the depth was ignored. 1.10: write updateview(1, el)
updateview('#x', { resized: true })     // 1.9: #x got no update context. 1.10: write updateview({ resized: true }, '#x')
```

One context per target in a single call is gone. Split such a call:

```ts
updateview({ u: 1 }, 'b', { u: 2 }, 'i')   // 1.9
updateview({ u: 1 }, 'b')                  // 1.10
updateview({ u: 2 }, 'i')
```

To find these calls, search for `updateview` calls with a number or an object literal that is not the first argument. The compiler flags them.

# Upgrading from 1.8 to 1.9

Nothing is required in 1.9.

## New in 1.9

- **`WebComponent`**: base class for a web component whose content jmc renders, in the light DOM. Props declared in `static props` become properties of the element, setting one renders again. They can be set before the element is defined or connected. See the readme, section Web components. A project with its own copy of the draft (`web-component.ts`, from sim-components) imports it from `@snupo/jmc` instead and deletes the copy.

# Upgrading from 1.7 to 1.8

Nothing is required in 1.8.

## Behaviour changes in 1.8

### `NumberStepper`: buttons step on press and repeat while held

The minus and plus buttons used to step on click, when the mouse button was released. They now step when pressed, and repeat while held: after 400ms, every 80ms. The repeat comes from a CSS animation on the held button, so CSS of your app that sets `animation` on `.jmc-stepper button` stops it. Keyboard activation (Enter, Space) steps once, as before.

`setvalue` is now called only with a new value. Before, a button at `min` or `max` called it with the unchanged value.

## New in 1.8

- **Pointer event props** are typed: `onpointerdown`, `onpointermove`, `onpointerup`, `onpointercancel`, `onpointerover`, `onpointerout`, `onpointerenter`, `onpointerleave`, `ongotpointercapture`, `onlostpointercapture`. They worked before, since event props are attached with `addEventListener`, but were type errors.

# Upgrading from 1.6 to 1.7

Nothing is required in 1.7.

## New in 1.7

- **`ls`**: localStorage as an object with values stored as JSON, `ls.user = { name }` and `ls.user`. A project with its own `JSON.parse(localStorage.getItem(…))` helpers can use it instead. See the readme, section Utilities.

# Upgrading from 1.5 to 1.6

Nothing is required in 1.6.

## New in 1.6

### Ready-made input components

jmc now ships input components in `@snupo/jmc/comps`: `TextArea`, `NumberStepper`, `RangeSlider`, `Select`, `ComboBox`, `DataListInput`, `Checkbox`, `ToggleGroup`, `RadioGroup`, `Tabs` and `Icon`. They are documented in `components.md`, and `pnpm demo` shows them live.

A project that used jmc before probably has its own versions of these: a select box, a combo box, a textarea that grows, a checkbox with a third state. These can probably be replaced by the shipped ones. This is optional, nothing breaks if you keep your own. To switch a component:

- Read its section in `components.md`. All of them take `value` and `setvalue`, and hand out values, not DOM events. `setvalue` is a controller method.
- Compare the behaviour with your version (keys, what happens with text that is not an item, whether the list opens on click). Differences are listed per component.
- Remove your copy and its stylesheet. The components bring their own CSS, which you adapt with `--jmc-*` variables.

# Upgrading from 1.4 to 1.5

## Required changes in 1.5

### Function components no longer get their children as second argument

Function components get their children only in `props.children`, like class components. The second argument, deprecated since 1.1, is gone:

```tsx
const Box = (p: { title: string }, cn?: Children) => <section>{cn}</section>                 // 1.4
const Box = (p: { title: string, children?: Children }) => <section>{p.children}</section>    // 1.5
```

A component that still reads the second argument gets `undefined` and renders no children. TypeScript does not flag this when the component is used in JSX, so search for function components with two parameters. `FComponent` and `FComponentT` now take a single parameter.

# Upgrading from 1.2 to 1.3

1.3 changes how props evaluated at each render and event props work. Both changes turn code that silently did nothing into compile errors or working code.

## Required changes in 1.3

### `lazy` is now `live`, returns a `Thunk`, and a bare function is no longer a valid prop value

`lazy` is renamed to `live`: the value is not computed once later, but again at every render, so it stays current with the model. `lazy` is gone. A search and replace of `lazy(` with `live(` covers it.

`lazy(f)` used to mark `f` and return it. `live(f)` returns a `Thunk` object that holds `f`. The prop types accept a value or a `Thunk`, so a function passed without `live` is now a type error:

```tsx
<div class={() => cc({ active: vm.active })} />        // 1.2 compiled, 1.3 is a type error
<div class={live(() => cc({ active: vm.active }))} />  // evaluated at each render
```

A bare function was never evaluated: jmc set the function itself as the property. Each place the compiler now flags was rendering wrongly before, and needs `live` around it.

Event props still take plain functions.

### Event prop names are lowercase

The event prop types now use the DOM's lowercase names, matching the other event props: `oncopy`, `onpaste`, `oncompositionend`, `onabort`, `onplay`, `onended`, and so on. The camel-cased names (`onCopy`, `onPlay`, …) are type errors now. They never worked: they were set as properties that the element doesn't have.

## Behaviour changes in 1.3

### Event props are attached with `addEventListener`

A prop starting with `on` whose value is a function is attached as a listener for the event named by the rest of the prop: `onclick` listens to `click`, `onmy-event` to `my-event`. Custom events and events without an `on…` property on the element now work. The element's `on…` property is no longer set, so code reading `element.onclick` gets `null`.

### `mounted` runs after the render has finished

`mounted` callbacks of elements and class components used to run during the render, when the rest of the tree might not be built or connected yet. They now run after the render, when the whole tree is in the document. Children run before their parents.

### `list` is always set as an attribute

`jmcconfig.attributes` now includes `list`, so `<input list="…">` sets the attribute. The `list` property is read-only.

## New in 1.3

- **SVG props accept `live`**, as HTML props do.
- **`Thunk`** is exported, the type `live` returns.

# Upgrading from 1.0.x to 1.1

Most of 1.1 is fixes. A few changes need small edits in your code, and some behaviour changed in ways worth checking in your app.

- [Required changes](#required-changes): the code won't compile or will break until you do these
- [Behaviour changes](#behaviour-changes): your code still runs, but renders or updates differently
- [New](#new)
- [Fixes](#fixes)

## Required changes

### `JMXComp` is now `Component`

The class components' base class was renamed along with the library.

```tsx
// 1.0
class Counter extends JMXComp<{ start: number }> { … }

// 1.1
import { Component } from '@snupo/jmc'
class Counter extends Component<{ start: number }> { … }
```

A search and replace of `JMXComp` with `Component` covers it.

### Custom elements are declared on `jsx`, not in a global `JSX` namespace

jmc's element types no longer live in the global `JSX` namespace. TypeScript now finds them on the `jsx` factory function, so they can't clash with the JSX types of other libraries. A custom element declared in the global namespace is no longer seen, and using it is a type error.

```ts
// 1.0
declare global {
    namespace JSX {
        interface IntrinsicElements {
            'my-chart': HtmlHTMLAttributes & { data: number[] }
        }
    }
}

// 1.1
import type { HtmlHTMLAttributes } from '@snupo/jmc'

declare module '@snupo/jmc' {
    namespace jsx {
        namespace JSX {
            interface IntrinsicElements {
                'my-chart': HtmlHTMLAttributes & { data: number[] }
            }
        }
    }
}
```

If your code refers to the type `JSX.IntrinsicElements` directly, use `jsx.JSX.IntrinsicElements`.

`x-autosuggest` was removed from jmc's built-in elements. It belonged to an application. If you use it, declare it as shown above.

### `node.h` is no longer typed on every `Node`

1.0 added the properties `h` (the rendered H) and `ep` to the global `Node` type. 1.1 keeps them internal and no longer changes your `Node` type. At runtime they are still there. If your code reads them, declare them in your project:

```ts
import type { HElement, HComp, J } from '@snupo/jmc'

declare global {
    interface Node {
        h?: HElement | HComp
        ep?: J
    }
}
```

### A class component's `view()` must render exactly one root element

A class component is attached to its root element and updates through it. `view()` returning a fragment or several elements now throws `<Name>.view() must render exactly one root element`. Wrap the content in one element. Returning `null` is allowed: the component then keeps its state and can show itself again later.

## Behaviour changes

### Booleans render nothing

`false` and `true` used to render as the text "false" and "true". Like in React, they now render nothing, so conditions work as expected:

```tsx
<div>{model.error && <p>{model.error}</p>}</div> // 1.0 showed "false" when there was no error
```

`0` still renders as "0". To show a boolean as text, convert it: `{String(flag)}`.

### Children that render nothing keep their place

`null`, `undefined` and booleans now leave an empty text node in the DOM. It's invisible and doesn't appear in `innerHTML`. With it, the elements after a condition keep their position, so they are reused rather than recreated when the condition changes. Inputs keep their focus and value, and islands keep their state. Code that walks `childNodes` or uses `firstChild` may now see these empty text nodes. `children` and `firstElementChild` are unaffected.

### `const` elements: rendered once, then left alone completely

An element with `const` is an island for code outside jmc, such as a map or an editor.

- **Children:** 1.0 never rendered them, not even the first time. 1.1 renders them once, on creation, so `mounted` sees the finished element.
- **Props:** 1.0 kept updating them, so a changed `class` removed the classes a library had added. 1.1 leaves them alone after creation.

The `update` callback still runs on every update. Use it to pass model changes on to the library:

```tsx
<div class='map' const
    mounted={(n) => map = new maplibregl.Map({ container: n })}
    update={() => { map.setStyle(model.style) }}
/>
```

### `updateview` without a target updates `body`

1.0 updated `body` only for `updateview()` with no arguments at all. `updateview({ resized: true })` or `updateview(1)` updated nothing. Now any call without a node or selector updates `body`. The same applies to `updateviewmicro`, `updateviewaf` and `updateviewsync`. Note that `updateviewsync()` with no arguments now updates `body` too. Use `flush()` to only run what is queued.

### Batched updates keep each call's depth and update context

With `updateviewmicro`, `updateviewaf` and `updateviewsync`, all queued calls used to run as one long command list. A depth or update context from one call then applied to the targets of later calls too. Now each call keeps its own. A node queued several times, whether by selector or by reference, is still updated only once.

### `updateview` skips nodes that are no longer in the document

When a selector matches nested elements, updating the outer one can replace an inner one. 1.0 then crashed with `Cannot read properties of null`. 1.1 skips such nodes.

### Element `update` callback: `n.h` is the new render

When an element's `update(n, uc)` callback runs, `n.h` now already holds the H of the current render. In 1.0 it was the previous one. Through `n.h.p` the callback sees the new props.

### `loggedmethods`: logs after the call, including the result

`loggedmethodsex` now calls the logger after the method returns, and passes the result as the third argument. `loggedmethods` and `loggedmethodscolored` print it. Consequences: nested calls are logged inner first, and a call that throws is not logged, so the error surfaces as it is.

### `ismounted` returns a boolean

`Component.ismounted` returned the element itself. It now returns `true` or `false`.

## New

- **The automatic JSX runtime.** With `"jsx": "react-jsx"` and `"jsxImportSource": "@snupo/jmc"` in `tsconfig.json`, and the same in your bundler, the compiler imports what JSX needs by itself, so `.tsx` files no longer need `import { jsx, jsxf }`. The classic setup keeps working. See the readme's Install section for both setups.
- **Components get their children in `props.children`**, in both setups, like in React. Class components see them as `this.props.children`. Declare them in the props type: `(p: { title: string, children?: Children })`. With the automatic runtime this is required for type checking, because there TypeScript checks children as a prop. Function components also received their children as the second argument until 1.5, which removed it.
- **`jmcconfig`** holds the settings that adjust jmc:
  - `jmcconfig.debug = true` marks component roots with `comp="Name"`, to see in the dev tools which component rendered what.
  - `jmcconfig.attributes` is the set of prop names always set as attributes, never as properties. It defaults to `selected` and `viewBox`, and you can add your own: `jmcconfig.attributes.add('list')`.
- **Components always receive a props object**, even without props (`<F />`). Destructuring like `({ x }) => …` no longer crashes.
- **A class component's `view()` may return `null`.**

## Fixes

- **Removed props are removed from the DOM:**
  - A prop dropped from the root element of a function component was not removed.
  - Reflected properties like `title` and `id` left an empty attribute behind; they are now removed completely.
  - `aria-label={undefined}` wrote the text "undefined"; it now removes the attribute.
- **Prop changes between loosely equal values are applied:** `0` to `''`, `1` to `true`.
- **`lazy` props:** a dropped or `undefined`-valued `lazy` prop is removed, and `lazy` props are only written to the DOM when their value changes.
- **An element whose `update()` callback handles the update** still gets its new props attached, so a later `updateview` of that element doesn't render stale props.
- **TypeScript projects using `moduleResolution: node16` or `nodenext`** failed to resolve some of jmc's types, or silently got `any`. The published types now resolve in every setup.
