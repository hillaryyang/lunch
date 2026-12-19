// joining two traced pieces that touch into one outline (the tracing page's "join pieces" button).
// the idea: each piece has a stretch that runs along the other piece. throw those stretches away,
// and stitch what's left of the two outlines together where they met.
import type { Point } from './outline.ts'

const CLOSE = 8   // dots within this many pixels of the other piece count as "along it"
const SAME = 4    // two dots this close are treated as one

function distanceToLine(p: Point, a: Point, b: Point): number {
    const dx = b.x - a.x, dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

// how far p is from the outline through `dots`, and which stretch (dots[at] to dots[at + 1]) is nearest
function nearest(p: Point, dots: Point[]): { distance: number, at: number } {
    let best = { distance: Infinity, at: 0 }
    for (let i = 0; i < dots.length; i++) {
        const d = distanceToLine(p, dots[i], dots[(i + 1) % dots.length])
        if (d < best.distance) best = { distance: d, at: i }
    }
    return best
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// the part of `mine` that does NOT run along `other`, as a path from one meeting point to the other.
// null if the two don't touch (or `mine` is entirely along `other`)
function freePart(mine: Point[], other: Point[]): Point[] | null {
    const n = mine.length
    const along = mine.map(p => nearest(p, other).distance < CLOSE)
    if (!along.some(v => v) || along.every(v => v)) return null

    // start at the last dot of the shared stretch, walk through the free dots,
    // and stop at the first shared dot on the far side
    let start = 0
    for (let i = 0; i < n; i++) {
        if (along[i] && !along[(i + 1) % n]) { start = i; break }
    }
    const path = [mine[start]]
    let i = (start + 1) % n
    while (!along[i]) {
        path.push(mine[i])
        i = (i + 1) % n
    }
    path.push(mine[i])
    return path
}

// stick path b onto the end of path a, turning b around if that makes it line up,
// and dropping dots that double up where they meet
function stitch(a: Point[], b: Point[]): Point[] {
    const end = a[a.length - 1]
    if (apart(end, b[b.length - 1]) < apart(end, b[0])) b = [...b].reverse()
    let rest = b
    if (apart(end, rest[0]) < SAME) rest = rest.slice(1)
    if (rest.length > 0 && apart(a[0], rest[rest.length - 1]) < SAME) rest = rest.slice(0, -1)
    return [...a, ...rest]
}

// one outline around both pieces, or null if they don't touch
export function joinPieces(a: Point[], b: Point[]): Point[] | null {
    const freeA = freePart(a, b), freeB = freePart(b, a)

    // both have a stretch along the other: keep each one's free part and stitch them into a loop
    if (freeA && freeB) return stitch(freeA, freeB)

    // only b's dots sit along a (say b was drawn against one long straight edge of a):
    // open a up at that edge and let b's free part bulge out of it
    const insert = (whole: Point[], free: Point[]): Point[] => {
        const at = nearest(free[0], whole).at
        const before = whole.slice(0, at + 1), after = whole.slice(at + 1)
        return [...stitch(before, free), ...after]
    }
    if (freeB) return insert(a, freeB)
    if (freeA) return insert(b, freeA)
    return null
}
