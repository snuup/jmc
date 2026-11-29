import type {
    H,
    HElement,
    HComp,
    J,
    Command,
    Children,
    HClassComponent,
    HU,
    Selector,
    Targets,
} from './h.js'
import { rebind } from './base.js'
import { readcommands } from './commands.js'
import { jmcconfig, setprops } from './props.js'

const enum NodeType {
    // vaporizes (but for that must be in this file, otherwise not)
    TextNode = 3,
    Comment = 8,
}

/** a node as jmc sees it. kept module-local, so consumers' Node type stays untouched */
type JNode<N extends Node = ChildNode> = N & {
    /** the H this node updates from: the element's own H, or the outermost component rendering it */
    h?: HElement | HComp
    /** the class components rendering this node, outermost first. they hold the instances, found again by position */
    cs?: HClassComponent[]
    /** props last applied to this element. kept apart from h, which may be the owning component's H */
    ep?: J
}

/** mounted callbacks collected by sync, run after it in the lifecycle phase. children before their parents */
let mounts: (() => void)[] = []

let removeexcesschildren = (n: Element, i: number) => {
    let c: ChildNode
    while ((c = n.childNodes[i])) {
        try {
            c.remove()
        } catch { } // due to blur-event-handlers, this can fail
    }
}

/** attaches node n, rendered from h by the components hs (outermost first), to them */
let attach = (n: JNode, h: HElement | HComp, hs: HComp[]) => {
    n.h = hs[0] ?? h
    n.cs = hs.filter(x => x.kind == 3)
}

/** synchronizes children starting at the i-th node. returns the index after the last child synchronized */
let syncchildren = (
    p: Element,
    cn: Children,
    i: number,
    depth: number,
    uc: J,
): number => {
    cn.flat(999).forEach((hc) => (i = sync(p, i, hc, [], depth, uc)))
    return i
}

/** class components must render exactly one root node, they are attached to it and update through it */
let assertnonfragment = (h: HClassComponent, hv: HU, i: number, j: number) => {
    if (j - i != 1 || hv?.kind == 4) throw new Error(`${h.tag.name}.view() must render exactly one root element`)
}

function sync(
    parent: Element,
    i: number,
    h: HU,
    hs: HComp[], // the components rendering h, outermost first
    depth: number,
    uc: J,
): number {
    let c: JNode | undefined = parent.childNodes[i]

    // null, undefined and booleans render nothing, like in React, so {cond && <b />} works. 0 is still rendered.
    // nothing still takes its slot, as a placeholder: so the siblings after it keep their position, and with it their state
    if (h == null || typeof h == 'boolean') {
        if (!hs.some(x => x.kind == 3)) h = '' // an empty text node, invisible
        else {
            // a class component rendering nothing is attached to a comment, so it keeps its state and can show itself again
            if (c?.nodeType != NodeType.Comment) {
                let n = new Comment()
                c ? c.replaceWith(n) : parent.append(n)
                c = n
            }
            attach(c, hs[0], hs)
            return i + 1
        }
    }

    switch (h.kind) {
        case 1: {
            // element
            let n: Element & JNode
            let { tag, cn = [], p } = h

            let fresh = (<Element>c)?.tagName?.toLowerCase() != tag.toLowerCase()
            if (fresh) {
                let ns =
                    p.xmlns ??
                    (parent.tagName == 'foreignObject'
                        ? 'http://www.w3.org/1999/xhtml'
                        : parent.namespaceURI)
                n = document.createElementNS(ns, tag)
                c ? c.replaceWith(n) : parent.appendChild(n)
            } else n = c as Element & JNode

            attach(n, h, hs) // before update(), which may handle the update itself
            if (jmcconfig.debug && hs[0]) n.setAttribute('comp', hs[0].tag.name)
            if (!fresh && p.update?.(n, uc)) return i + 1

            // a const element is an island: jmc renders it once, then foreign code owns it. update() still runs
            if (fresh || !p.const) {
                n.ep = setprops(n, n.ep, p)
                if (--depth && !tag.includes('-')) { // web components render their own children
                    const j = syncchildren(n, cn, 0, depth, uc)
                    removeexcesschildren(n, j)
                }
            }
            if (fresh && p.mounted) mounts.push(() => p.mounted(n))

            return i + 1
        }

        case 2: {
            // function component
            let hr = h.tag(h.p)
            return sync(parent, i, hr, [...hs, h], depth, uc)
        }

        case 3: {
            // class component. reuses the instance attached to c, if c renders the same class at the same position
            let outer = hs.filter(x => x.kind == 3)
            let old = c?.cs?.[outer.length]
            if (old?.tag != h.tag) old = undefined
            let ci = old ? old.i! : (h.i = rebind(new h.tag(h.p)))
            if (old) {
                ci.props = old.p = h.p // set attached p too, for a repeatable update through the node
                if (ci.update?.(uc)) { // update() substitutes view/sync when returning truthy
                    c!.h = hs[0] ?? old // the components below old stay attached
                    c!.cs = [...outer, ...c!.cs!.slice(outer.length)]
                    return i + 1
                }
            }
            let hv = ci.view()
            let j = sync(parent, i, hv, [...hs, old ?? h], depth, uc) // the attached H, so updates find the instance
            assertnonfragment(h, hv, i, j)
            ci.element = parent.childNodes[i]
            if (!old && ci.mounted) mounts.push(() => ci.mounted!())
            return j
        }

        case 4: {
            // fragment. hs is deliberately not passed on: a component returning a fragment is not attached
            // to any node, so it cannot update itself, only its parent can update it
            return syncchildren(parent, h.cn ?? [], i, --depth, uc)
        }

        default:
            // textnode
            let s = h.toString()
            if (c?.nodeType == NodeType.TextNode) {
                if (c.textContent != s) c.textContent = s // firefox updates equal text, loosing existing text selection
            } else {
                c ? c.replaceWith(s) : parent.append(s)
            }
            return i + 1
    }
}

export function patch(
    e: Node | null,
    h: H,
    depth = 999,
    uc: J = {},
): HTMLElement | undefined {
    if (!e) return
    if (depth == 0) {
        (e as Element).replaceChildren()
        depth = 999
    }
    let p = e.parentElement!
    let i = [...p.childNodes].indexOf(e as ChildNode)
    sync(p, i, h, [], depth, uc)

    // lifecycle phase: the dom is complete now. taken first, a mounted callback calling updateview collects anew
    let ms = mounts
    mounts = []
    ms.forEach(m => m())

    return p.childNodes[i] as HTMLElement
}

/**
 * renders the targets again with the current model: a selector or node, or a list of them. without targets: body. an empty list: nothing.
 * options come first and apply to all targets: a depth (1: the props of the targets only, 0: their children from scratch),
 * then an update context for the `update` callbacks
 */
export function updateview(targets?: Targets): void
export function updateview(uc: J, targets?: Targets): void
export function updateview(depth: number, targets?: Targets): void
export function updateview(depth: number, uc: J, targets?: Targets): void
export function updateview(...args: (Command | undefined)[]): void {
    const [depth, uc = {}, targets] = readcommands(args)

    // isConnected: a selector's matches are collected upfront, patching one can replace a later one
    const up = (n: JNode<Node>) => { if (n.h && n.isConnected) patch(n, n.h, depth, uc) }

    for (const t of targets)
        if (typeof t == 'string') document.querySelectorAll(t).forEach(up)
        else up(t)
}
