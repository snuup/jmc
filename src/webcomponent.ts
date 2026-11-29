import { jsx, type HU, type J } from './h.js'
import { patch } from './jmc.js'

/**
 * A web component whose content jmc renders from `view()`, like a class component. Light DOM only.
 *
 * Props are properties of the element. Setting one renders the content again.
 * The element may get props at any time: before it is connected, before it is
 * defined (upgraded), and it may be moved in the document.
 *
 * ```tsx
 * class TodoBadge extends WebComponent<{ count?: number }> {
 *     static props = ['count']
 *     declare count?: number // typing only. `declare` emits no field, a field would hide the property
 *     view() { return <span class='badge'>{this.props.count}</span> }
 * }
 * TodoBadge.define('todo-badge')
 * ```
 *
 * The element owns its children: they are replaced by the rendered view.
 * view() renders exactly one node, never a fragment.
 * Prop names must not be names of HTMLElement properties (title, id, hidden, ...): define() would hide them.
 */
export abstract class WebComponent<P extends J = {}> extends HTMLElement {

    /** prop names. define() turns each into a property of the element */
    static props: string[] = []

    /** the current props, set through the element's properties */
    props = {} as P

    /** the rendered content: the node view() rendered to, a child of this element */
    root?: ChildNode

    abstract view(): HU

    constructor() {
        super()
        // a property set before the element was upgraded is an own property that hides the accessor: move it into props
        for (const k of (this.constructor as typeof WebComponent).props)
            if (Object.hasOwn(this, k)) {
                const v = (this as any)[k]
                delete (this as any)[k]
                ;(this.props as any)[k] = v
            }
    }

    connectedCallback() {
        this.updateview()
    }

    /** renders view() with the current props. while not connected nothing renders, connecting renders */
    updateview() {
        if (!this.isConnected) return
        if (this.root?.parentNode != this) this.replaceChildren(this.root = new Comment()) // first render: a placeholder to patch
        this.root = patch(this.root!, jsx(this.render, {}))
    }

    // a function component, so jmc's updateview(root) also renders view() again with the current props
    private render = () => this.view()

    /** turns the prop names into properties and registers the element under tag */
    static define(tag: string) {
        for (const k of this.props)
            Object.defineProperty(this.prototype, k, {
                get(this: WebComponent) { return (this.props as any)[k] },
                set(this: WebComponent, v: unknown) { (this.props as any)[k] = v; this.updateview() },
                configurable: true,
            })
        customElements.define(tag, this as unknown as CustomElementConstructor)
    }
}
