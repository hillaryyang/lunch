// the tracing page: localhost:5173/?trace   (only on your laptop, it isn't part of the published site)
// click along a food's edge to drop dots. the line follows the dots, and closes into an outline when
// you click the first dot again. Save writes src/outlines.json, which the intro uses to light foods up.
// "bowl" is the bowl's own edge: scripts/make-highlights.py cuts the bowl picture along it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { BOWL_W, BOWL_H, dotsPath, foodPath } from './outline.ts'
import type { Outlines, Point, Shape } from './outline.ts'
import { joinPieces } from './join.ts'
import PHOTO from './bowl-photo.webp'   // the same view with nothing cut away, for tracing the bowl's edge
import './Trace.css'

const FOODS = ["tofu", "chickpeas", "squash", "brussels", "cauliflower", "tomatoes", "cucumber", "pickles", "bowl"]
const BOWL = import.meta.env.BASE_URL + "intro/bowl.webp"
const STORE = "optimal-lunch-outlines"   // your work is also kept in the browser, so a reload never loses it
const EMPTY: Shape = { dots: [], open: true }

// an earlier version of this page stored a piece as a bare list of dots: accept that too
function tidyUp(raw: Record<string, unknown[]>): Outlines {
    const out: Outlines = {}
    for (const f in raw) out[f] = raw[f].map(s => Array.isArray(s) ? { dots: s as Point[] } : s as Shape)
    return out
}

