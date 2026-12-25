/** The contract every game implements. Nothing here knows about a specific game. */
import type { Speaker } from './speaker.ts'
export type { Speaker }

/**
 * 32 bits: pressed buttons in the low four, the player's character in the next four, and in games
 * played by dragging, the place to move to: 12 bits across and 12 down.
 */
export const Button = { Left: 1, Right: 2, Jump: 4, Action: 8 } as const
export type Input = number
export const BUTTON_MASK = 15
export const CHARACTER_SHIFT = 4
export const MAX_CHARACTERS = 16
const DRAG_STEPS = 4094

/** A place on the drawing, as shares of its width and height. */
export const packDrag = (x: number, y: number): Input =>
  (((1 + Math.round(x * DRAG_STEPS)) << 8) | ((1 + Math.round(y * DRAG_STEPS)) << 20)) >>> 0

/** null while the player has not moved yet. */
export function readDrag(input: Input): Point | null {
  const x = (input >>> 8) & 0xfff, y = (input >>> 20) & 0xfff
  return x && y ? { x: (x - 1) / DRAG_STEPS, y: (y - 1) / DRAG_STEPS } : null
}

/** Quarter turns clockwise. On an upright screen a dragging game is turned so everyone plays from the bottom. */
export type Turn = -1 | 0 | 1

/** 0 is the host and plays on the left; 1 is the guest. */
export type Side = 0 | 1

export const STEP_HZ = 60
export const SNAPSHOT_HZ = 30

/** Looks only: every character must play the same. */
export interface Character {
  /** Stable, saved in the player's browser. */
  id: string
  name: string
  /** A few words under the name. */
  title: string
  /** Two or three sentences. */
  lore: string
}

/** Pictures for phone buttons. Without one, each button gets the usual picture for its bit. */
export type Icon = 'left' | 'right' | 'up' | 'down' | 'hand' | 'bolt'

export interface GameMeta {
  id: string
  name: string
  /** One short line for the picker. */
  tagline: string
  /** Logical drawing size; the engine scales it to the screen. */
  width: number
  height: number
  /** The picture is dark, so what lies over it has to be light. */
  dark?: boolean
  controls: { button: number; label: string; keys: string[]; zone: 'left' | 'right'; icon?: Icon }[]
  /**
   * Set for games played by dragging: how far side 0 can go, in logical units. Side 1 gets the mirror image.
   * The four controls then mean left, right, up and down, and only move that place about.
   */
  drag?: { left: number; right: number; top: number; bottom: number }
  /** Position in this list is the number carried in Input. Append only. */
  characters?: Character[]
}

export interface Hud {
  score: [number, number]
  /** Shown in place of the score, such as places in a race. */
  labels?: [string, string]
  /** Shown in place of the final score. */
  summary?: string
  secondsLeft: number
  banner: string | null
  /** Which character each side plays, if the game has any. */
  characters?: [number, number]
}
export interface Point { x: number; y: number }
export type Result = { winner: Side | null } | null

export interface GameModule<S = unknown, A = unknown> {
  meta: GameMeta
  createState(seed: number): S
  /** Advances one 1/60 s step, mutating state. Must be deterministic: no Math.random or Date. */
  step(state: S, inputs: readonly [Input, Input]): void
  clone(state: S): S
  /** Complete state in a compact binary form. decode throws on malformed or non-finite data. */
  encode(state: S): ArrayBuffer
  decode(data: ArrayBuffer): S
  /** Visual blend from a to b, 0..1. Used only for drawing. */
  interpolate(a: S, b: S, t: number): S
  /** Rasterises the SVG art at the given pixels-per-logical-unit. */
  loadArt(scale: number): Promise<A>
  /** ctx is already scaled to logical units. `side` is whose screen this is. */
  draw(ctx: CanvasRenderingContext2D, state: S, art: A, turn: Turn, side: Side): void
  createBot(seed: number): (state: S, side: Side) => Input
  hud(state: S): Hud
  /** null while the match is running. */
  result(state: S): Result
  /** Cuts a countdown or other pause in play short. Only used against the AI. */
  skip?(state: S): void
  /** Where a speech bubble for each player should point, in logical units. */
  heads?(state: S, turn: Turn, side: Side): [Point, Point]
  /** What the player on `side` drags, in logical units. Needed with meta.drag. */
  held?(state: S, side: Side): Point
  /**
   * Starts listening to one match for the player on `side`. What it returns is called for every
   * picture and plays whatever just happened. It must not change either state.
   */
  listen?(side: Side): (seen: S, sure: S, out: Speaker) => void
}
