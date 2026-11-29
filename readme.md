# jmc

A minimal JSX/TSX view library that syncs your views directly with the real DOM.

- small enough to read in one sitting: the core is a single file of about 200 lines
- statically typed views with TSX
- you decide what to update and when: one call, scoped to any element
- plain objects as model, plain classes as controller, nothing hidden in between

```tsx
import { patch, updateview } from '@snupo/jmc'

const model = { count: 0 }

const App = () =>
    <body>
        <button onclick={() => { model.count++; updateview() }}>+1</button>
        <span>{model.count}</span>
    </body>

patch(document.body, <App />)
```

Upgrading from 1.0? See [UPGRADING.md](UPGRADING.md).

## Working with Claude and other coding agents

jmc ships a [design guide](design-guide.md) that explains to coding agents how a jmc app is structured: model, view and controller, and the rules between them. To have Claude follow it in your app, reference it from your project's `CLAUDE.md`:

```md
This app uses jmc. Follow @node_modules/@snupo/jmc/design-guide.md
```

The `@` import loads the guide into every session, and it stays current when you update jmc.

## Install

```sh
npm install @snupo/jmc
```

Tell TypeScript and your bundler to take JSX from jmc. jmc supports both JSX setups that TypeScript offers.

### Automatic runtime (recommended)

The compiler imports what JSX needs by itself, so your `.tsx` files need no JSX import. In `tsconfig.json`:

```jsonc
{
    "compilerOptions": {
        "jsx": "react-jsx",
        "jsxImportSource": "@snupo/jmc"
    }
}
```

Your bundler needs the same. With Vite's oxc transformer:

```ts
// vite.config.ts
export default defineConfig({
    oxc: {
        jsx: { runtime: 'automatic', importSource: '@snupo/jmc' },
    },
})
```

With esbuild, the options are `jsx: 'automatic'` and `jsxImportSource: '@snupo/jmc'`.

### Classic

Every `.tsx` file imports jmc's factory functions `jsx`, and `jsxf` if it uses fragments (`<>…</>`). In `tsconfig.json`:

```jsonc
{
    "compilerOptions": {
        "jsx": "react",
        "jsxFactory": "jsx",
        "jsxFragmentFactory": "jsxf"
    }
}
```

With Vite's oxc transformer:

```ts
// vite.config.ts
export default defineConfig({
    oxc: {
        jsx: { runtime: 'classic', pragma: 'jsx', pragmaFrag: 'jsxf' },
    },
})
```

With esbuild, the options are `jsxFactory: 'jsx'` and `jsxFragment: 'jsxf'`.

Both setups render the same, and the same components work in both.

## The idea

An application is split into three parts with clear responsibilities.

**Model**: a plain object. No proxies, no observables, no special setters. You change a value by assigning it. The model instance itself stays stable.

**Controller**: a plain class whose methods are the application's operations. Only the controller changes the model. Other parts, like the view, treat it as read-only. After an action, the controller updates the parts of the view that the action affected.

Deciding which parts to update is a small, explicit step for the programmer. In return, there is no hidden machinery to learn, debug or work around, and no diffing of old and new state.

**View**: the DOM, described with statically typed TSX. jmc renders it and keeps it in sync. An update can be as coarse as the whole page or as fine as a single element.

## Rendering and updating

`patch(node, h)` renders `h` in place of `node` and returns the rendered element. The usual start is to patch `document.body` with a `<body>` element:

```tsx
patch(document.body, <App />)
```

`updateview(targets?)` brings rendered parts of the page up to date. jmc remembers how each element was rendered, so it renders it again with the current model:

```tsx
updateview()                     // the whole body
updateview('#todos')             // all elements matching a selector
updateview(element)              // one element
updateview(['#todos', '.badge']) // several targets: a list
updateview([])                   // an empty list: nothing
```

jmc compares the new render with the existing DOM and changes only what differs. Existing elements are reused, so focus, selection and scroll positions stay intact.

Two options can come before the targets, in this order. They apply to all targets of the call:

- **a depth** (number). `updateview(1, el)` updates only the props of `el`, not its children. `updateview(0, el)` discards the children of `el` and renders them from scratch.
- **an update context** (object), passed to all `update` callbacks (see below): `updateview({ resized: true })`, or with both options `updateview(1, { resized: true }, el)`.

```ts
updateview(depth?, updatecontext?, targets?)
```

Without targets, `updateview` updates `body`. An empty list updates nothing, so a list computed at runtime can be passed as it is: `updateview(changed.map(id => '#row' + id))`.

### Batching