export default function Trace() {
    const [outlines, setOutlines] = useState<Outlines>({})
    const [food, setFood] = useState(FOODS[0])
    const [index, setIndex] = useState(0)                           // which piece of this food you're on
    const [selected, setSelected] = useState<number | null>(null)   // which dot is selected
    const [zoom, setZoom] = useState(1)
    const [preview, setPreview] = useState(false)
    const [straight, setStraight] = useState(false)   // on = new dots are sharp corners (for boxy things like tofu)
    const [mouse, setMouse] = useState<Point | null>(null)          // where the mouse is, for the line that follows it
    const [status, setStatus] = useState("")

    const history = useRef<Outlines[]>([])      // earlier versions, for undo
    const dragging = useRef(false)
    const stageRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLDivElement>(null)
    const zoomAnchor = useRef<{ fx: number, fy: number, sx: number, sy: number } | null>(null)

    const pieces = outlines[food] ?? []
    const piece = pieces[index] ?? EMPTY
    const dots = piece.dots

    // ---------- loading and saving ----------

    // the browser's copy wins, except for any food it has no finished outline of: that one comes from
    // src/outlines.json (so an outline added to the file, like a first guess at the bowl, shows up here)
    useEffect(() => {
        const kept = localStorage.getItem(STORE)
        const mine: Outlines = kept ? tidyUp(JSON.parse(kept)) : {}
        fetch("/__outlines").then(res => res.json()).catch(() => ({})).then(raw => {
            const file = tidyUp(raw)
            const merged: Outlines = { ...mine }
            for (const f in file) {
                const finished = (mine[f] ?? []).some(s => !s.open && s.dots.length >= 3)
                if (!finished) merged[f] = file[f]
            }
            setOutlines(merged)
        })
    }, [])

    // every change goes through here: remember the old version for undo, keep a copy in the browser
    function change(next: Outlines, remember = true) {
        if (remember) history.current.push(outlines)
        setOutlines(next)
        localStorage.setItem(STORE, JSON.stringify(next))
        setStatus("")
    }

    // replace the piece you're on
    function setPiece(next: Shape, remember = true) {
        const list = [...pieces]
        list[index] = next
        change({ ...outlines, [food]: list }, remember)
    }

    function undo() {
        const last = history.current.pop()
        if (!last) return
        setOutlines(last)
        localStorage.setItem(STORE, JSON.stringify(last))
        setSelected(null)
    }

    async function save() {
        setStatus("saving...")
        // close anything left open, drop pieces too small to be a shape, and round the numbers
        const closed: Outlines = {}
        const file: Outlines = {}
        for (const f of FOODS) {
            closed[f] = (outlines[f] ?? []).map(s => s.dots.length >= 3 ? { dots: s.dots } : s)
            const list = closed[f].filter(s => s.dots.length >= 3)
                .map(s => ({ dots: s.dots.map(p => ({ ...p, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })) }))
            if (list.length > 0) file[f] = list
        }
        change(closed)
        try {
            const res = await fetch("/__outlines", { method: "POST", body: JSON.stringify(file) })
            setStatus(res.ok ? "saved to src/outlines.json" : "couldn't save")
        } catch {
            setStatus("couldn't save")
        }
    }

    // ---------- the mouse ----------

    // where on the bowl picture (in its pixels) the mouse is
    function spot(e: { clientX: number, clientY: number }): Point {
        const box = canvasRef.current!.getBoundingClientRect()
        return {
            x: (e.clientX - box.left) / box.width * BOWL_W,
            y: (e.clientY - box.top) / box.height * BOWL_H,
        }
    }

    // how many picture-pixels one screen-pixel is right now (changes with zoom)
    function scale(): number {
        const box = canvasRef.current?.getBoundingClientRect()
        return box ? BOWL_W / box.width : 1
    }

    function onPointerDown(e: ReactPointerEvent) {
        if (preview || e.button !== 0) return
        const p = spot(e)
        const reach = 9 * scale()   // how close counts as "on" a dot
        const near = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y) < reach
        // shift flips the straight-edges mode for this one dot
        const dot: Point = straight !== e.shiftKey ? { ...p, corner: true } : p

        const hit = dots.findIndex(near)

        // 1. clicking the first dot of an open line closes it into an outline
        if (hit === 0 && piece.open && dots.length >= 3) {
            setPiece({ dots })
            setSelected(null)
            return
        }

        if (hit >= 0) {
            // 2. on a dot: pick it up
            history.current.push(outlines)
            setSelected(hit)
        } else {
            // 3. on a dot of another piece of this food: switch to that piece
            const other = pieces.findIndex((s, i) => i !== index && s.dots.some(near))
            if (other >= 0) {
                goTo(food, other)
                return
            }

            // 4. on the line between two dots: add a dot there
            const stretches = piece.open ? dots.length - 1 : dots.length
            let between = -1
            for (let i = 0; i < stretches && dots.length >= 2; i++) {
                if (distanceToLine(p, dots[i], dots[(i + 1) % dots.length]) < reach * 0.8) {
                    between = i + 1
                    break
                }
            }

            if (between >= 0) {
                setPiece({ ...piece, dots: [...dots.slice(0, between), dot, ...dots.slice(between)] })
                setSelected(between)
            } else if (piece.open) {
                // 5. the line is still open: it carries on to this new dot
                setPiece({ dots: [...dots, dot], open: true })
                setSelected(dots.length)
            } else {
                // 6. this piece is finished, so a click somewhere else starts a new piece
                change({ ...outlines, [food]: [...pieces, { dots: [dot], open: true }] })
                setIndex(pieces.length)
                setSelected(0)
            }
        }
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
    }

    function onPointerMove(e: ReactPointerEvent) {
        const p = spot(e)
        if (dragging.current && selected !== null) {
            // false: one undo step per drag, not one per pixel
            setPiece({ ...piece, dots: dots.map((q, i) => i === selected ? { ...q, x: p.x, y: p.y } : q) }, false)
        } else {
            setMouse(p)
        }
    }

    function onPointerUp() {
        dragging.current = false
    }

    // ---------- the keyboard ----------

    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            const cmd = e.metaKey || e.ctrlKey
            if (cmd && e.key === "z") { e.preventDefault(); undo() }
            else if (cmd && e.key === "s") { e.preventDefault(); save() }
            else if (e.key === "Enter" && piece.open && dots.length >= 3) {
                setPiece({ dots })   // close the outline
                setSelected(null)
            }
            else if (e.key === "Backspace" || e.key === "Delete") {
                const i = selected ?? dots.length - 1   // nothing selected: remove the last dot
                if (i < 0) return
                const left = dots.filter((_, k) => k !== i)
                setPiece({ dots: left, open: piece.open || left.length < 3 })
                setSelected(null)
            }
            else if (e.key === "c" && selected !== null) {
                setPiece({ ...piece, dots: dots.map((q, i) => i === selected ? { ...q, corner: !q.corner } : q) })
            }
            else if (e.key === "n") newPiece()
            else if (e.key === "p") setPreview(v => !v)
            else if (e.key === "Escape") setSelected(null)
            else if (e.key === "=" || e.key === "+") zoomBy(1.25)
            else if (e.key === "-") zoomBy(0.8)
            else if (e.key.startsWith("Arrow") && selected !== null) {
                e.preventDefault()
                const step = e.shiftKey ? 5 : 1
                const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0
                const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0
                setPiece({ ...piece, dots: dots.map((q, i) => i === selected ? { ...q, x: q.x + dx, y: q.y + dy } : q) })
            }
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    })   // no [] here: it re-attaches every time, so it always sees the latest dots

    // ---------- zoom ----------

    function zoomBy(factor: number, at?: { clientX: number, clientY: number }) {
        const stage = stageRef.current!, canvas = canvasRef.current!
        const s = stage.getBoundingClientRect(), c = canvas.getBoundingClientRect()
        // zoom around the mouse (or the middle of the view): remember which spot of the picture
        // is under it, and after resizing scroll so that spot is still there
        const sx = at ? at.clientX - s.left : s.width / 2
        const sy = at ? at.clientY - s.top : s.height / 2
        zoomAnchor.current = { fx: (s.left + sx - c.left) / c.width, fy: (s.top + sy - c.top) / c.height, sx, sy }
        setZoom(z => Math.min(8, Math.max(1, z * factor)))
    }

    useLayoutEffect(() => {
        const a = zoomAnchor.current, stage = stageRef.current, canvas = canvasRef.current
        if (!a || !stage || !canvas) return
        stage.scrollLeft = a.fx * canvas.offsetWidth + canvas.offsetLeft - a.sx
        stage.scrollTop = a.fy * canvas.offsetHeight + canvas.offsetTop - a.sy
        zoomAnchor.current = null
    }, [zoom])

    // pinching on the trackpad arrives as a wheel event with ctrl held
    useEffect(() => {
        const stage = stageRef.current!
        function onWheel(e: WheelEvent) {
            if (!e.ctrlKey && !e.metaKey) return   // a plain two-finger scroll just scrolls
            e.preventDefault()
            zoomBy(Math.exp(-e.deltaY * 0.01), e)
        }
        stage.addEventListener("wheel", onWheel, { passive: false })
        return () => stage.removeEventListener("wheel", onWheel)
    }, [])

    // ---------- pieces ----------

    // switch to a piece, and match the straight-edges mode to how that piece was drawn
    function goTo(f: string, i: number) {
        const target = (outlines[f] ?? [])[i]
        setFood(f)
        setIndex(i)
        setSelected(null)
        if (target && target.dots.length > 0) setStraight(target.dots.every(q => q.corner === true))
    }

    function newPiece() {
        if (dots.length === 0) return   // already on an empty piece
        change({ ...outlines, [food]: [...pieces, { dots: [], open: true }] })
        setIndex(pieces.length)
        setSelected(null)
    }

    function deletePiece() {
        change({ ...outlines, [food]: pieces.filter((_, i) => i !== index) })
        setIndex(Math.max(0, index - 1))
        setSelected(null)
    }

    // merge this food's pieces that touch each other into single outlines
    function join() {
        let list = pieces.filter(s => s.dots.length >= 3)
        let joinedAny = false
        let again = true
        while (again) {
            again = false
            search: for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                    const dots = joinPieces(list[i].dots, list[j].dots)
                    if (dots) {
                        // swap the two pieces for the joined one, then look again from the top
                        list = [...list.filter((_, k) => k !== i && k !== j), { dots }]
                        joinedAny = again = true
                        break search
                    }
                }
            }
        }
        if (!joinedAny) {
            setStatus("those pieces don't touch: drag their edges together first")
            return
        }
        change({ ...outlines, [food]: list })
        setIndex(0)
        setSelected(null)
    }

    // flip the mode, and convert the dots this piece already has
    function toggleStraight() {
        const next = !straight
        setStraight(next)
        if (dots.length > 0) setPiece({ ...piece, dots: dots.map(q => next ? { ...q, corner: true } : { x: q.x, y: q.y }) })
    }

    // ---------- drawing ----------

    const k = scale()   // sizes below are multiplied by this so dots stay the same size on screen
    // the bowl's edge is traced on the uncut photo, so you can see where the rim really ends
    const picture = food === "bowl" ? PHOTO : BOWL
    const litPath = foodPath(pieces)
    const last = dots[dots.length - 1]
    const canClose = piece.open && dots.length >= 3

    return (
        <div className="trace">
            <aside className="trace-side">
                <h1>Trace the foods</h1>

                {/* always shows how this food will light up on the site (finished pieces only) */}
                <div className="trace-mini">
                    <img className="dim" src={picture} alt="" />
                    <Lit id="mini" path={litPath} picture={picture} />
                </div>

                <div className="trace-foods">
                    {FOODS.map(f => {
                        const done = (outlines[f] ?? []).some(s => !s.open && s.dots.length >= 3)
                        return (
                            <button key={f} className={f === food ? "on" : ""} onClick={() => goTo(f, 0)}>
                                {f} {done && <span className="done" title="traced" />}
                            </button>
                        )
                    })}
                </div>

                <div className="trace-pieces">
                    {pieces.map((s, i) => (
                        <button key={i} className={i === index ? "on" : ""} onClick={() => goTo(food, i)}>
                            piece {i + 1} ({s.dots.length} dots{s.open ? ", open" : ""})
                        </button>
                    ))}
                    <button onClick={newPiece}>+ another piece</button>
                    {pieces.length > 0 && <button onClick={deletePiece}>delete this piece</button>}
                    {pieces.length > 1 && <button onClick={join}>join pieces that touch</button>}
                </div>

                <div className="trace-tools">
                    <button onClick={undo}>undo</button>
                    <button onClick={() => zoomBy(0.8)}>zoom out</button>
                    <button onClick={() => zoomBy(1.25)}>zoom in</button>
                    <button className={preview ? "on" : ""} onClick={() => setPreview(v => !v)}>preview</button>
                    <button className={straight ? "on" : ""} onClick={toggleStraight}>straight edges</button>
                </div>

                <button className="trace-save" onClick={save}>Save</button>
                <div className="trace-status">{status}</div>

                <ul className="trace-help">
                    <li>click along the edge to drop dots. the line follows them</li>
                    <li>click the first dot again (or press enter) to close the outline</li>
                    <li>after that, clicking somewhere else starts another piece</li>
                    <li>drag a dot to move it. arrow keys nudge it</li>
                    <li>click on the line to add a dot in between</li>
                    <li>boxy food like tofu: turn on straight edges</li>
                    <li>press c to make one dot sharp or smooth</li>
                    <li>delete removes the selected dot, or the last one</li>
                    <li>pinch or press + and - to zoom</li>
                    <li>cmd-z undoes, cmd-s saves</li>
                </ul>
            </aside>

            <div className="trace-stage" ref={stageRef}>
                <div className="trace-canvas" ref={canvasRef} style={{ width: `calc(min(100%, ${(BOWL_W / BOWL_H * 96).toFixed(1)}vh) * ${zoom})` }}>
                    <img className={preview ? "dim" : ""} src={picture} alt="" draggable={false} />
                    {preview && <Lit id="main" path={litPath} picture={picture} />}

                    <svg
                        className="trace-draw"
                        viewBox={`0 0 ${BOWL_W} ${BOWL_H}`}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerLeave={() => setMouse(null)}
                        style={{ visibility: preview ? "hidden" : "visible" }}
                    >
                        {/* the other foods' outlines, faintly, so neighbors can line up */}
                        {FOODS.filter(f => f !== food).map(f => (
                            <path key={f} className="other" d={foodPath(outlines[f])} />
                        ))}
                        {/* this food's pieces: a dark line under a light one, so it shows on any color */}
                        {pieces.map((s, i) => (
                            <g key={i} className={i === index ? "piece current" : "piece"}>
                                <path className="under" d={dotsPath(s.dots, !s.open)} />
                                <path className="over" d={dotsPath(s.dots, !s.open)} />
                            </g>
                        ))}
                        {/* while the line is open, a thin line runs from the last dot to the mouse */}
                        {piece.open && last && mouse && !dragging.current && (
                            <line className="next" x1={last.x} y1={last.y} x2={mouse.x} y2={mouse.y} />
                        )}
                        {dots.map((q, i) => {
                            let name = i === selected ? "dot on" : "dot"
                            if (i === 0 && canClose) name += " first"   // the dot to click to close the outline
                            const size = (i === 0 && canClose ? 6.5 : 4.5) * k
                            return q.corner
                                ? <rect key={i} className={name} x={q.x - size} y={q.y - size} width={size * 2} height={size * 2} strokeWidth={1.5 * k} />
                                : <circle key={i} className={name} cx={q.x} cy={q.y} r={size} strokeWidth={1.5 * k} />
                        })}
                    </svg>
                </div>
            </div>
        </div>
    )
}

// the full-color picture, cut to a path. sits on top of a dimmed copy
function Lit({ id, path, picture }: { id: string, path: string, picture: string }) {
    return (
        <svg className="lit" viewBox={`0 0 ${BOWL_W} ${BOWL_H}`}>
            <clipPath id={"trace-clip-" + id}><path d={path} /></clipPath>
            <image href={picture} width={BOWL_W} height={BOWL_H} clipPath={`url(#trace-clip-${id})`} />
        </svg>
    )
}

function distanceToLine(p: Point, a: Point, b: Point): number {
    const dx = b.x - a.x, dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
