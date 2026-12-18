// The building blocks for describing any meal:
// what's in your kitchen, what each kitchen action ties up, and how a recipe is written down.

// Everything a step can tie up. "you" is the cook: you can only do one hands-on thing at a time.
export type Resource = "you" | "board" | "sink" | "burner" | "oven" | "air fryer" | "steamer"

// How many of each you have. These are guesses: fix them to match your kitchen.
export const myKitchen: Record<Resource, number> = {
    "you": 1,
    "board": 1,
    "sink": 1,
    "burner": 4,
    "oven": 1,
    "air fryer": 1,
    "steamer": 1,
}

// Every kitchen action a recipe can use.
export type ActionName =
    // knife work
    | "peel" | "trim" | "chop" | "dice" | "mince" | "slice" | "cube"
    // sink
    | "rinse" | "wash" | "drain"
    // by hand
    | "mix" | "add"
    // waiting
    | "press" | "marinate" | "soak" | "thaw" | "rest"
    // stovetop
    | "saute" | "stir-fry" | "boil" | "simmer" | "blanch"
    // appliances
    | "preheat" | "roast" | "bake" | "air fry" | "steam"

export type Action = {
    needs: Resource[] // what it ties up while it's happening
}

// The dictionary. A step whose action needs "you" is hands-on.
// One that doesn't is hands-off, so you're free to do something else meanwhile.
export const actions: Record<ActionName, Action> = {
    // knife work
    "peel": { needs: ["you", "board"] },
    "trim": { needs: ["you", "board"] },
    "chop": { needs: ["you", "board"] },
    "dice": { needs: ["you", "board"] },
    "mince": { needs: ["you", "board"] },
    "slice": { needs: ["you", "board"] },
    "cube": { needs: ["you", "board"] },

    // sink
    "rinse": { needs: ["you", "sink"] },
    "wash": { needs: ["you", "sink"] },
    "drain": { needs: ["you", "sink"] },

    // by hand
    "mix": { needs: ["you"] },
    "add": { needs: ["you"] },

    // waiting: ties up nothing
    "press": { needs: [] },
    "marinate": { needs: [] },
    "soak": { needs: [] },
    "thaw": { needs: [] },
    "rest": { needs: [] },

    // stovetop: active needs you, passive doesn't
    "saute": { needs: ["burner"] },
    "stir-fry": { needs: ["you", "burner"] },
    "boil": { needs: ["burner"] },
    "simmer": { needs: ["burner"] },
    "blanch": { needs: ["burner"] },

    // appliances
    "preheat": { needs: ["oven"] },
    "roast": { needs: ["oven"] },
    "bake": { needs: ["oven"] },
    "air fry": { needs: ["air fryer"] },
    "steam": { needs: ["steamer"] },
}

// One step of a recipe, like "dice onion, 2 min".
export type Step = {
    name: string        // unique within its dish; other steps refer to it by this in `after`
    action: ActionName
    minutes: number
    // the foods this step handles, e.g. ["onion"]. lowercase, and spelled the same everywhere:
    // the kitchen view uses these names to pick which food model to show
    ingredients?: string[]
    after?: string[]    // steps that have to finish first (leave it out if there are none)
    // can't-wait limits: start within this many minutes of that step finishing,
    // e.g. { "saute onion": 1 } = add the potato no more than 1 min after the onion's done.
    // every name here has to be in `after` too
    within?: Record<string, number>
}

// One thing you eat. It's done when its last step finishes,
// then it cools (or warms) toward room temp with the same formula as before.
export type Dish = {
    name: string
    steps: Step[]
    initialTemp: number // °C right when its last step finishes
    idealTemp: number   // °C you want it at when you eat
    coolingRate: number
    // for one-pot dishes: the pot keeps its spot on this (like a burner) from its first step
    // that uses it until its last, even in between steps, so nothing else can take it
    holds?: Resource
}

export type Meal = {
    name: string
    dishes: Dish[]
}
