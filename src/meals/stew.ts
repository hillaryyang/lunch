import type { Meal } from '../kitchen.ts'

// The tofu stew: one pot, where prep chains all feed into it.
// All minutes (and the temps) are guesses: swap in your real ones.
// The `within` limits (how soon each pot step has to follow the last) are guesses too.
export const stew: Meal = {
    name: "Tofu stew",
    dishes: [
        {
            name: "Tofu stew",
            initialTemp: 95, idealTemp: 65, coolingRate: 0.04,
            holds: "burner", // one pot: it stays on its burner from the first saute to the end of the simmer
            steps: [
                // prep for the base
                { name: "peel onion", action: "peel", ingredients: ["onion"], minutes: 1 },
                { name: "dice onion", action: "dice", ingredients: ["onion"], minutes: 2, after: ["peel onion"] },
                { name: "wash potato", action: "wash", ingredients: ["potato"], minutes: 1 },
                { name: "peel potato", action: "peel", ingredients: ["potato"], minutes: 2, after: ["wash potato"] },
                { name: "dice potato", action: "dice", ingredients: ["potato"], minutes: 3, after: ["peel potato"] },
                { name: "peel garlic", action: "peel", ingredients: ["garlic"], minutes: 1 },
                { name: "mince garlic", action: "mince", ingredients: ["garlic"], minutes: 2, after: ["peel garlic"] },
                { name: "mix broth + soybean paste", action: "mix", ingredients: ["broth", "soybean paste"], minutes: 2 },

                // prep for what goes in after the boil
                { name: "wash napa", action: "wash", ingredients: ["napa cabbage"], minutes: 1 },
                { name: "chop napa", action: "chop", ingredients: ["napa cabbage"], minutes: 2, after: ["wash napa"] },
                { name: "cube tofu", action: "cube", ingredients: ["tofu"], minutes: 2 },
                { name: "trim enoki", action: "trim", ingredients: ["enoki"], minutes: 1 },
                { name: "rinse enoki", action: "rinse", ingredients: ["enoki"], minutes: 1, after: ["trim enoki"] },
                { name: "rinse noodles", action: "rinse", ingredients: ["noodles"], minutes: 1 },
                { name: "rinse edamame", action: "rinse", ingredients: ["edamame"], minutes: 1 }, // sometimes: if you skip it, also take it out of "add the rest"

                // the pot
                { name: "saute onion", action: "saute", ingredients: ["onion"], minutes: 4, after: ["dice onion"] },
                { name: "saute potato", action: "saute", ingredients: ["potato"], minutes: 4, after: ["saute onion", "dice potato"], within: { "saute onion": 1 } },
                { name: "add garlic, pepper powder, broth", action: "add", ingredients: ["garlic", "pepper powder", "broth", "soybean paste"], minutes: 1, after: ["saute potato", "mince garlic", "mix broth + soybean paste"], within: { "saute potato": 1 } },
                { name: "bring to a boil", action: "boil", minutes: 8, after: ["add garlic, pepper powder, broth"], within: { "add garlic, pepper powder, broth": 0 } },
                { name: "add the rest", action: "add", ingredients: ["napa cabbage", "tofu", "enoki", "noodles", "edamame"], minutes: 1, after: ["bring to a boil", "chop napa", "cube tofu", "rinse enoki", "rinse noodles", "rinse edamame"], within: { "bring to a boil": 2 } },
                { name: "simmer", action: "simmer", minutes: 5, after: ["add the rest"], within: { "add the rest": 0 } },
            ],
        },
    ],
}
