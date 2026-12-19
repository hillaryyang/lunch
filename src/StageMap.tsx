// the little map under each food: its cut-out pictures, with a curved arrow from one to the next
// and a label on each arrow saying what happens ("cube", "air fry").
import { dotsPath } from './outline.ts'
import './StageMap.css'

export type Stage = {
    img: string    // the cut-out picture, a path inside public/
    name: string   // what it shows, for screen readers ("cubed")
    how?: string   // what you do to get here from the picture before: the arrow's label ("cube")
}

type XY = { x: number, y: number }

// where things sit on a map. every number is a percent of the map's WIDTH (heights too),
// so the whole map scales together. pictures are half the map wide.
type Layout = {
    height: number
    pics: XY[]   // top-left corner of each picture
    arrows: {
        // the arrow's rough route: it leaves `from`, bends toward `pull1` then `pull2`, and lands on `to`
        from: XY, pull1: XY, pull2: XY, to: XY
        label: XY   // where the arrow's label goes
    }[]
}

// three pictures: a zig-zag. top left, middle right, bottom left
const THREE: Layout = {
    height: 104,
    pics: [{ x: 0, y: 2 }, { x: 50, y: 33 }, { x: 3, y: 68 }],
    arrows: [
        { from: { x: 48.5, y: 14 }, pull1: { x: 56, y: 7 }, pull2: { x: 75, y: 10 }, to: { x: 75, y: 31 }, label: { x: 59, y: 2.5 } },
        { from: { x: 66.5, y: 67.5 }, pull1: { x: 69, y: 78 }, pull2: { x: 63, y: 85 }, to: { x: 53.5, y: 84.5 }, label: { x: 70, y: 78 } },
    ],
}

// two pictures: left, then right and a little lower
const TWO: Layout = {
    height: 60,
    pics: [{ x: 0, y: 6 }, { x: 50, y: 24 }],
    arrows: [
        { from: { x: 48.5, y: 16 }, pull1: { x: 56, y: 8 }, pull2: { x: 74.5, y: 10 }, to: { x: 75, y: 23.5 }, label: { x: 59, y: 4 } },
    ],
}

// ---------- drawing an arrow that looks hand-drawn ----------
// a ruled arrow is one perfect curve of one thickness. a pen arrow wobbles a little, is thicker where
// the pen pressed and thinner where it lifted, and its head is two quick uneven flicks.
// so: wobble the curve, then draw each stroke as a filled shape whose thickness changes along it.