These variants collect updates and run them together:

| function | runs the update |
|---|---|
| `updateviewmicro(...)` | at the next microtask |
| `updateviewaf(...)` | at the next animation frame |
| `updateviewsync(...)` | immediately, together with everything queued |
| `flush()` | runs everything queued, immediately |

An element queued several times is updated once.

## Components

### Function components

A function component receives its props and children and returns JSX:

```tsx
const TodoList = (p: { items: string[] }) =>
    <ul id='todos'>{p.items.map(t => <li>{t}</li>)}</ul>

patch(document.body, <body><h1>Todos</h1><TodoList items={model.todos} /></body>)

model.todos.push('bread')
updateview('#todos') // runs TodoList again
```

When you update the root element of a function component, the function runs again. A component that returns a fragment has no single root element. It is updated through its parent.

A component gets its children in `props.children`, as an array:

```tsx
const Box = (p: { title: string, children?: Children }) =>
    <section title={p.title}>{p.children}</section>

<Box title='hello'><b>world</b></Box>
```

### Class components

A class component keeps state between renders. Its instance is created once and reused as long as the same class is rendered at the same place:

```tsx
class Counter extends Component<{ start: number }> {
    count = this.props.start
    inc() { this.count++; this.updateview() }
    view(): H { return <button onclick={this.inc}>{this.count}</button> }
}

patch(document.body, <body><Counter start={5} /></body>)
```

| member | |
|---|---|
| `view()` | returns the component's JSX: exactly one root element, or `null` to render nothing |
| `props` | the current props, updated on every render by the parent |
| `element` | the rendered root element |
| `mounted()` | called once, after the first render, when the whole tree is in the DOM |
| `update(uc)` | called before each re-render. Return `true` to skip the re-render, for example after updating the DOM yourself |
| `updateview()` | updates this component |
| `ismounted` | `true` once rendered |

Methods are bound to the instance, so they can be used directly as event handlers, as `onclick={this.inc}` above shows.

A component whose `view()` returns `null` keeps its state and can show itself again later.

### Web components

`WebComponent` is the base class for a web component whose content jmc renders, for pages that don't use jmc themselves. Like a class component, it has `props` and `view()`. The names in `static props` become properties of the element; setting one renders the content again.

```tsx
class TodoBadge extends WebComponent<{ count?: number }> {
    static props = ['count']
    declare count?: number
    view() { return <span class='badge'>{this.props.count}</span> }
}
TodoBadge.define('todo-badge')
```

```js
document.querySelector('todo-badge').count = 3
```

Properties can be set at any time: before the element is defined, before it is connected, and after it was moved. The content is rendered in the light DOM, in place of the element's children.

`view()` renders exactly one node, never a fragment.

Declare the properties' types with `declare`. A plain field would create an own property that hides the property `define` creates. Prop names must not be names of `HTMLElement` properties (`title`, `id`, `hidden`, …).

## Elements

### Props: attributes and properties

