// the lunch game: the rules, the moves, and the score.
// no UI in here: the page calls these functions and draws whatever state they return.
// every function is pure: it never changes the state you give it, it hands back a new one
// (that's what makes undo easy: keep the old states in a list).

// ---------- the lunch ----------

export type Appliance = "air fryer" | "steamer" | "oven"

export type Food = {
    id: string
    name: string
    prepMinutes: number      // on the cutting board, uses your hands. 0 = no prep (chickpeas)
    cook: { appliance: Appliance, minutes: number } | null   // null = nothing to cook (tomatoes)
    startTemp: number        // °C the moment it lands in the bowl
    idealTemp: number        // °C you want it at when you eat
    rate: number             // how fast it heads toward room temp (same formula as before)
}

export const ROOM_TEMP = 22
export const START_TIME = 11 * 60 + 45   // the clock starts at 11:45 (minutes after midnight)
export const PREHEAT_MINUTES = 10
export const PLATING_MINUTES = 2         // you sit down to eat 2 min after the last food lands

// all the times and temps are guesses until you swap in your real ones
export const FOODS: Food[] = [
    { id: "tofu", name: "tofu", prepMinutes: 2, cook: { appliance: "air fryer", minutes: 15 }, startTemp: 80, idealTemp: 60, rate: 0.055 },
    { id: "chickpeas", name: "chickpeas", prepMinutes: 0, cook: { appliance: "air fryer", minutes: 10 }, startTemp: 80, idealTemp: 45, rate: 0.12 },
    { id: "squash", name: "squash", prepMinutes: 5, cook: { appliance: "steamer", minutes: 12 }, startTemp: 90, idealTemp: 55, rate: 0.06 },
    { id: "veggies", name: "brussels + cauliflower", prepMinutes: 5, cook: { appliance: "oven", minutes: 25 }, startTemp: 85, idealTemp: 55, rate: 0.07 },
    { id: "tomatoes", name: "tomatoes", prepMinutes: 2, cook: null, startTemp: 5, idealTemp: 10, rate: 0.03 },
    { id: "cucumber", name: "cucumber", prepMinutes: 2, cook: null, startTemp: 5, idealTemp: 10, rate: 0.03 },
    { id: "pickles", name: "pickles", prepMinutes: 2, cook: null, startTemp: 5, idealTemp: 8, rate: 0.03 },
]

export function food(id: string): Food {
    const f = FOODS.find(x => x.id === id)
    if (!f) throw new Error("unknown food: " + id)
    return f
}

// ---------- the state ----------

export type Stage = "raw" | "prepped" | "cooking" | "done"   // done = it's in the bowl

export type GameState = {
    minute: number                                   // minutes since 11:45
    foods: Record<string, { stage: Stage, doneAt: number | null }>   // doneAt = when it landed in the bowl
    appliances: Record<Appliance, { food: string, doneAt: number } | null>   // null = empty
    ovenHotAt: number | null                         // when the oven finishes preheating. null = still off
}

export function newGame(): GameState {
    const foods: GameState["foods"] = {}
    for (const f of FOODS) {
        // chickpeas have no prep, so they start out ready to cook
        foods[f.id] = { stage: f.prepMinutes === 0 ? "prepped" : "raw", doneAt: null }
    }
    return { minute: 0, foods, appliances: { "air fryer": null, "steamer": null, "oven": null }, ovenHotAt: null }
}

// ---------- moves ----------

export type Move =
    | { kind: "prep", food: string }        // put it on the board
    | { kind: "load", food: string }        // put it in its appliance
    | { kind: "preheat" }                   // turn the oven on
    | { kind: "wait", appliance: Appliance } // tap a busy appliance: skip ahead until it's done

export type MoveResult = { ok: true, state: GameState } | { ok: false, reason: string }

// a copy deep enough that changing it never touches the original
function copy(s: GameState): GameState {
    const foods: GameState["foods"] = {}
    for (const id in s.foods) foods[id] = { ...s.foods[id] }
    return { minute: s.minute, foods, appliances: { ...s.appliances }, ovenHotAt: s.ovenHotAt }
}

// move the clock forward to `to`. anything that finishes cooking on the way lands in the bowl
function advance(s: GameState, to: number): GameState {
    const n = copy(s)
    for (const a of Object.keys(n.appliances) as Appliance[]) {
        const inside = n.appliances[a]
        if (inside && inside.doneAt <= to) {
            n.foods[inside.food] = { stage: "done", doneAt: inside.doneAt }
            n.appliances[a] = null
        }
    }
    n.minute = Math.max(n.minute, to)
    return n
}

