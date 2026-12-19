// the solver: tries every legal order of moves in the game and keeps the best.
// because it only uses real game moves, the best bowl it finds is one a player can actually get.
//
// it's slow (about a minute, millions of situations), so it doesn't run in the browser:
// `npm run solve` runs it once and saves the answer to src/solution.json, which the page reads.

import { newGame, applyMove, legalMoves, isLunch, score } from './game.ts'
import type { GameState, Move, Score } from './game.ts'

// the same state always gets the same short string, so we can remember answers (memo, like v1).
// short matters: there are millions of states, and every key sits in memory
function key(s: GameState): string {
    let k = s.minute + "|" + (s.ovenHotAt ?? "-")
    for (const id in s.foods) {
        const f = s.foods[id]
        k += "|" + f.stage[0] + (f.doneAt ?? "")
    }
    for (const a in s.appliances) {
        const x = s.appliances[a as keyof GameState["appliances"]]
        k += "|" + (x ? x.doneAt : "")
    }
    return k
}

// two shortcuts that can't change the answer, and cut the search down a lot:
// 1. the oven goes on at the very start: a hot oven never hurts, you can still load it later
// 2. the cold stuff is chopped in one fixed order (tomatoes, cucumber, pickles). tomatoes and cucumber
//    behave the same, so their order doesn't matter, and pickles want to be the coldest, so they go last
const COLD_ORDER = ["tomatoes", "cucumber", "pickles"]

function solverMoves(s: GameState): Move[] {
    return legalMoves(s).filter(m => {
        if (m.kind === "preheat") return false
        if (m.kind === "prep" && COLD_ORDER.includes(m.food)) {
            const before = COLD_ORDER[COLD_ORDER.indexOf(m.food) - 1]
            if (before && s.foods[before].stage === "raw") return false
        }
        return true
    })
}

export type Solution = {
    moves: Move[]       // the best order, move by move (the replay plays these)
    score: Score
    states: number      // how many different situations it looked at
}

export function solve(): Solution {
    const first: Move = { kind: "preheat" }
    const start = applyMove(newGame(), first)
    if (!start.ok) throw new Error(start.reason)

    // for each situation, the lowest error you can still get from there
    const memo = new Map<string, number>()

    function best(s: GameState): number {
        if (isLunch(s)) return score(s).error
        const k = key(s)
        const cached = memo.get(k)
        if (cached !== undefined) return cached

        let answer = Infinity
        for (const m of solverMoves(s)) {
            const r = applyMove(s, m)
            if (r.ok) answer = Math.min(answer, best(r.state))
        }
        memo.set(k, answer)
        return answer
    }

    const target = best(start.state)

    // walk back through it: at each step take the move whose result still reaches the best error
    // (those answers are already in the memo, so this part is instant)
    const moves: Move[] = [first]
    let s = start.state
    while (!isLunch(s)) {
        let next: { m: Move, s: GameState } | null = null
        for (const m of solverMoves(s)) {
            const r = applyMove(s, m)
            if (r.ok && best(r.state) === target) {
                next = { m, s: r.state }
                break
            }
        }
        if (!next) break
        moves.push(next.m)
        s = next.s
    }
    return { moves, score: score(s), states: memo.size }
}

// ---------- rating ----------

// 1 to 5 bowls, by how close your error is to the best possible one
// (lower error = better; the best is in src/solution.json)
export function rate(error: number, best: number): number {
    if (error <= best * 1.02) return 5
    if (error <= best * 1.6) return 4
    if (error <= best * 2.5) return 3
    if (error <= best * 4) return 2
    return 1
}
