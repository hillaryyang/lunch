export interface Food {
    name: string
    cookTime: number
    appliance: string
    initialTemp: number
    idealTemp: number
    coolingRate: number
}

export interface ScheduledFood extends Food {
    startTime: number
    endTime: number
    finalTemp: number
}

type Plan = {
    loss: number
    schedule: ScheduledFood[]
}

// what optimize hands back to the page
export type OptimizeResult = {
    schedule: ScheduledFood[]
    errors: string[] // one message per appliance that couldn't fit, empty if all fit
}

export function predictTemp(food: Food, waitTime: number) : number {
    return 22 + (food.initialTemp - 22) * Math.exp(-food.coolingRate * waitTime)
}

export function calculateLoss(schedule: ScheduledFood[]) : number {
    let loss = 0

    for (const food of schedule) {
        loss += (food.finalTemp - food.idealTemp) ** 2
    }

    return loss
}

export function optimize(foods: Food[], eatingTime : number, platingTime = 2, switchTime = 1) : OptimizeResult {
    const deadline = eatingTime - platingTime
    const result: ScheduledFood[] = []
    const errors: string[] = []

    const appliances = new Set(foods.map(f => f.appliance))
    for (const appliance of appliances) {
        const group = foods.filter(f => f.appliance === appliance)
        const memo = new Map<string, Plan>()

        function solve(time: number, left: number[]): Plan {
            // recursive optimization
            // base cases
            // 1: everything's used up
            if (left.length === 0) {
                return { loss: 0, schedule: [] }
            }
            
            // 2: not enough time
            let timeNeeded = 0
            for (const i of left) {
                timeNeeded += group[i].cookTime
            } timeNeeded += (left.length - 1) * switchTime

            if (timeNeeded > deadline - time) {
                return { loss: Infinity, schedule: [] }
            }
            
            // memo
            const key = time + ":" + left.join(",") // for memo
            let cached = memo.get(key)
            if (cached != undefined) {
                return cached
            }
            
            // wait case
            let best = solve(time + 1, left)

            // start cooking something right now
            for (const i of left) {
                const food = group[i]
                const endTime = time + food.cookTime

                // remove this food
                const mod = left.filter(j => j !== i)
                const rest = solve(endTime + switchTime, mod)

                // build ScheduledFood
                const schedule: ScheduledFood = {
                    ...food,
                    startTime: time,
                    endTime: endTime,
                    finalTemp: predictTemp(food, eatingTime - endTime)
                }

                const total_err = calculateLoss([schedule]) + rest.loss
                if (total_err < best.loss) {
                    best = { loss: total_err, schedule: [schedule, ...rest.schedule]}
                }
            }

            // save to memo and return best plan
            memo.set(key, best)

            return best
        }

        const plan = solve(0, group.map((_, i) => i))

        if (plan.loss === Infinity) {
            // don't crash: note it and keep planning the other appliances
            errors.push("Not enough time for " + appliance)
            continue
        }

        result.push(...plan.schedule)
    }

    return {
        schedule: result.sort((a, b) => a.startTime - b.startTime),
        errors
    }
}