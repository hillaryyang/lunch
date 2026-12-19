import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { applyMove, clock, food, FOODS, isLunch, lunchMinute, newGame } from './game'
import type { GameState, Move } from './game'
import { HeldFood, Ingredients, PhotoPart, Plated, Station } from './Counter'
import type { Drag } from './Counter'
import type { Target } from './counterArt'
import { HEIGHT, WIDTH, photo, pieces, position } from './counterArt'
import './App.css'

const targets: Target[] = ['board','oven','air fryer','steamer']

function instruction(state: GameState, id: string) {
  const f = food(id)
  if (state.foods[id].stage === 'raw') return f.name + ' → cutting board · ' + f.prepMinutes + ' min'
  return f.name + ' → ' + f.cook!.appliance + ' · ' + f.cook!.minutes + ' min'
}

function App() {
  const [image,setImage] = useState<HTMLImageElement>()
  const [history,setHistory] = useState<GameState[]>(()=>[newGame()])
  const [selected,select] = useState('')
  const [hint,hover] = useState('')
  const [error,setError] = useState('')
  const [chopping,cut] = useState('')
  const [drag,setDrag] = useState<Drag|null>(null)
  const press = useRef<(Drag & { pointer:number, moved:boolean })|null>(null)
  const timer = useRef<number>(0)
  const messageTimer = useRef<number>(0)
  const counter = useRef<HTMLDivElement>(null)
  const state = history[history.length-1]
  const lunch = isLunch(state)
  const busy = Object.values(state.appliances).some(Boolean) || (state.ovenHotAt??0)>state.minute

  useEffect(()=>{
    const source = new Image()
    source.onload=()=>setImage(source)
    source.src=photo
    return ()=>{source.onload=null; clearTimeout(timer.current);clearTimeout(messageTimer.current)}
  },[])

  function cancel() {
    press.current=null
    setDrag(null)
    select('')
    hover('')
    setError('')
  }
  function restore(restart:boolean) {
    clearTimeout(timer.current)
    cut('')
    cancel()
    if(chopping && !restart)return
    setHistory(h=>restart ? [newGame()] : h.length>1?h.slice(0,-1):h)
  }
  function reject(reason:string, node?:HTMLElement|null) {
    setError(reason)
    clearTimeout(messageTimer.current)
    messageTimer.current=window.setTimeout(()=>setError(''),2200)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node?.animate([{translate:'0'},{translate:'-5px'},{translate:'5px'},{translate:'-3px'},{translate:'0'}],200)
    }
  }
  function act(target:Target, id=selected) {
    if (chopping || lunch) return
    cancel()
    const node=counter.current?.querySelector<HTMLElement>('[data-station="'+target+'"]')
    let move:Move
    if (id) {
      const f=food(id)
      if (target==='board') move={kind:'prep',food:id}
      else if (f.cook && f.cook.appliance!==target && state.foods[id].stage==='prepped') {
        return reject(f.name + ' goes in the '+f.cook.appliance,node)
      } else move={kind:'load',food:id}
    } else if(target==='board') return reject('pick something to chop first',node)
    else if(target==='oven' && state.ovenHotAt===null) move={kind:'preheat'}
    else move={kind:'wait',appliance:target}

    const result=applyMove(state,move)
    if(!result.ok) return reject(result.reason,node)
    function finish(next:GameState) {
      cut('')
      setHistory(h=>[...h,next])
    }
    if(move.kind==='prep' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cut(move.food)
      timer.current=window.setTimeout(()=>finish(result.state),460)
    } else finish(result.state)
  }

  function pick(id:string) {
    if (chopping || lunch) return
    setError('')
    select(selected===id?'':id)
  }
  function down(e:PointerEvent<HTMLDivElement>) {
    if(!e.isPrimary||e.button!==0||chopping||lunch)return
    const id=(e.target as HTMLElement).closest<HTMLElement>('[data-food]')?.dataset.food
    if(!id){if(e.target===e.currentTarget)cancel();return}
    e.currentTarget.setPointerCapture(e.pointerId)
    press.current={id,x:e.clientX,y:e.clientY,pointer:e.pointerId,moved:false}
    setError('')
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const p=press.current
    if(!p||p.pointer!==e.pointerId)return
    if(!p.moved && Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)return
    p.moved=true
    const rect=e.currentTarget.getBoundingClientRect()
    setDrag({id:p.id,x:(e.clientX-rect.left)*WIDTH/rect.width,y:(e.clientY-rect.top)*HEIGHT/rect.height})
  }
  function up(e:PointerEvent<HTMLDivElement>) {
    const p=press.current
    if(!p||p.pointer!==e.pointerId)return
    press.current=null
    setDrag(null)
    if(!p.moved) return pick(p.id)
    const dest=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.hasAttribute('data-station'))
    const target=dest?.getAttribute('data-station') as Target|undefined
    if(target) act(target,p.id)
    else {
      cancel()
      reject(instruction(state,p.id),counter.current?.querySelector('[data-food="'+p.id+'"]'))
    }
  }

  const active=drag?.id||selected
  const hoverFood=Object.hasOwn(state.foods,hint)
  const ready=FOODS.find(f=>state.foods[f.id].stage==='prepped')
  const nextHint=busy?'tap a busy appliance to skip ahead, or keep prepping':
    ready?.id==='veggies' && state.ovenHotAt===null?'tap the oven to preheat it':
    history.length>1 && ready ? instruction(state,ready.id) :
    'drag food onto the board, or tap food then its destination'
  const guide= lunch ? 'lunch is ready' : chopping ? 'prepping '+food(chopping).name :
    active ? instruction(state,active) : hoverFood ? instruction(state,hint) : hint || nextHint
  return <main onKeyDown={e=>{if(e.key==='Escape')cancel()}}>
    <div className="game">
      <div ref={counter} className="counter" onPointerDown={down} onPointerMove={move}
        onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={()=>{if(press.current)cancel()}}
>
        {image && <>
          <PhotoPart image={image}/>
          {targets.map(name=><Station key={name} name={name} selected={active} state={state}
            activate={()=>act(name)} hover={hover}/>)}
          <Plated state={lunch?{...state,minute:lunchMinute(state)}:state} previous={history.at(-2)}/>
          <Ingredients {...{state,image,selected,drag,chopping,pick,hover}}/>
          <div className={'knife'+(chopping?' chop':'')} style={position(pieces.knife.box)}>
            <PhotoPart image={image} id="knife"/>
          </div>
          {drag && <HeldFood {...{drag,state,image}}/>}
        </>}
        <time>{clock(lunch?lunchMinute(state):state.minute)}</time>
      </div>
      <footer>
        <span className={error?'error':''} role="status">{error || guide}</span>
        <div className="actions">
          <button disabled={history.length===1&&!chopping} onClick={()=>restore(false)}>undo</button>
          <button onClick={()=>restore(true)}>start over</button>
        </div>
      </footer>
    </div>
  </main>
}
export default App
