import type { Meal } from '../kitchen.ts'

// The lunch bowl: five separate little chains that only meet on the plate.
// All minutes are guesses: swap in your real ones.
export const lunch: Meal = {
    name: "Lunch bowl",
    dishes: [
        {
            name: "Brussels sprouts + cauliflower",
            initialTemp: 85, idealTemp: 55, coolingRate: 0.07,
            steps: [
                { name: "preheat oven", action: "preheat", minutes: 10 },
                { name: "wash brussels + cauli", action: "wash", ingredients: ["brussels sprouts", "cauliflower"], minutes: 2 },
                { name: "chop brussels + cauli", action: "chop", ingredients: ["brussels sprouts", "cauliflower"], minutes: 5, after: ["wash brussels + cauli"] },
                { name: "roast brussels + cauli", action: "roast", ingredients: ["brussels sprouts", "cauliflower"], minutes: 25, after: ["preheat oven", "chop brussels + cauli"] },
            ],
        },
        {
            name: "Tofu",
            initialTemp: 80, idealTemp: 50, coolingRate: 0.055,
            steps: [
                { name: "press tofu", action: "press", ingredients: ["tofu"], minutes: 15 },
                { name: "cube tofu", action: "cube", ingredients: ["tofu"], minutes: 3, after: ["press tofu"] },
                { name: "air fry tofu", action: "air fry", ingredients: ["tofu"], minutes: 15, after: ["cube tofu"] },
            ],
        },
        {
            name: "Chickpeas",
            initialTemp: 80, idealTemp: 45, coolingRate: 0.12,
            steps: [
                { name: "rinse chickpeas", action: "rinse", ingredients: ["chickpeas"], minutes: 2 },
                { name: "air fry chickpeas", action: "air fry", ingredients: ["chickpeas"], minutes: 10, after: ["rinse chickpeas"] },
            ],
        },
        {
            name: "Butternut squash",
            initialTemp: 90, idealTemp: 55, coolingRate: 0.06,
            steps: [
                { name: "peel squash", action: "peel", ingredients: ["butternut squash"], minutes: 4 },
                { name: "cube squash", action: "cube", ingredients: ["butternut squash"], minutes: 4, after: ["peel squash"] },
                { name: "steam squash", action: "steam", ingredients: ["butternut squash"], minutes: 12, after: ["cube squash"] },
            ],
        },
        {
            // cold dish: starts at fridge temp and warms toward room temp
            name: "Cucumber + tomato",
            initialTemp: 4, idealTemp: 10, coolingRate: 0.03,
            steps: [
                { name: "wash cucumber + tomato", action: "wash", ingredients: ["cucumber", "tomato"], minutes: 1 },
                { name: "chop cucumber + tomato", action: "chop", ingredients: ["cucumber", "tomato"], minutes: 3, after: ["wash cucumber + tomato"] },
            ],
        },
    ],
}