// a random-number maker that always gives the same numbers for the same word,
// so each food's arrows look different from the others but never change between visits
function randomFrom(word: string): () => number {
    let a = 2166136261
    for (const ch of word) a = Math.imul(a ^ ch.charCodeAt(0), 16777619)
    return () => {
        a = (a + 0x6D2B79F5) | 0
        let t = Math.imul(a ^ (a >>> 15), a | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

// one pen stroke along some points, as a filled outline. thickness(t) says how thick it is
// from its start (t = 0) to its end (t = 1)
function stroke(points: XY[], thickness: (t: number) => number): string {
    const left: XY[] = [], right: XY[] = []
    for (let i = 0; i < points.length; i++) {
        const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)]
        const len = Math.hypot(after.x - before.x, after.y - before.y) || 1
        // (nx, ny) points sideways from the stroke: step that way and the other way for its two edges
        const nx = -(after.y - before.y) / len, ny = (after.x - before.x) / len
        const half = thickness(i / (points.length - 1)) / 2
        left.push({ x: points[i].x + nx * half, y: points[i].y + ny * half })
        right.push({ x: points[i].x - nx * half, y: points[i].y - ny * half })
    }
    // down one edge and back up the other
    return dotsPath([...left, ...right.reverse()])
}

function sketchArrow(a: Layout["arrows"][number], seed: string): string {
    const random = randomFrom(seed)
    const between = (lo: number, hi: number) => lo + random() * (hi - lo)
    const nudge = (p: XY, by: number): XY => ({ x: p.x + between(-by, by), y: p.y + between(-by, by) })

    // every arrow takes a slightly different route
    const p0 = nudge(a.from, 0.7), p1 = nudge(a.pull1, 2.4), p2 = nudge(a.pull2, 2.4), p3 = nudge(a.to, 0.5)

    // two slow waves for the hand's wobble
    const w1 = { size: between(0.22, 0.48), speed: between(0.8, 1.4), start: random() }
    const w2 = { size: between(0.08, 0.2), speed: between(2.2, 3.4), start: random() }

    const line: XY[] = []
    const steps = 18
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, u = 1 - t
        // the smooth curve (a cubic bezier)...
        const x = u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x
        const y = u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
        // ...its direction here...
        const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x)
        const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y)
        const len = Math.hypot(dx, dy) || 1
        // ...and the wobble, pushed sideways. none at the two ends, so the arrow still lands on target
        const wobble = Math.sqrt(Math.sin(Math.PI * t)) * (
            w1.size * Math.sin(2 * Math.PI * (w1.speed * t + w1.start)) +
            w2.size * Math.sin(2 * Math.PI * (w2.speed * t + w2.start)))
        line.push({ x: x - dy / len * wobble, y: y + dx / len * wobble })
    }

    // the pen presses in, then lifts off toward the end
    const weight = between(0.4, 0.5)
    const body = stroke(line, t => weight * (0.7 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.5))) * (1 - 0.5 * t * t * t))

    // the head: two flicks back from the tip, at uneven angles and lengths, each slightly bent
    const tip = line[steps], back = line[steps - 2]
    const heading = Math.atan2(back.y - tip.y, back.x - tip.x)   // pointing back along the arrow
    const flick = (turn: number, length: number, bend: number, overshoot: number): string => {
        const angle = heading + turn
        const points: XY[] = []
        for (let i = 0; i <= 5; i++) {
            const t = i / 5
            const along = -overshoot + t * (length + overshoot)   // starts a touch past the tip
            const side = bend * Math.sin(Math.PI * t)
            points.push({
                x: tip.x + Math.cos(angle) * along - Math.sin(angle) * side,
                y: tip.y + Math.sin(angle) * along + Math.cos(angle) * side,
            })
        }
        return stroke(points, t => weight * (0.85 - 0.45 * t))
    }
    const head1 = flick(between(0.48, 0.68), between(3.4, 4.6), between(-0.3, 0.3), between(0, 0.5))
    const head2 = flick(-between(0.46, 0.7), between(3.0, 4.4), between(-0.3, 0.3), between(0, 0.35))

    return body + " " + head1 + " " + head2
}

export function StageMap({ food, stages, base }: { food: string, stages: Stage[], base: string }) {
    const layout = stages.length >= 3 ? THREE : TWO
    // css "top" is a percent of the map's height, but our numbers are percents of its width: convert
    const down = (y: number) => (y / layout.height * 100) + "%"

    return (
        <div className="map" style={{ aspectRatio: `100 / ${layout.height}` }}>
            {stages.slice(0, layout.pics.length).map((s, i) => (
                <img
                    key={s.img}
                    className="map-pic"
                    src={base + s.img}
                    alt={`${food}, ${s.name}`}
                    style={{ left: layout.pics[i].x + "%", top: down(layout.pics[i].y) }}
                />
            ))}

            {/* the arrows are drawn in one svg laid over the whole map, in the same percent units */}
            <svg className="map-arrows" viewBox={`0 0 100 ${layout.height}`} aria-hidden="true">
                {layout.arrows.map((a, i) => (
                    <path key={i} d={sketchArrow(a, food + i)} />
                ))}
            </svg>

            {layout.arrows.map((a, i) => (
                <span key={i} className="map-label" style={{ left: a.label.x + "%", top: down(a.label.y) }}>
                    {stages[i + 1]?.how}
                </span>
            ))}
        </div>
    )
}
