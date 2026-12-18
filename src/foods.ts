import type { Food } from './optimizer-v1'

export const foods: Food[] = [
  {
    name: "Tofu",
    cookTime: 15,
    appliance: "Air fryer",
    initialTemp: 80,
    idealTemp: 50,
    coolingRate: 0.055
  },
  {
    name: "Chickpeas",
    cookTime: 10,
    appliance: "Air fryer",
    initialTemp: 80,
    idealTemp: 45,
    coolingRate: 0.12
  },
  {
    name: "Brussels sprouts + cauliflower",
    cookTime: 25,
    appliance: "Oven",
    initialTemp: 85,
    idealTemp: 55,
    coolingRate: 0.07
  },
  {
    name: "Butternut squash",
    cookTime: 12,
    appliance: "Steamer",
    initialTemp: 90,
    idealTemp: 55,
    coolingRate: 0.06
  },
  {
    // cold food: starts at fridge temp and warms toward room temp
    name: "Cucumber + tomato",
    cookTime: 3, // chopping time
    appliance: "Cutting board",
    initialTemp: 4,
    idealTemp: 10,
    coolingRate: 0.03
  }
]
