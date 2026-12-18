import { stew } from './meals/stew.ts'
import { lunch } from './meals/lunch.ts'
import { flatten, longestChain, youBound, optimize, followRecipe, stateAt } from './optimizer-v2.ts'

const steps = flatten(stew)
console.log("stew floors: longest chain", longestChain(steps), "| you bound", youBound(steps))

for (const meal of [stew, lunch]) {
    const result = optimize(meal, 60)
    const yourWay = followRecipe(meal, 60)
    console.log("\n" + meal.name + ": optimal " + result.kitchenMinutes + " min (floor " + result.bound + ")"
        + " vs recipe order " + yourWay.kitchenMinutes + " min")
    console.table(result.schedule.map(p => ({ start: p.start, end: p.end, step: p.step.name, where: JSON.stringify(p.units) })))
    console.table(result.temps.map((d, k) => ({
        dish: d.name, ideal: d.ideal, optimal: d.temp.toFixed(1), "recipe order": yourWay.temps[k].temp.toFixed(1),
    })))
    if (result.errors.length > 0) console.log("errors:", result.errors)
}

// what's happening at minute 35, as the page / kitchen view would see it
const snap = stateAt(optimize(stew, 60), 35)
console.log("\nstew at minute 35:")
console.log(snap.cooks, snap.stations.filter(s => s.step || s.pot), snap.dishes)
