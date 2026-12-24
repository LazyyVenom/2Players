export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Index of the box under the point, or the nearest one within `slop` pixels. -1 if none. */
export function nearestBox(x: number, y: number, boxes: readonly Box[], slop: number) {
  let best = -1
  let bestDistance = slop
  boxes.forEach((b, i) => {
    const dx = Math.max(b.left - x, 0, x - b.right)
    const dy = Math.max(b.top - y, 0, y - b.bottom)
    const distance = Math.hypot(dx, dy)
    if (distance < bestDistance || (distance === 0 && best === -1)) {
      best = i
      bestDistance = distance
    }
  })
  return best
}

export function toMask(held: Iterable<number>) {
  let mask = 0
  for (const value of held) mask |= value
  return mask
}