export function applyMove(s: GameState, m: Move): MoveResult {
    if (isLunch(s)) return { ok: false, reason: "lunch is already served" }

    if (m.kind === "prep") {
        const f = food(m.food)
        if (s.foods[f.id].stage !== "raw") return { ok: false, reason: f.name + " is already prepped" }
        // your hands are busy, so the clock moves forward by the prep time
        const n = advance(s, s.minute + f.prepMinutes)
        // nothing to cook (tomatoes, cucumber, pickles): straight into the bowl
        n.foods[f.id] = f.cook ? { stage: "prepped", doneAt: null } : { stage: "done", doneAt: n.minute }
        return { ok: true, state: n }
    }

    if (m.kind === "load") {
        const f = food(m.food)
        if (!f.cook) return { ok: false, reason: f.name + " doesn't get cooked" }
        const stage = s.foods[f.id].stage
        if (stage === "raw") return { ok: false, reason: "prep the " + f.name + " first" }
        if (stage !== "prepped") return { ok: false, reason: f.name + " is already cooking or done" }
        const a = f.cook.appliance
        if (s.appliances[a]) return { ok: false, reason: "the " + a + " is busy with " + food(s.appliances[a]!.food).name }
        if (a === "oven" && (s.ovenHotAt === null || s.ovenHotAt > s.minute)) {
            return { ok: false, reason: s.ovenHotAt === null ? "turn the oven on first" : "the oven isn't hot yet" }
        }
        // loading doesn't use up your hands' time: the clock stays put
        const n = copy(s)
        n.foods[f.id] = { stage: "cooking", doneAt: null }
        n.appliances[a] = { food: f.id, doneAt: s.minute + f.cook.minutes }
        return { ok: true, state: n }
    }

    if (m.kind === "preheat") {
        if (s.ovenHotAt !== null) return { ok: false, reason: "the oven is already on" }
        const n = copy(s)
        n.ovenHotAt = s.minute + PREHEAT_MINUTES
        return { ok: true, state: n }
    }

    // wait: skip ahead until that appliance is done (or, for the oven, until it's hot)
    const inside = s.appliances[m.appliance]
    if (inside) return { ok: true, state: advance(s, inside.doneAt) }
    if (m.appliance === "oven" && s.ovenHotAt !== null && s.ovenHotAt > s.minute) {
        return { ok: true, state: advance(s, s.ovenHotAt) }
    }
    return { ok: false, reason: "nothing's happening in the " + m.appliance }
}

// every move that's allowed right now (for the solver, and for hints in the UI)
export function legalMoves(s: GameState): Move[] {
    const all: Move[] = []
    for (const f of FOODS) {
        all.push({ kind: "prep", food: f.id })
        all.push({ kind: "load", food: f.id })
    }
    all.push({ kind: "preheat" })
    for (const a of ["air fryer", "steamer", "oven"] as Appliance[]) all.push({ kind: "wait", appliance: a })
    return all.filter(m => applyMove(s, m).ok)
}

// ---------- lunch + score ----------

// lunch is served once every food is in the bowl (there's no time limit).
// you eat PLATING_MINUTES after the last one lands
export function isLunch(s: GameState): boolean {
    return FOODS.every(f => s.foods[f.id].stage === "done")
}

export function lunchMinute(s: GameState): number {
    return Math.max(...FOODS.map(f => s.foods[f.id].doneAt ?? s.minute)) + PLATING_MINUTES
}

// a food's temp `minutes` after it landed in the bowl
export function tempAfter(f: Food, minutes: number): number {
    return ROOM_TEMP + (f.startTemp - ROOM_TEMP) * Math.exp(-f.rate * minutes)
}

export type FoodResult = { id: string, name: string, temp: number, ideal: number, off: number }

export type Score = {
    lunchAt: string        // clock time, like "12:31"
    foods: FoodResult[]    // off = degrees away from ideal (+ too hot, - too cold)
    error: number          // sum of squared degrees off, lower = better (same idea as v1)
}

export function clock(minute: number): string {
    const t = START_TIME + Math.round(minute)
    const hour = Math.floor(t / 60) % 12 || 12   // 12-hour clock: 12:20, not 0:20
    return hour + ":" + String(t % 60).padStart(2, "0")
}

export function score(s: GameState): Score {
    const eat = lunchMinute(s)
    const foods = FOODS.map(f => {
        const doneAt = s.foods[f.id].doneAt ?? eat
        const temp = tempAfter(f, eat - doneAt)
        return { id: f.id, name: f.name, temp, ideal: f.idealTemp, off: temp - f.idealTemp }
    })
    const error = foods.reduce((sum, r) => sum + r.off ** 2, 0)
    return { lunchAt: clock(eat), foods, error }
}

// live temps mid-game (for the steam / sweat visuals): null until a food is in the bowl
export function tempsNow(s: GameState): Record<string, number | null> {
    const out: Record<string, number | null> = {}
    for (const f of FOODS) {
        const d = s.foods[f.id].doneAt
        out[f.id] = d === null ? null : tempAfter(f, s.minute - d)
    }
    return out
}