jmc sets a prop as a DOM **property** when the value is an object or a function, or when the element has a property of that name, as `value` and `checked` do. Otherwise it sets an **attribute**. Names listed in `jmcconfig.attributes` are always set as attributes (see [Configuration](#configuration)). `style` given as a string is set as an attribute.

A prop starting with `on` whose value is a function is attached with `addEventListener`, the event name being the rest of the prop name, case kept: `onclick` listens to `click`, `onmy-event` to `my-event`. So custom events work as well as built-in ones. Replacing the function swaps the listener, removing the prop removes it.

`null`, `undefined` and `false` remove the attribute. On `aria-*` attributes, `false` is kept as the value `"false"`.

A prop whose value is wrapped in `live` is evaluated at each render:

```tsx
<dd class={live(() => cc('item', { active: model.active }))} />
```

### Children

Strings and numbers render as text. `null`, `undefined`, `false` and `true` render nothing, so conditions read naturally:

```tsx
<div>{model.error && <p class='error'>{model.error}</p>}</div>
```

A child that renders nothing still keeps its place, as an invisible empty text node. So when `model.error` appears or disappears, the elements after it stay the same elements, with their focus, scroll position and state.

Arrays are flattened, so `items.map(…)` works anywhere. jmc matches children by position, so elements inside a list that grows or shrinks can be reused for different items.

### Lifecycle callbacks

Elements accept two lifecycle callbacks:

```tsx
<canvas
    mounted={(n) => draw(n)}                          // once, after the element is created
    update={(n, uc) => { draw(n, uc); return true }}  // before each update. true: skip the default update
/>
```

`mounted` callbacks, of elements and class components alike, run after the render has finished, so they see the complete DOM, connected to the document. Children run before their parents. `update` runs during the render, because its result decides whether jmc updates the element.

### Islands

Some content is managed by other code, such as a map or an editor. Mark its element with `const`: jmc renders the element and its children once, then never touches it again, neither its props nor its children. The library can take over in `mounted`, and the `update` callback passes later model changes on to it:

```tsx
<div class='map' const
    mounted={(n) => map = new maplibregl.Map({ container: n })}
    update={() => { map.setStyle(model.style) }}
/>
```

The `const` attribute stays visible in the DOM, which helps to spot islands in the dev tools.

jmc also leaves the children of web components (tags containing `-`) to the component itself.

### SVG

SVG is a different world from HTML, so entering it is explicit: `<svg>` needs its namespace, and the types require it. Its children inherit the namespace, and the children of `<foreignObject>` are HTML again:

```tsx
<svg xmlns='http://www.w3.org/2000/svg'><circle r={5} /></svg>
```

### Custom elements

jmc's element types live on the `jsx` function, not in a global `JSX` namespace. So they never clash with the JSX types of other libraries in the same project. Declare your own tags and their props by extending them:

```ts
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

## Configuration

`jmcconfig` holds the settings that adjust jmc:

```ts
import { jmcconfig } from '@snupo/jmc'

jmcconfig.debug = true           // mark component roots with comp="Name"
jmcconfig.attributes.add('list') // always set this prop as an attribute
```

**`debug`**: every component root shows the component's name, as in `<section comp="Panel">`, so the dev tools reveal which component rendered what. The attribute is only set while `debug` is on. To switch it from the browser console, make the object reachable there with `mount({ jmcconfig })`, then run `jmcconfig.debug = true; updateview()`.

**`attributes`**: the prop names that jmc always sets as attributes, even where the element has a property of that name. By default `selected` and `viewBox`.

## Utilities

| | |
|---|---|
| `cc(...)` | joins class names. Objects contribute their keys with truthy values: `cc('item', { active })` |
| `<When cond={…}>` | renders its children only if `cond` is true |
| `live(f)` | a prop value that is evaluated at each render |
| `closestby(node, pred)` | the nearest ancestor (or the node itself) matching `pred` |
| `focuselement(node)` | focuses the node |
| `ls` | localStorage as an object, values stored as JSON: `ls.user = { name }`, `ls.user` (`null` if missing), `delete ls.user` |
| `rebind(o)` | binds the prototype methods of `o` to `o` |
| `mount({ … })` | puts values on `globalThis`, handy for debugging in the console |
| `loggedmethods(o)` | logs each method call of `o` with its arguments and result |

### `ls`: localStorage as an object

`ls` reads and writes `localStorage` like an object. Values are stored as JSON, so numbers, booleans, arrays and objects come back as they were put in:

```ts
ls.user = { name: 'x', tags: ['a'] }   // localStorage.setItem('user', '{"name":"x","tags":["a"]}')
ls.user                                // { name: 'x', tags: ['a'] }
ls.missing                             // null
ls.user = undefined                    // removes the key, like delete ls.user
```

- **Typed keys.** Declare the keys of your app by augmenting jmc's interface `LocalStorage`, in any `.ts` file of the project that has an `import` or `export`. Declared keys are checked, all others are `any`:

  ```ts
  declare module '@snupo/jmc' {
      interface LocalStorage { settings: { dark: boolean }, lastpage: string }
  }

  ls.settings = { dark: true }   // checked
  ls.lastpage = 5                // error: not a string
  ```

  A read of a missing key gives `null`, which the declared type does not show. Write `ls.settings ?? defaults`.
- Every property reads as `null` when there is no value, also names like `length` or `getItem`. Use `localStorage` itself for the storage methods.
- A stored value that is not valid JSON, for example one written by other code, makes the read throw.
- The real `localStorage` is only touched when a property is used, so importing jmc works on a server or in node.
- In a jmc app, keep it in the controller: load into the model at start (`m.settings = ls.settings ?? defaults`) and write in the controller method that changes the model. The view never reads `ls`.

## Ready-made components

`@snupo/jmc/comps` has input components for common needs: `TextArea` that grows with its text, `NumberStepper`, `RangeSlider`, `Select`, `ComboBox`, `DataListInput`, `Checkbox` with a third state, `ToggleGroup`, `RadioGroup`, `Tabs` and `Icon`. They are light DOM, themed with CSS variables, and follow the model and controller architecture. See [components.md](components.md).

## License

[MIT](LICENSE)
