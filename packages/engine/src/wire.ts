/**
 * Binary packets between the two browsers. Everything read here is untrusted: readPacket returns null
 * for anything malformed. Layout: u8 type, u8 small value, u16 epoch, u32 number, then type-specific data.
 * After changing a layout, raise PEER_VERSION in rtc.ts.
 */
import type { Input, Side } from './types.ts'

export const MAX_PACKET = 16_384
export const MAX_INPUTS = 16
/** How many of the host's next inputs a snapshot can carry. */
export const MAX_COMING = 4

export type Packet =
  | { type: 'snapshot'; epoch: number; step: number; ack: number; hostInput: Input; coming: Input[]; state: ArrayBuffer }
  | { type: 'input'; epoch: number; lastSeq: number; inputs: Input[] }
  | { type: 'final'; epoch: number; step: number; winner: Side | null; state: ArrayBuffer }

const SNAPSHOT = 1, INPUT = 2, FINAL = 3
const DRAW = 2
const SNAPSHOT_HEAD = 16

function packet(type: number, small: number, epoch: number, num: number, headSize: number, bodySize: number) {
  const bytes = new Uint8Array(headSize + bodySize)
  const view = new DataView(bytes.buffer)
  view.setUint8(0, type)
  view.setUint8(1, small)
  view.setUint16(2, epoch)
  view.setUint32(4, num)
  return { bytes, view }
}

/** `coming` holds the inputs the host has already pressed but not yet played, oldest first. */
export function writeSnapshot(
  epoch: number, step: number, ack: number, hostInput: Input, state: ArrayBuffer, coming: readonly Input[] = [],
): ArrayBuffer {
  const count = Math.min(coming.length, MAX_COMING)
  const { bytes, view } = packet(SNAPSHOT, count, epoch, step, SNAPSHOT_HEAD + count * 4, state.byteLength)
  view.setUint32(8, ack)
  view.setUint32(12, hostInput)
  for (let i = 0; i < count; i++) view.setUint32(SNAPSHOT_HEAD + i * 4, coming[i]!)
  bytes.set(new Uint8Array(state), SNAPSHOT_HEAD + count * 4)
  return bytes.buffer
}

/** Sends the newest inputs; `lastSeq` is the sequence number of the last one. */
export function writeInputs(epoch: number, lastSeq: number, pending: readonly Input[]): ArrayBuffer {
  const count = Math.min(pending.length, MAX_INPUTS)
  const { view } = packet(INPUT, count, epoch, lastSeq, 8, count * 4)
  for (let i = 0; i < count; i++) view.setUint32(8 + i * 4, pending[pending.length - count + i]!)
  return view.buffer as ArrayBuffer
}

export function writeFinal(epoch: number, step: number, winner: Side | null, state: ArrayBuffer): ArrayBuffer {
  const { bytes } = packet(FINAL, winner ?? DRAW, epoch, step, 8, state.byteLength)
  bytes.set(new Uint8Array(state), 8)
  return bytes.buffer
}

const readInputs = (view: DataView, at: number, count: number): Input[] =>
  Array.from({ length: count }, (_, i) => view.getUint32(at + i * 4))

export function readPacket(data: unknown): Packet | null {
  if (!(data instanceof ArrayBuffer) || data.byteLength < 8 || data.byteLength > MAX_PACKET) return null
  const view = new DataView(data)
  const small = view.getUint8(1)
  const epoch = view.getUint16(2)
  const num = view.getUint32(4)
  switch (view.getUint8(0)) {
    case SNAPSHOT: {
      const body = SNAPSHOT_HEAD + small * 4
      if (small > MAX_COMING || data.byteLength < body) return null
      return {
        type: 'snapshot', epoch, step: num, ack: view.getUint32(8), hostInput: view.getUint32(12),
        coming: readInputs(view, SNAPSHOT_HEAD, small), state: data.slice(body),
      }
    }
    case INPUT:
      if (small > MAX_INPUTS || small > num || data.byteLength !== 8 + small * 4) return null
      return { type: 'input', epoch, lastSeq: num, inputs: readInputs(view, 8, small) }
    case FINAL:
      if (small > DRAW) return null
      return { type: 'final', epoch, step: num, winner: small === DRAW ? null : (small as Side), state: data.slice(8) }
    default:
      return null
  }
}
