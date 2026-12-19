// sections 1 + 2 of the writeup: the bowl photo stays pinned while the text scrolls past.
// whichever block of text is in the middle of the screen decides which food lights up in the photo.
import { useEffect, useRef, useState } from 'react'
import { BOWL_W, BOWL_H, foodPath } from './outline.ts'
import type { Outlines } from './outline.ts'
import traced from './outlines.json'
import { StageMap } from './StageMap.tsx'
import type { Stage } from './StageMap.tsx'
import './Intro.css'

// the outlines you traced by hand at localhost:5173/?trace (empty until you save some)
const outlines = traced as Outlines

// files in public/ live under the site's base path: "/" on your laptop, "/lunch/" once published
const pic = (path: string) => import.meta.env.BASE_URL + path


type FoodStep = {
    id: string       // matches public/intro/mask-<id>.png
    name: string
    color: string    // the highlighter color under its name (one of the colors in index.css)
    line: string     // your description of it. empty for now: write it between the quotes
    stages: Stage[]  // the cut-out pictures, in order. `how` is the label on the arrow leading to each
}

const FOODS: FoodStep[] = [
    {
        id: "tofu", name: "Tofu", color: "var(--yellow)",
        line: "",
        stages: [
            { img: "food/tofu-raw.png", name: "block" },
            { img: "food/tofu-prepped.png", name: "cubed", how: "cube" },
            { img: "food/tofu-cooked.png", name: "air fried", how: "air fry" },
        ],
    },
    {
        id: "chickpeas", name: "Chickpeas", color: "var(--orange)",
        line: "",
        stages: [
            { img: "food/chickpeas-raw.png", name: "drained" },
            { img: "food/chickpeas-cooked.png", name: "air fried", how: "air fry" },
        ],
    },
    {
        id: "squash", name: "Butternut squash", color: "var(--orange)",
        line: "",
        stages: [
            { img: "food/squash-raw.png", name: "whole" },
            { img: "food/squash-prepped.png", name: "cubed", how: "peel + cube" },
            { img: "food/squash-cooked.png", name: "steamed", how: "steam" },
        ],
    },
    {
        id: "brussels", name: "Brussels sprouts", color: "var(--green)",
        line: "",
        stages: [
            { img: "food/brussels-raw.png", name: "whole" },
            { img: "food/brussels-prepped.png", name: "halved", how: "halve" },
            { img: "food/brussels-cooked.png", name: "roasted", how: "roast" },
        ],
    },
    {
        id: "cauliflower", name: "Cauliflower", color: "var(--yellow)",
        line: "",
        stages: [
            { img: "food/cauliflower-raw.png", name: "whole" },
            { img: "food/cauliflower-prepped.png", name: "florets", how: "break up" },
            { img: "food/cauliflower-cooked.png", name: "roasted", how: "roast" },
        ],
    },
    {
        id: "tomatoes", name: "Tomatoes", color: "var(--red)",
        line: "",
        stages: [
            { img: "food/tomatoes-raw.png", name: "whole" },
            { img: "food/tomatoes-prepped.png", name: "halved", how: "halve" },
        ],
    },
    {
        id: "cucumber", name: "Cucumber", color: "var(--green)",
        line: "",
        stages: [
            { img: "food/cucumber-raw.png", name: "whole" },
            { img: "food/cucumber-prepped.png", name: "chopped", how: "chop" },
        ],
    },
    {
        id: "pickles", name: "Pickles", color: "var(--green)",
        line: "",
        stages: [
            { img: "food/pickles-raw.png", name: "whole" },
            { img: "food/pickles-prepped.png", name: "sliced", how: "slice" },
        ],
    },
]

export function Intro() {
    // which block of text is in the middle of the screen: 0 = the opening blurb, 1 = tofu, 2 = chickpeas...
    const [active, setActive] = useState(0)
    // a "ref" is a handle on the real element on the page, so we can measure where it is
    const stepsRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        function update() {
            const box = stepsRef.current
            if (!box) return
            // on a phone the photo covers the top of the screen, so "the middle" sits lower
            const narrow = window.matchMedia("(max-width: 860px)").matches
            const probe = window.innerHeight * (narrow ? 0.72 : 0.5)

            // the active step is the last one whose top edge has passed the probe line
            let current = 0
            const steps = box.children
            for (let i = 0; i < steps.length; i++) {
                if (steps[i].getBoundingClientRect().top <= probe) current = i
            }
            setActive(current)
        }
        update()
        window.addEventListener("scroll", update, { passive: true })
        window.addEventListener("resize", update)
        // the function we return runs when the component goes away: stop listening
        return () => {
            window.removeEventListener("scroll", update)
            window.removeEventListener("resize", update)
        }
    }, [])

    const litFood = active === 0 ? null : FOODS[active - 1].id

    return (
        <section className="intro">
            <div className="pin">
                <div className={litFood ? "bowl dimmed" : "bowl"}>
                    <img className="bowl-base" src={pic("intro/bowl.webp")} alt="The lunch bowl, from above" />
                    {/* one full-color copy of the photo per food, cut to that food's shape.
                        only the active one is visible */}
                    {FOODS.map(f => {
                        const className = f.id === litFood ? "bowl-lit on" : "bowl-lit"
                        const path = foodPath(outlines[f.id])
                        // traced by hand? cut the photo along that outline
                        if (path !== "") {
                            return (
                                <svg key={f.id} className={className} viewBox={`0 0 ${BOWL_W} ${BOWL_H}`}>
                                    <clipPath id={"clip-" + f.id}><path d={path} /></clipPath>
                                    <image href={pic("intro/bowl.webp")} width={BOWL_W} height={BOWL_H} clipPath={`url(#clip-${f.id})`} />
                                </svg>
                            )
                        }
                        // not traced yet: fall back to the computer-made shape
                        return (
                            <img
                                key={f.id}
                                className={className}
                                src={pic("intro/bowl.webp")}
                                alt=""
                                style={{
                                    maskImage: `url(${pic(`intro/mask-${f.id}.png`)})`,
                                    WebkitMaskImage: `url(${pic(`intro/mask-${f.id}.png`)})`,
                                }}
                            />
                        )
                    })}
                </div>
            </div>

            <div className="steps" ref={stepsRef}>
                <div className={active === 0 ? "step opening on" : "step opening"}>
                    <h1>Optimal lunch</h1>
                    <p>
                        I was really disappointed when I had lunch today because my chickpeas were cold.
                        My tofu was piping hot.
                    </p>
                </div>

                {FOODS.map((f, i) => (
                    <div key={f.id} className={active === i + 1 ? "step on" : "step"}>
                        <h2>
                            <mark style={{ boxShadow: `inset 0 -9px 0 color-mix(in srgb, ${f.color} 32%, transparent)` }}>
                                {f.name}
                            </mark>
                        </h2>
                        {/* shows only once the line has words in it */}
                        {f.line && <p>{f.line}</p>}
                        <StageMap food={f.name} stages={f.stages} base={import.meta.env.BASE_URL} />
                    </div>
                ))}
            </div>
        </section>
    )
}
