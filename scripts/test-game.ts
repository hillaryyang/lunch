import { newGame, applyMove, score, clock, legalMoves } from '../src/game.ts'
import type { GameState, Move } from '../src/game.ts'

// play a list of moves, stopping loudly if one is illegal
function play(moves: Move[]): GameState {
    let s = newGame()
    for (const m of moves) {
        const r = applyMove(s, m)
        if (!r.ok) throw new Error("illegal move " + JSON.stringify(m) + ": " + r.reason)
        s = r.state
    }
    return s
}

function show(title: string, s: GameState) {
    const sc = score(s)
    console.log("\n" + title + " (lunch at " + sc.lunchAt + ", error " + sc.error.toFixed(0) + ")")
    console.table(sc.foods.map(f => ({ food: f.name, temp: f.temp.toFixed(1), ideal: f.ideal, off: (f.off > 0 ? "+" : "") + f.off.toFixed(1) })))
}

// your actual day, roughly: chickpeas first
const yourDay = play([
    { kind: "preheat" },
    { kind: "load", food: "chickpeas" },
    { kind: "prep", food: "veggies" },
    { kind: "prep", food: "squash" },
    { kind: "load", food: "squash" },
    { kind: "load", food: "veggies" },
    { kind: "prep", food: "tofu" },
    { kind: "load", food: "tofu" },
    { kind: "wait", appliance: "air fryer" },
    { kind: "prep", food: "pickles" },
    { kind: "prep", food: "tomatoes" },
    { kind: "prep", food: "cucumber" },
    { kind: "wait", appliance: "oven" },
])
show("your day: chickpeas first", yourDay)

// a hand-made better order: chickpeas last, cold stuff at the end
const chickpeasLast = play([
    { kind: "preheat" },
    { kind: "prep", food: "veggies" },
    { kind: "prep", food: "squash" },
    { kind: "load", food: "veggies" },
    { kind: "load", food: "squash" },
    { kind: "prep", food: "tofu" },
    { kind: "load", food: "tofu" },
    { kind: "wait", appliance: "air fryer" },
    { kind: "load", food: "chickpeas" },
    { kind: "prep", food: "pickles" },
    { kind: "prep", food: "tomatoes" },
    { kind: "prep", food: "cucumber" },
    { kind: "wait", appliance: "oven" },
    { kind: "wait", appliance: "air fryer" },
])
show("chickpeas last", chickpeasLast)

// the rules refuse illegal moves with a reason
console.log("\nillegal moves:")
let s = newGame()
for (const m of [
    { kind: "load", food: "tofu" },        // not prepped yet
    { kind: "load", food: "veggies" },     // not prepped yet
] as Move[]) {
    const r = applyMove(s, m)
    console.log(" ", JSON.stringify(m), "->", r.ok ? "ok" : r.reason)
}
s = play([{ kind: "prep", food: "veggies" }])
console.log("  load veggies before the oven's on ->", (applyMove(s, { kind: "load", food: "veggies" }) as { reason: string }).reason)
s = play([{ kind: "load", food: "chickpeas" }, { kind: "prep", food: "tofu" }])
console.log("  tofu while chickpeas are in the air fryer ->", (applyMove(s, { kind: "load", food: "tofu" }) as { reason: string }).reason)
console.log("  clock after prepping tofu:", clock(s.minute), "| legal moves now:", legalMoves(s).length)

// ---------- the solver's answer (saved by `npm run solve`) ----------
import { readFileSync } from 'node:fs'
import { rate } from '../src/solver.ts'

const saved = JSON.parse(readFileSync(new URL('../src/solution.json', import.meta.url), 'utf8'))
let replay = newGame()
console.log("\nbest order:")
for (const m of saved.best.moves as Move[]) {
    const at = clock(replay.minute)
    const r = applyMove(replay, m)
    if (r.ok) replay = r.state
    console.log("  " + at + "  " + m.kind + " " + ("food" in m ? m.food : m.kind === "wait" ? m.appliance : "oven"))
}
show("best possible", replay)

for (const [name, st] of [["your day", yourDay], ["chickpeas last", chickpeasLast], ["best", replay]] as const) {
    console.log(name.padEnd(16), "error", score(st).error.toFixed(0).padStart(4), "-> bowls:", rate(score(st).error, saved.best.score.error))
}
