import { optimize, calculateLoss } from './optimizer-v1.ts'
import { foods } from './foods.ts'

/*
// slow!

function optimize(foods: Food[], eatingTime : number) : ScheduledFood[] {
    let bestLoss = Infinity
    let bestSchedule: ScheduledFood[] = []

    const [tofu, chickpeas] = foods

    for (let i = 0; i <= eatingTime - tofu.cookTime - 2; i++) {
        for (let j = 0; j <= eatingTime - chickpeas.cookTime - 2; j++) {
            const tofuEnd = i + tofu.cookTime
            const chickpeasEnd = j + chickpeas.cookTime

            // check for overlap
            const valid = tofuEnd + 1 <= j || chickpeasEnd + 1 <= i
            if (!valid) continue

            const schedule: ScheduledFood[] = [
                {
                    ...tofu,
                    startTime: i,
                    endTime: tofuEnd,
                    finalTemp: predictTemp(tofu, eatingTime - tofuEnd)
                },
                {
                    ...chickpeas,
                    startTime: j,
                    endTime: chickpeasEnd,
                    finalTemp: predictTemp(chickpeas, eatingTime - chickpeasEnd)
                }
            ]

            const loss = calculateLoss(schedule)

            if (loss < bestLoss) {
                bestLoss = loss
                bestSchedule = schedule
            }
        }
    }

    return bestSchedule
}*/

const result = optimize(foods, 45)
console.table(result.schedule)
console.log("Loss:", calculateLoss(result.schedule))
console.log("Errors:", result.errors)