/**
 * Binary packets between the two browsers. Everything read here is untrusted: readPacket returns null
 * for anything malformed. Layout: u8 type, u8 small value, u16 epoch, u32 number, then type-specific data.
 */
import type { Input, Side } from './types.ts'

export const MAX_PACKET = 16_384
export const MAX_INPUTS = 16

export type Packet =
  | { type: 'snapshot'; epoch: number; step: number; ack: number; hostInput: Input; state: ArrayBuffer }
  | { type: 'input'; epoch: number; lastSeq: number; inputs: Uint8Array }
  | { type: 'final'; epoch: number; step: number; winner: Side | null; state: ArrayBuffer }

const SNAPSHOT = 1, INPUT = 2, FINAL = 3
const DRAW = 2

function packet(type: number, small: number, epoch: number, num: number, headSize: number, bodySize: number) {
  const bytes = new Uint8Array(headSize + bodySize)
  const view = new DataView(bytes.buffer)
  view.setUint8(0, type)
  view.setUint8(1, small)
  view.setUint16(2, epoch)
  view.setUint32(4, num)
  return { bytes, view }
}

export function writeSnapshot(epoch: number, step: number, ack: number, hostInput: Input, state: ArrayBuffer): ArrayBuffer {
  const { bytes, view } = packet(SNAPSHOT, hostInput, epoch, step, 12, state.byteLength)
  view.setUint32(8, ack)
  bytes.set(new Uint8Array(state), 12)
  return bytes.buffer
}

/** Sends the newest inputs; `lastSeq` is the sequence number of the last one. */
export function writeInputs(epoch: number, lastSeq: number, pending: readonly Input[]): ArrayBuffer {
  const count = Math.min(pending.length, MAX_INPUTS)
  const { bytes } = packet(INPUT, count, epoch, lastSeq, 8, count)
  for (let i = 0; i < count; i++) bytes[8 + i] = pending[pending.length - count + i]!
  return bytes.buffer
}

export function writeFinal(epoch: number, step: number, winner: Side | null, state: ArrayBuffer): ArrayBuffer {
  const { bytes } = packet(FINAL, winner ?? DRAW, epoch, step, 8, state.byteLength)
  bytes.set(new Uint8Array(state), 8)
  return bytes.buffer
}

export function readPacket(data: unknown): Packet | null {
  if (!(data instanceof ArrayBuffer) || data.byteLength < 8 || data.byteLength > MAX_PACKET) return null
  const view = new DataView(data)
  const small = view.getUint8(1)
  const epoch = view.getUint16(2)
  const num = view.getUint32(4)
  switch (view.getUint8(0)) {
    case SNAPSHOT:
      if (data.byteLength < 12) return null
      return { type: 'snapshot', epoch, step: num, ack: view.getUint32(8), hostInput: small, state: data.slice(12) }
    case INPUT:
      if (small > MAX_INPUTS || small > num || data.byteLength !== 8 + small) return null
      return { type: 'input', epoch, lastSeq: num, inputs: new Uint8Array(data, 8) }
    case FINAL:
      if (small > DRAW) return null
      return { type: 'final', epoch, step: num, winner: small === DRAW ? null : (small as Side), state: data.slice(8) }
    default:
      return null
  }
}
