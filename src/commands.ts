import type { Command, J, Selector } from './h.js'

// internal: not exported from index

/**
 * reads an updateview call: first an optional depth, then an optional update context, then the targets (body if none).
 * uc stays undefined when none is given, so batched calls without one can be told apart from calls with one
 */
export const readcommands = (cmds: Command[]): [depth: number, uc: J | undefined, targets: Selector[]] => {
    const rest = [...cmds]
    const depth = typeof rest[0] == 'number' ? rest.shift() as number : 999
    const uc = typeof rest[0] == 'object' && !(rest[0] instanceof Node) ? rest.shift() as J : undefined
    return [depth, uc, rest.length ? rest as Selector[] : ['body']]
}
