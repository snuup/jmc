import type { Command, J, Selector } from './h.js'

// internal: not exported from index

/**
 * reads an updateview call: first an optional depth, then an optional update context, then the targets.
 * no targets argument: body. an empty list: nothing.
 * uc stays undefined when none is given, so batched calls without one can be told apart from calls with one
 */
export const readcommands = (args: (Command | undefined)[]): [depth: number, uc: J | undefined, targets: Selector[]] => {
    const rest = [...args]
    const depth = typeof rest[0] == 'number' ? rest.shift() as number : 999
    const c = rest[0]
    const uc = typeof c == 'object' && !Array.isArray(c) && !(c instanceof Node) ? rest.shift() as J : undefined
    const t = rest[0] as Selector | Selector[] | undefined
    return [depth, uc, t === undefined ? ['body'] : Array.isArray(t) ? t : [t]]
}
