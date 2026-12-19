// run once (`npm run solve`) whenever the lunch data in src/game.ts changes.
// it finds the best order and saves it to src/solution.json for the page
import { writeFileSync } from 'node:fs'
import { solve } from '../src/solver.ts'

const t0 = performance.now()
const best = solve()
console.log("best order found in " + ((performance.now() - t0) / 1000).toFixed(0) + "s (" + best.states.toLocaleString() + " situations), error " + best.score.error.toFixed(1))

writeFileSync(new URL('../src/solution.json', import.meta.url), JSON.stringify({ best }, null, 1))
console.log("saved src/solution.json")
