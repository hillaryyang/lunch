// hand-traced outlines of each food in the bowl photo.
// the tracing page (localhost:5173/?trace) makes them, and the intro uses them to light foods up.

// the bowl picture's size in pixels. every traced point is a position on this picture
export const BOWL_W = 1200
export const BOWL_H = 1155

export type Point = {
    x: number
    y: number
    corner?: boolean   // true = a sharp corner here (the edge of a tofu cube) instead of a smooth bend
}

// one piece of a food: its dots, in order along the edge
export type Shape = {
    dots: Point[]
    open?: boolean   // true = still being drawn: the line follows the dots but isn't closed into a loop yet
}

export type Outlines = Record<string, Shape[]>   // food id -> its pieces (a food can have a few)

// turn dots into a smooth curve that passes exactly through every one of them.
// closed = it loops back to the first dot. the result is an SVG path string like "M 10 20 C ...",
// which the browser can draw or cut along
export function dotsPath(dots: Point[], closed = true): string {
    const n = dots.length
    if (n < 2 || (closed && n < 3)) return ""
    // the dot at position i. a closed loop wraps around (at(-1) is the last dot);
    // an open line just stops at its ends
    const at = (i: number) => closed ? dots[((i % n) + n) % n] : dots[Math.max(0, Math.min(n - 1, i))]

    let d = `M ${at(0).x} ${at(0).y}`
    const stretches = closed ? n : n - 1
    for (let i = 0; i < stretches; i++) {
        const before = at(i - 1), from = at(i), to = at(i + 1), after = at(i + 2)
        const gap = Math.hypot(to.x - from.x, to.y - from.y)

        // each stretch between two dots is a curve with two "handles" that set its direction.
        // a handle points along the line between the dot's two neighbors, which is what makes the
        // bend smooth. a corner dot gets no handle, so the curve turns sharply there
        const handle = (dx: number, dy: number) => {
            let hx = dx / 6, hy = dy / 6
            const len = Math.hypot(hx, hy)
            const most = gap * 0.4   // never longer than this, or the curve bulges past the dots
            if (len > most && len > 0) { hx *= most / len; hy *= most / len }
            return { hx, hy }
        }
        const h1 = from.corner ? { hx: 0, hy: 0 } : handle(to.x - before.x, to.y - before.y)
        const h2 = to.corner ? { hx: 0, hy: 0 } : handle(after.x - from.x, after.y - from.y)

        d += ` C ${r(from.x + h1.hx)} ${r(from.y + h1.hy)}, ${r(to.x - h2.hx)} ${r(to.y - h2.hy)}, ${to.x} ${to.y}`
    }
    return closed ? d + " Z" : d
}

// all of a food's finished (closed) pieces as one path: the shape that lights up
export function foodPath(shapes: Shape[] | undefined): string {
    return (shapes ?? []).filter(s => !s.open).map(s => dotsPath(s.dots)).filter(d => d !== "").join(" ")
}

const r = (v: number) => Math.round(v * 10) / 10
