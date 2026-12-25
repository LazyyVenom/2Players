/** The table, in logical units. Side 0 defends the left goal. */
export const W = 960
export const H = 480
export const RAIL = 22
/** Half the height of a goal mouth. */
export const GOAL = 100
export const MALLET_R = 38
export const PUCK_R = 21
/** How far a mallet can go: near enough for any puck, too far apart to pin one between them. */
export const REACH_X = W / 2 - MALLET_R - PUCK_R - 4
