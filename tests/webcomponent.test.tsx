import { test, expect, afterEach } from 'vitest'
import { jsx, updateview, WebComponent } from '../src'

let renders = 0

class TestBadge extends WebComponent<{ count?: number }> {
    static props = ['count']
    declare count?: number
    view() { renders++; return <span>{this.props.count ?? '-'}</span> }
}
TestBadge.define('test-badge')

type Badge = HTMLElement & { count?: number }

afterEach(() => document.body.replaceChildren())

test('a property set before define is kept (upgrade)', () => {
    class LateBadge extends TestBadge { } // a tag of its own, defined only after the property is set
    let b = document.createElement('late-badge') as Badge
    b.count = 7 // still a plain element: becomes an own property
    document.body.append(b)
    LateBadge.define('late-badge')
    expect(b.innerHTML).toBe('<span>7</span>')
    expect(Object.hasOwn(b, 'count')).toBe(false)
    expect(b.count).toBe(7)
})

test('a property set before connecting renders once connected', () => {
    let b = document.createElement('test-badge') as Badge
    b.count = 1
    expect(b.innerHTML).toBe('')
    document.body.append(b)
    expect(b.innerHTML).toBe('<span>1</span>')
})

test('setting a property renders again, reusing the element', () => {
    let b = document.createElement('test-badge') as Badge
    document.body.append(b)
    let span = b.firstChild
    b.count = 2
    expect(b.innerHTML).toBe('<span>2</span>')
    expect(b.firstChild).toBe(span)
})

test('moving the element keeps one rendered root', () => {
    let b = document.createElement('test-badge') as Badge
    b.count = 3
    document.body.append(b)
    let div = document.createElement('div')
    document.body.append(div)
    div.append(b)
    expect(b.innerHTML).toBe('<span>3</span>')
})

test('children given in the page are replaced by the view', () => {
    let b = document.createElement('test-badge') as Badge
    b.innerHTML = '<i>fallback</i>'
    document.body.append(b)
    expect(b.innerHTML).toBe('<span>-</span>')
})

test("jmc's updateview on the root renders view() again", () => {
    let b = document.createElement('test-badge') as Badge
    b.count = 4
    document.body.append(b)
    let before = renders
    updateview(b.firstChild!)
    expect(renders).toBe(before + 1)
    expect(b.innerHTML).toBe('<span>4</span>')
})
