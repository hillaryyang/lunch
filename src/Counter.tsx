import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { food, FOODS, PREHEAT_MINUTES, tempsNow } from './game'
import type { Appliance, GameState } from './game'
import { WIDTH, paint, pieces, position, boardSlots, stations } from './counterArt'
import type { Box, Target } from './counterArt'

export function PhotoPart({ image, id }: { image: HTMLImageElement, id?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { paint(canvas.current!, image, id) }, [image, id])
  return <canvas ref={canvas} aria-hidden="true"/>
}

export function Serving({ id, cooked = false }: { id: string, cooked?: boolean }) {
  const parts = id === 'veggies' ? ['brussels','cauliflower'] : [id]
  const stage = cooked && food(id).cook ? 'cooked' : id === 'chickpeas' ? 'raw' : 'prepped'
  return <span className={'serving ' + (id === 'veggies' ? 'pair' : '')}>
    {parts.map(part => <img key={part} alt="" draggable={false}
      src={import.meta.env.BASE_URL + 'food/' + part + '-' + stage + '.png'}/>)}
  </span>
}

const dishSpots: Record<string, Box> = {
  cucumber: [1327,608,133,74], squash: [1300,568,116,80], chickpeas: [1341,524,116,74],
  veggies: [1494,546,108,166], tofu: [1408,510,142,101],
  tomatoes: [1346,617,171,101], pickles: [1395,566,137,101],
}
const cookingSpots: Record<Appliance, Box> = {
  oven: [243,253,368,95], 'air fryer': [834,283,90,93], steamer: [1269,184,237,125],
}

function Heat({ temp, cold }: { temp: number, cold: boolean }) {
  const count = cold ? Math.floor((temp-9)/2) : Math.ceil((temp-33)/16)
  return <span aria-hidden="true" className={cold ? 'beads' : 'wisps'}>
    {[19,67,41,82].slice(0,Math.max(0,count)).map((x,i) =>
      <i key={x} style={{left:x+'%', top:cold ? [47,31,69,55][i]+'%' : '0%', animationDelay:-i*0.72+'s'}}/>)}
  </span>
}

export function Plated({ state, previous }: { state: GameState, previous?: GameState }) {
  const temps = tempsNow(state)
  return <>{Object.entries(dishSpots).map(([id,box]) => {
    const temp = temps[id]
    if (temp == null) return null
    const f = food(id)
    const source = f.cook ? cookingSpots[f.cook.appliance] : [820,653,200,145]
    const justDone = previous && previous.foods[id].stage !== 'done'
    return <div key={id} data-dish={id} aria-label={f.name} className={'plated '+id+(justDone?' arriving':'')}
      style={{...position(box), '--from-x':(source[0]+source[2]/2-box[0]-box[2]/2)/WIDTH*100+'cqw',
        '--from-y':(source[1]+source[3]/2-box[1]-box[3]/2)/WIDTH*100+'cqw'} as CSSProperties}>
      <Serving id={id} cooked/>
      <Heat temp={temp} cold={!f.cook}/>
    </div>
  })}</>
}

export function Station({name,state,selected,hover,activate}:{
  name: Target, state: GameState, selected: string, hover: (name: string)=>void, activate: ()=>void
}) {
  const job = name === 'board' ? null : state.appliances[name]
  const hot = name === 'oven' && state.ovenHotAt !== null
  const heating = hot && state.minute < state.ovenHotAt!
  const end = job?.doneAt ?? (heating ? state.ovenHotAt! : 0)
  const minutes = job ? food(job.food).cook!.minutes : PREHEAT_MINUTES
  const progress = 1 - (end - state.minute)/minutes
  const label = job ? 'tap to finish ' + food(job.food).name :
    heating ? 'tap to finish preheating' : name === 'oven' ? (hot ? 'oven ready' : 'tap to preheat · 10 min') : name
  const wanted = selected && (state.foods[selected].stage === 'raw' ? 'board' : food(selected).cook?.appliance)
  return <>
    <button className={'station '+name.replace(' ','-')+(wanted===name?' target':'')}
      style={position(stations[name])} data-station={name} aria-label={name+' · '+label}
      onMouseEnter={()=>hover(!job&&!heating&&name!=='oven'?'':label)} onMouseLeave={()=>hover('')} onClick={activate}>
      {(hot || job && name==='air fryer') && <span className="led"/>}
      {!!end && <svg viewBox="0 0 42 42" className="ring" aria-hidden="true">
        <circle cx="21" cy="21" r="18" stroke="#fff8" fill="#181610ce" strokeWidth="3"/>
        <circle cx="21" cy="21" r="18" pathLength="100" stroke="#ffbd51" fill="none" strokeWidth="4"
          strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100-progress*100} transform="rotate(-90 21 21)"/>
        <path d="M13 15L21 21L13 27Z M22 15L30 21L22 27Z" fill="#fff"/>
      </svg>}
      {name === 'oven' && !job && <span className="oven-note">{heating ? 'preheating' : hot ? 'hot' : 'preheat'}</span>}
    </button>
    {job && name !== 'board' && <div style={position(cookingSpots[name])} className={'cooking '+name.replace(' ','-')}>
      <Serving id={job.food}/>{name==='steamer' && <Heat temp={80} cold={false}/>}
    </div>}
  </>
}

// Keep the in-flight sprite out of the hit test so the surface below takes the drop.
export type Drag = {id:string, x:number, y:number}
export function HeldFood({ drag, state, image }: {drag: Drag, state: GameState, image: HTMLImageElement}) {
  const raw = state.foods[drag.id].stage==='raw' || drag.id==='chickpeas'
  const [, , w, h] = raw ? pieces[drag.id].box : boardSlots[drag.id]
  return <div className="held" style={position([drag.x-w/2,drag.y-h/2,w,h])}>
    {raw ? <PhotoPart image={image} id={drag.id}/> : <Serving id={drag.id}/>}
  </div>
}

export function Ingredients({ state, image, selected, drag, chopping, pick, hover }: {
  state: GameState, image: HTMLImageElement, selected: string, drag: Drag|null, chopping: string,
  pick: (id:string)=>void, hover: (text:string)=>void
}) {
  return <>{FOODS.map(f=>{
    const id=f.id, stage=state.foods[id].stage
    if(stage==='done'||stage==='cooking') return null
    const raw=stage==='raw'||id==='chickpeas'
    const box=raw ? pieces[id].box : boardSlots[id]
    const moving=chopping===id
    return <button key={id} data-food={id} aria-pressed={selected===id} aria-label={f.name+' · '+stage}
      className={'ingredient '+id+(moving?' cutting':'')+(raw?' original':'')}
      style={{...position(moving?[810,602,212,155]:box),visibility:drag?.id===id?'hidden':'visible'}}
      onMouseEnter={()=>hover(id)} onMouseLeave={()=>hover('')}
      onClick={event=>{if(event.detail===0)pick(id)}}>
      {moving || !raw ? <Serving id={id}/> : <PhotoPart image={image} id={id}/>}
    </button>
  })}</>
}
