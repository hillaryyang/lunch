// optimizer now with the stew added!
import { actions, myKitchen } from './kitchen.ts'
import type { Meal, Dish, Resource } from './kitchen.ts'

// everything you can tune, with defaults. optimize takes any of these as changes
export type Settings = {
    kitchen: Record<Resource, number> // how many of each thing you have
    roomTemp: number                  // °C that food cools (or warms) toward
    minuteCost: number                // speed vs temps: what 1 min in the kitchen costs, in "squared degrees off"
    platingTime: number               // minutes between the last step and eating
    tries: number                     // how many small changes the search tries
    seed: number                      // same seed = same answer every time (so the page doesn't flicker)
}

export const defaultSettings: Settings = {
    kitchen: myKitchen,
    roomTemp: 22,
    minuteCost: 1,
    platingTime: 2,
    tries: 3000,
    seed: 1,
}

// a tiny random number generator with a seed (it's called mulberry32): the same seed gives the same
// "random" numbers in the same order, so the same meal + settings always get the same answer
function seededRandom(seed: number): () => number {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6D2B79F5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

export function predictTemp(food: Dish, waitTime: number, roomTemp = 22) : number {
    return roomTemp + (food.initialTemp - roomTemp) * Math.exp(-food.coolingRate * waitTime)
}

export type FlatStep = {
    name: string
    dish: number        // which dish it belongs to (index into meal.dishes)
    minutes: number
    needs: Resource[]   // copied from the action dictionary
    ingredients: string[]
    after: number[]
    maxWait: number[]   // lines up with `after`: maxWait[k] = most minutes between after[k] ending and this
                        // step starting (Infinity = no limit)
    holds?: Resource    // copied from the dish: its pot keeps its spot on this between steps
}

export type Placed = {
    step: FlatStep
    index: number       // the step's number in the flat list
    start: number
    end: number
    // which one of each thing it used, counting from 1: { burner: 2, you: 1 } = burner 2, cook 1.
    // `Partial` = not every resource is listed, only the ones this step needs
    units: Partial<Record<Resource, number>>
}

// part 1
export function flatten(meal: Meal): FlatStep[] {
    const steps: FlatStep[] = []
    const ids = new Map<string, number>()

    for (let d = 0; d < meal.dishes.length; d++) {
        for (const step of meal.dishes[d].steps) {
            const key = d + "|" + step.name
            ids.set(key, steps.length)

            const s: FlatStep = {
                name: step.name,
                dish: d,
                minutes: step.minutes,
                needs: actions[step.action].needs,
                ingredients: step.ingredients ?? [],
                after: [],
                maxWait: [],
                holds: meal.dishes[d].holds,
            }
            steps.push(s)
        }
    }

    let i = 0
    for (let d = 0; d < meal.dishes.length; d++) {
        for (const step of meal.dishes[d].steps) {
            for (const name of step.after ?? []) {
                const id = ids.get(d + "|" + name)
                if (id == undefined) {
                    throw new Error("unknown step: " + name)
                } else {
                    steps[i].after.push(id)
                    // `?.` = only look inside `within` if the step has one
                    steps[i].maxWait.push(step.within?.[name] ?? Infinity)
                }
            }

            // a `within` limit only makes sense for a step it's also waiting on
            for (const name of Object.keys(step.within ?? {})) {
                if (!(step.after ?? []).includes(name)) {
                    throw new Error(step.name + " has a `within` for " + name + ", which isn't in its `after`")
                }
            }
            i++
        }
    }

    // make sure no steps wait on each other in a loop (A after B, B after A): that could never finish
    const state: number[] = steps.map(() => 0)   // 0 = not checked, 1 = checking now, 2 = fine
    function visit(k: number) {
        if (state[k] === 2) return
        if (state[k] === 1) throw new Error("steps wait on each other in a loop, through: " + steps[k].name)
        state[k] = 1
        for (const j of steps[k].after) visit(j)
        state[k] = 2
    }
    for (let k = 0; k < steps.length; k++) visit(k)

    return steps
}

// earliest each step could finish with infinite hands and appliances (your longestChain logic)
function earliestFinish(steps: FlatStep[]): number[] {
    const memo: number[] = []

    function finish(i: number): number {
        if (memo[i] !== undefined) return memo[i]

        let latest = 0
        for (const j of steps[i].after) {
            latest = Math.max(latest, finish(j))
        }

        memo[i] = latest + steps[i].minutes
        return memo[i]
    }

    return steps.map((_, i) => finish(i))
}

// how long after each step ends until everything waiting on it is done (your rest logic)
function restAfter(steps: FlatStep[]): number[] {
    const waitsOnMe: number[][] = steps.map(() => [])
    for (let i = 0; i < steps.length; i++) {
        for (const j of steps[i].after) {
            waitsOnMe[j].push(i)
        }
    }

    const memo: number[] = []
    function rest(i: number): number {
        if (memo[i] !== undefined) return memo[i]

        let most = 0
        for (const k of waitsOnMe[i]) {
            most = Math.max(most, steps[k].minutes + rest(k))
        }

        memo[i] = most
        return memo[i]
    }

    return steps.map((_, i) => rest(i))
}

export function longestChain(steps: FlatStep[]): number {
    let best = 0
    for (const f of earliestFinish(steps)) {
        best = Math.max(best, f)
    }
    return best
}

// your youBound, for any resource: everything that needs it has to share it. so the meal takes at least
// (the earliest any of those steps could start) + (their minutes, split across how many you have)
// + (the shortest "still has to happen after" among them)
export function resourceBound(steps: FlatStep[], r: Resource, count = 1): number {
    const finish = earliestFinish(steps)
    const rest = restAfter(steps)

    let total = 0
    let head = Infinity
    let tail = Infinity
    for (let i = 0; i < steps.length; i++) {
        if (steps[i].needs.includes(r)) {
            total += steps[i].minutes
            head = Math.min(head, finish[i] - steps[i].minutes)
            tail = Math.min(tail, rest[i])
        }
    }

    // nothing needs it, so it can't slow anything down (this used to come out as Infinity)
    if (total === 0) return 0

    return head + Math.ceil(total / count) + tail
}

export function youBound(steps: FlatStep[]): number {
    return resourceBound(steps, "you", 1)
}

// the best floor we know: no schedule can take fewer kitchen minutes than this
export function floor(steps: FlatStep[], kitchen: Record<Resource, number> = myKitchen): number {
    let best = longestChain(steps)
    // `as Resource[]`: Object.keys only promises strings, but these are exactly the kitchen's resources
    for (const r of Object.keys(kitchen) as Resource[]) {
        best = Math.max(best, resourceBound(steps, r, kitchen[r]))
    }
    return best
}

// part 2: play out cooking minute by minute, starting steps in priority order.
// minute 0 is when you start cooking. release[i] (optional) = the earliest minute step i may start.
// strict = never skip ahead: a step can't start before the one listed before it has
// (that's "following the recipe top to bottom").
// returns null if the plan breaks a `within` limit.
export function simulate(steps: FlatStep[], order: number[], release: number[] = [], kitchen: Record<Resource, number> = myKitchen, strict = false): Placed[] | null {
    // a step that needs something your kitchen doesn't have could never start
    for (const s of steps) {
        for (const r of s.needs) {
            if (kitchen[r] < 1) throw new Error(s.name + " needs a " + r + ", but the kitchen has none")
        }
    }

    // doing every step one at a time can't take longer than this, so past it something is stuck
    let limit = Math.max(0, ...release)
    for (const s of steps) limit += s.minutes

    const placed: Placed[] = []
    const started: boolean[] = steps.map(() => false)
    const end: number[] = []   // end[i] = when step i finishes, once it has started

    // one-pot dishes keep their spot (like a burner) from their first step that uses it until
    // their last one ends, even in the gaps between steps
    const holding = new Map<number, number>()   // dish -> which unit its pot is sitting on, right now
    function usesHold(i: number): boolean {
        const h = steps[i].holds
        return h !== undefined && steps[i].needs.includes(h)
    }
    function holdFinished(d: number, t: number): boolean {
        for (let k = 0; k < steps.length; k++) {
            if (steps[k].dish === d && usesHold(k) && !(started[k] && end[k] <= t)) return false
        }
        return true
    }

    // the last minute step i may start, from its `within` limits (Infinity = no limit yet)
    function latestStart(i: number): number {
        let last = Infinity
        for (let k = 0; k < steps[i].after.length; k++) {
            const j = steps[i].after[k]
            if (started[j]) last = Math.min(last, end[j] + steps[i].maxWait[k])
        }
        return last
    }

    for (let t = 0; placed.length < steps.length; t++) {
        if (t > limit) throw new Error("stuck: some step can never start")

        // dishes whose pot steps are all done give up their spot
        for (const d of [...holding.keys()]) {
            if (holdFinished(d, t)) holding.delete(d)
        }

        // 1. which units of each thing are taken right now (anything that ended by minute t is free again)
        const taken: Record<string, Set<number>> = {}
        function take(r: Resource, unit: number) {
            if (!taken[r]) taken[r] = new Set()
            taken[r].add(unit)
        }
        for (const p of placed) {
            if (p.end > t) {
                for (const r of p.step.needs) {
                    if (r !== p.step.holds) take(r, p.units[r] as number)   // held spots are added below
                }
            }
        }
        for (const [d, unit] of holding) {
            take(steps.find(s => s.dish === d)?.holds as Resource, unit)
        }

        // the lowest-numbered free one of r (burner 1 before burner 2), or null if they're all taken
        function freeUnit(r: Resource): number | null {
            for (let u = 1; u <= kitchen[r]; u++) {
                if (!taken[r]?.has(u)) return u
            }
            return null
        }

        function canStart(i: number): boolean {
            if (t < (release[i] ?? 0)) return false
            if (!steps[i].after.every(j => started[j] && end[j] <= t)) return false
            // `every` is true if the check holds for every item in the list
            return steps[i].needs.every(r =>
                (r === steps[i].holds && holding.has(steps[i].dish)) ||   // its pot already has the spot
                freeUnit(r) !== null)
        }

        function start(i: number) {
            started[i] = true
            end[i] = t + steps[i].minutes
            const units: Partial<Record<Resource, number>> = {}
            for (const r of steps[i].needs) {
                if (r === steps[i].holds) {
                    // the pot takes a spot the first time, then every later pot step reuses it
                    if (!holding.has(steps[i].dish)) {
                        const u = freeUnit(r) as number
                        holding.set(steps[i].dish, u)
                        take(r, u)
                    }
                    units[r] = holding.get(steps[i].dish)
                } else {
                    const u = freeUnit(r) as number
                    take(r, u)
                    units[r] = u
                }
            }
            placed.push({ step: steps[i], index: i, start: t, end: end[i], units })
        }

        // 2. steps at the end of their `within` window go first: they have to start right now
        for (let i = 0; i < steps.length; i++) {
            if (started[i]) continue
            const last = latestStart(i)
            if (last < t) return null   // missed its window: this plan doesn't work
            if (last === t) {
                if (!canStart(i)) return null
                start(i)
            }
        }

        // 3. then go down the priority list and start whatever can start
        for (const i of order) {
            if (started[i]) continue
            if (canStart(i)) start(i)
            else if (strict) break   // following the recipe: wait for this one before moving on
        }
    }

    return placed
}

// the same steps with every arrow flipped: each step's `after` becomes "who waits on me".
// simulating these forward = planning the real meal backward from the end
function flip(steps: FlatStep[]): FlatStep[] {
    const flipped = steps.map(s => ({ ...s, after: [] as number[], maxWait: [] as number[] }))
    for (let i = 0; i < steps.length; i++) {
        for (let k = 0; k < steps[i].after.length; k++) {
            const j = steps[i].after[k]
            flipped[j].after.push(i)
            flipped[j].maxWait.push(steps[i].maxWait[k])   // a gap limit is the same gap either way
        }
    }
    return flipped
}

// part 3: how good a schedule is (lower = better)

export type DishTemp = {
    name: string
    done: number   // minute its last step ends
    temp: number   // °C when you eat
    ideal: number
}

// each dish is done when its last step ends, then cools (or warms) until you eat
export function dishTemps(meal: Meal, placed: Placed[], eatingTime: number, roomTemp = 22): DishTemp[] {
    return meal.dishes.map((dish, d) => {
        let done = -Infinity
        for (const p of placed) {
            if (p.step.dish === d) done = Math.max(done, p.end)
        }
        return { name: dish.name, done, temp: predictTemp(dish, eatingTime - done, roomTemp), ideal: dish.idealTemp }
    })
}

export function kitchenMinutes(placed: Placed[]): number {
    let first = Infinity
    let last = -Infinity
    for (const p of placed) {
        first = Math.min(first, p.start)
        last = Math.max(last, p.end)
    }
    return last - first
}

export function score(meal: Meal, placed: Placed[], eatingTime: number, settings: Settings = defaultSettings): number {
    let tempError = 0
    for (const d of dishTemps(meal, placed, eatingTime, settings.roomTemp)) {
        tempError += (d.temp - d.ideal) ** 2   // same squared error as v1
    }
    return tempError + settings.minuteCost * kitchenMinutes(placed)
}

// part 4: try lots of priority orders and keep the best

export type Result = {
    meal: Meal
    eatingTime: number
    settings: Settings
    schedule: Placed[]     // sorted by start; minutes count from now
    temps: DishTemp[]
    kitchenMinutes: number
    bound: number          // no schedule can take fewer kitchen minutes than this
    score: number
    timeline: { start: number, end: number, eat: number }   // for a scrubber: first step, last step, eating
    errors: string[]
}

// everything the page needs about one schedule, in one object
function makeResult(meal: Meal, eatingTime: number, settings: Settings, steps: FlatStep[], placed: Placed[] | null, notFound: string): Result {
    const bound = floor(steps, settings.kitchen)
    if (placed === null) {
        return {
            meal, eatingTime, settings, schedule: [], temps: [], kitchenMinutes: 0, bound, score: Infinity,
            timeline: { start: 0, end: 0, eat: eatingTime }, errors: [notFound],
        }
    }

    const errors: string[] = []
    // the schedule counts from now, so a step at a negative minute should have started already
    const firstStart = Math.min(...placed.map(p => p.start))
    if (firstStart < 0) {
        errors.push("Not enough time: you'd have needed to start " + -firstStart + " min ago")
    }

    return {
        meal,
        eatingTime,
        settings,
        schedule: [...placed].sort((x, y) => x.start - y.start),
        temps: dishTemps(meal, placed, eatingTime, settings.roomTemp),
        kitchenMinutes: kitchenMinutes(placed),
        bound,
        score: score(meal, placed, eatingTime, settings),
        timeline: { start: firstStart, end: Math.max(...placed.map(p => p.end)), eat: eatingTime },
        errors,
    }
}

// `Partial<Settings>` = a Settings where every field is optional, so you only pass what you change
export function optimize(meal: Meal, eatingTime: number, changes: Partial<Settings> = {}): Result {
    const settings: Settings = { ...defaultSettings, ...changes }   // your changes win over the defaults
    const random = seededRandom(settings.seed)
    const steps = flatten(meal)
    const flipped = flip(steps)
    const deadline = eatingTime - settings.platingTime

    // a plan = a priority order + how many minutes before the deadline each dish should be done.
    // finishing early on purpose lets a dish cool to its ideal temp (or warm up, if it's cold)
    type Plan = { order: number[], early: number[] }

    // turn a plan into a real schedule: plan backward from the deadline, so everything
    // finishes as late as its dish allows. null if it breaks a `within` limit
    function build(plan: Plan): Placed[] | null {
        // counting backward, a dish's steps can't start until its "early" minutes have passed
        const release = steps.map(s => plan.early[s.dish])
        const backward = simulate(flipped, plan.order, release, settings.kitchen)
        if (backward === null) return null
        // flipping time: a step that runs from s to e counting back from the deadline
        // really runs from (deadline - e) to (deadline - s)
        return backward.map(p => ({
            step: steps[p.index],
            index: p.index,
            start: deadline - p.end,
            end: deadline - p.start,
            units: p.units,
        }))
    }

    function scoreOf(placed: Placed[] | null): number {
        return placed === null ? Infinity : score(meal, placed, eatingTime, settings)
    }

    // first guess for "early": how long each dish needs to sit to reach its ideal temp
    // (solving the cooling formula for the wait), minus the plating time it sits anyway
    const early = meal.dishes.map(dish => {
        const ratio = (dish.initialTemp - settings.roomTemp) / (dish.idealTemp - settings.roomTemp)
        const wait = ratio > 1 ? Math.log(ratio) / dish.coolingRate : 0
        return Math.max(0, Math.round(wait) - settings.platingTime)
    })

    // start from the recipe's own order
    let best: Plan = { order: steps.map((_, i) => i), early }
    let bestPlaced = build(best)
    let bestScore = scoreOf(bestPlaced)

    // hill climbing: make a small random change, keep it if it's not worse.
    // keeping ties lets it wander across flat stretches instead of getting stuck
    for (let t = 0; t < settings.tries; t++) {
        const plan: Plan = { order: [...best.order], early: [...best.early] }

        if (random() < 0.7) {
            // swap two steps in the priority order
            const a = Math.floor(random() * plan.order.length)
            const b = Math.floor(random() * plan.order.length)
            const temp = plan.order[a]
            plan.order[a] = plan.order[b]
            plan.order[b] = temp
        } else {
            // nudge one dish to finish a minute earlier or later
            const d = Math.floor(random() * plan.early.length)
            plan.early[d] = Math.max(0, plan.early[d] + (random() < 0.5 ? -1 : 1))
        }

        const placed = build(plan)
        const s = scoreOf(placed)
        if (s <= bestScore) {
            best = plan
            bestPlaced = placed
            bestScore = s
        }
    }

    return makeResult(meal, eatingTime, settings, steps, bestPlaced, "Couldn't find a schedule that keeps every `within` limit")
}

// "your way": follow the recipe top to bottom, never starting a step before the one listed above it,
// and time it so the last step ends right before eating. compare this with optimize to see what it saves
export function followRecipe(meal: Meal, eatingTime: number, changes: Partial<Settings> = {}): Result {
    const settings: Settings = { ...defaultSettings, ...changes }
    const steps = flatten(meal)
    const forward = simulate(steps, steps.map((_, i) => i), [], settings.kitchen, true)

    let placed: Placed[] | null = null
    if (forward !== null) {
        // slide the whole thing so the last step ends at the deadline
        const shift = eatingTime - settings.platingTime - Math.max(...forward.map(p => p.end))
        placed = forward.map(p => ({ ...p, start: p.start + shift, end: p.end + shift }))
    }

    return makeResult(meal, eatingTime, settings, steps, placed, "Following the recipe in order breaks a `within` limit")
}

// what's happening at one moment, for the timeline, the play button, and the kitchen view.
// minute can be a decimal (12.5) for smooth animation

export type StepView = {
    index: number
    name: string
    dish: string
    ingredients: string[]
    start: number
    end: number
    status: "waiting" | "active" | "done"
    progress: number            // 0 to 1 through the step
}

export type Station = {
    resource: Resource | "counter"   // "counter" = a hands-on step that needs nothing else (mixing)
    unit: number                     // burner 2 = { resource: "burner", unit: 2 }
}

export type Snapshot = {
    minute: number
    steps: StepView[]
    // every spot in the kitchen (except you): what's on it right now
    stations: (Station & { step: StepView | null, pot: string | null })[]   // pot = dish whose pot sits here
    // each cook: what they're doing and where. step null = free right now
    cooks: { unit: number, step: StepView | null, at: Station | null }[]
    dishes: {
        name: string
        phase: "not started" | "in progress" | "ready"
        temp: number | null     // °C right now, once it's ready (cooling or warming)
        ideal: number
    }[]
}

export function stateAt(result: Result, minute: number): Snapshot {
    const { meal, settings, schedule } = result   // pull these three fields out of result

    const views: StepView[] = schedule.map(p => {
        const status = minute >= p.end ? "done" : minute >= p.start ? "active" : "waiting"
        const progress = p.end === p.start ? (minute >= p.end ? 1 : 0)
            : Math.min(1, Math.max(0, (minute - p.start) / (p.end - p.start)))
        return {
            index: p.index,
            name: p.step.name,
            dish: meal.dishes[p.step.dish].name,
            ingredients: p.step.ingredients,
            start: p.start,
            end: p.end,
            status,
            progress,
        }
    })
    const active = schedule.map((p, k) => ({ p, view: views[k] })).filter(x => x.view.status === "active")

    // where each one-pot dish's pot sits, and from when to when
    const pots = meal.dishes.flatMap((dish, d) => {
        const h = dish.holds
        if (!h) return []
        const potSteps = schedule.filter(p => p.step.dish === d && p.step.needs.includes(h))
        if (potSteps.length === 0) return []
        return [{
            dish: dish.name,
            resource: h,
            unit: potSteps[0].units[h] as number,
            from: Math.min(...potSteps.map(p => p.start)),
            to: Math.max(...potSteps.map(p => p.end)),
        }]
    })

    const stations: Snapshot["stations"] = []
    for (const r of Object.keys(settings.kitchen) as Resource[]) {
        if (r === "you") continue
        for (let unit = 1; unit <= settings.kitchen[r]; unit++) {
            const using = active.find(x => x.p.step.needs.includes(r) && x.p.units[r] === unit)
            const pot = pots.find(x => x.resource === r && x.unit === unit && x.from <= minute && minute < x.to)
            stations.push({ resource: r, unit, step: using ? using.view : null, pot: pot ? pot.dish : null })
        }
    }

    const cooks: Snapshot["cooks"] = []
    for (let unit = 1; unit <= settings.kitchen["you"]; unit++) {
        const doing = active.find(x => x.p.units["you"] === unit)
        let at: Station | null = null
        if (doing) {
            // stand at whatever else the step uses (the board, the sink, a burner)...
            const other = doing.p.step.needs.find(r => r !== "you")
            const pot = pots.find(x => x.dish === meal.dishes[doing.p.step.dish].name && x.from <= minute && minute < x.to)
            if (other) at = { resource: other, unit: doing.p.units[other] as number }
            // ...or at the dish's pot, if it's on the stove (adding things to the stew)...
            else if (pot) at = { resource: pot.resource, unit: pot.unit }
            // ...or at the counter
            else at = { resource: "counter", unit: 1 }
        }
        cooks.push({ unit, step: doing ? doing.view : null, at })
    }

    const dishes: Snapshot["dishes"] = meal.dishes.map((dish, d) => {
        const own = schedule.filter(p => p.step.dish === d)
        const first = Math.min(...own.map(p => p.start))
        const done = Math.max(...own.map(p => p.end))
        const phase = minute < first ? "not started" : minute < done ? "in progress" : "ready"
        return {
            name: dish.name,
            phase,
            temp: phase === "ready" ? predictTemp(dish, minute - done, settings.roomTemp) : null,
            ideal: dish.idealTemp,
        }
    })

    return { minute, steps: views, stations, cooks, dishes }
}
