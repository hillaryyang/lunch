import type { CSSProperties } from 'react'
import type { Appliance } from './game'
// Coordinates on the 1670 × 941 counter. Each outline follows the actual food,
// so it can be picked up without replacing the photo with a different angle.
export const WIDTH = 1670
export const HEIGHT = 941
export const photo = import.meta.env.BASE_URL + 'kitchen/counter.webp'
export type Box = [x: number, y: number, width: number, height: number]
type Cutout = { box: Box, path: string }
export const pieces: Record<string, Cutout> = {
  squash: { box: [25,420,277,246], path: 'M32 608 Q17 568 61 531 L119 492 Q159 446 183 433 Q232 411 263 447 L286 430 L300 441 L275 466 Q301 521 233 557 Q184 582 162 625 Q135 671 79 658 Q48 649 32 608Z' },
  veggies: { box: [193,416,306,284], path: 'M310 482 Q325 447 365 435 L415 424 L430 449 L459 455 Q496 491 488 542 L468 584 L413 596 Q373 618 342 589 Q368 624 335 632 Q357 645 354 673 L291 691 L287 675 Q243 709 221 670 L223 653 Q195 650 200 616 Q206 570 254 574 L270 599 Q275 568 310 567 Q286 534 310 482Z' },
  chickpeas: { box: [364,590,163,146], path: 'M368 645 C370 577 514 574 523 642 Q525 688 497 710 Q447 750 393 709 Q368 687 368 645Z' },
  cucumber: { box: [26,650,206,128], path: 'M32 756 Q38 717 142 669 Q204 641 224 671 Q234 691 185 718 Q161 716 127 755 Q50 791 32 756Z' },
  tomatoes: { box: [77,714,181,134], path: 'M82 798 Q84 764 126 772 Q126 731 185 728 Q212 701 236 739 L235 754 Q279 795 215 805 Q210 852 165 838 L147 818 L141 804 Q105 844 82 798Z' },
  tofu: { box: [240,671,154,142], path: 'M243 710 L356 675 L388 730 L388 757 Q346 766 337 785 L278 806 L244 756Z' },
  pickles: { box: [330,747,175,136], path: 'M337 808 C338 740 484 728 498 802 C500 885 355 908 337 808Z' },
  knife: { box: [735,495,474,142], path: 'M740 501 Q794 493 842 507 L1042 550 L1180 584 Q1220 593 1191 628 L1172 631 L1155 617 L1035 585 Q1012 581 998 605 Q855 563 740 501Z' },
}

// Cover the movable objects with samples from the same counter and board.
// The static surface and individual pieces are drawn only when mounted.
export function paint(canvas: HTMLCanvasElement, image: HTMLImageElement, id?: string) {
  const ctx = canvas.getContext('2d')!
  if (id) {
    const { box: [x,y,w,h], path } = pieces[id]
    canvas.width = w
    canvas.height = h
    ctx.translate(-x,-y)
    ctx.clip(new Path2D(path))
    ctx.drawImage(image, 0, 0)
    return
  }
  canvas.width = WIDTH
  canvas.height = HEIGHT
  ctx.drawImage(image, 0, 0)

  // Feather overlapping samples of bare stone into the vacant area under
  // each ingredient. Use fixed coordinates to keep it stable on undo.
  const layer = document.createElement('canvas')
  layer.width = 540
  layer.height = 514
  const stone = layer.getContext('2d')!
  const patch = document.createElement('canvas')
  patch.width = patch.height = 108
  const tile = patch.getContext('2d')!
  const edge = tile.createRadialGradient(54,54,32,54,54,54)
  edge.addColorStop(0,'black')
  edge.addColorStop(1,'transparent')
  for(let y=-48;y<514;y+=42) {
    for(let x=-48;x<540;x+=42) {
      const n = Math.abs(Math.sin(x*77+y*43)*10000)
      const sx = n%2<1 ? 1300+n%255 : 3
      const sy = sx===3 ? 5+n%190 : 825
      tile.globalCompositeOperation='copy'
      tile.drawImage(image,sx,sy,108,108,0,0,108,108)
      tile.globalCompositeOperation='destination-in'
      tile.fillStyle=edge
      tile.fillRect(0,0,108,108)
      stone.drawImage(patch,x,y)
    }
  }
  const mask=document.createElement('canvas')
  mask.width=layer.width
  mask.height=layer.height
  const cut=mask.getContext('2d')!
  cut.translate(0,-418)
  cut.lineWidth=32
  cut.lineJoin='round'
  for(const [key, piece] of Object.entries(pieces)) {
    if(key==='knife')continue
    const shape=new Path2D(piece.path)
    cut.stroke(shape)
    cut.fill(shape)
  }
  stone.globalCompositeOperation='destination-in'
  stone.filter='blur(5px)'
  stone.drawImage(mask,0,0)
  ctx.drawImage(layer,0,418)
  ctx.save()
  // A narrow patch of matching grain underneath the resting knife.
  ctx.clip(new Path2D('M716 490 L849 491 L1217 574 L1213 654 L958 645 L719 521Z'))
  ctx.drawImage(image, 716, 666, 501, 164, 716, 490, 501, 164)
  ctx.restore()
}

export function position([x,y,w,h]: Box): CSSProperties {
  return {left: x/WIDTH*100+'%',top: y/HEIGHT*100+'%',width: w/WIDTH*100+'%',height: h/HEIGHT*100+'%'}
}

export type Target = Appliance | 'board'
export const stations: Record<Target, Box> = {
  oven: [143,25,595,394], 'air fryer': [795,15,324,430],
  steamer: [1174,115,425,359], board: [545,482,745,402],
}
export const boardSlots: Record<string, Box> = {
  veggies: [564,641,287,155], squash: [841,652,202,145], tofu: [1047,654,190,136],
}
