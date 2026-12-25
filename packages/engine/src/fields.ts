/** Helpers for a game's encode and decode: each field with its size on the wire and the range it may have. */
type Kind = 'f32' | 'u8' | 'u16' | 'u32'
export type Field<T> = readonly [key: keyof T & string, kind: Kind, min: number, max: number]

const BYTES: Record<Kind, number> = { f32: 4, u8: 1, u16: 2, u32: 4 }
export const sizeOf = <T>(fields: readonly Field<T>[]) => fields.reduce((n, f) => n + BYTES[f[1]], 0)

/** Returns where the next object starts. */
export function writeFields<T>(view: DataView, at: number, obj: T, fields: readonly Field<T>[]): number {
  for (const [key, kind] of fields) {
    const v = obj[key] as number
    if (kind === 'f32') view.setFloat32(at, v)
    else if (kind === 'u8') view.setUint8(at, v)
    else if (kind === 'u16') view.setUint16(at, v)
    else view.setUint32(at, v)
    at += BYTES[kind]
  }
  return at
}

/** Throws on anything out of range. */
export function readFields<T>(view: DataView, at: number, obj: T, fields: readonly Field<T>[]): number {
  for (const [key, kind, min, max] of fields) {
    const v = kind === 'f32' ? view.getFloat32(at)
      : kind === 'u8' ? view.getUint8(at)
      : kind === 'u16' ? view.getUint16(at)
      : view.getUint32(at)
    // Written so that NaN fails too.
    if (!(v >= min && v <= max)) throw new Error(`bad ${key}`)
    obj[key] = v as T[keyof T & string]
    at += BYTES[kind]
  }
  return at
}

export const floatsOf = <T>(fields: readonly Field<T>[]) => fields.filter((f) => f[1] === 'f32')

/** Clamps and rounds to Float32. Done after every step, a decoded snapshot is bit-identical to the
 *  host's state and replaying from it cannot drift. */
export function settle<T>(obj: T, floats: readonly Field<T>[]): void {
  for (let i = 0; i < floats.length; i++) {
    const f = floats[i]!
    const v = obj[f[0]] as number
    obj[f[0]] = Math.fround(v < f[2] ? f[2] : v > f[3] ? f[3] : v) as T[keyof T & string]
  }
}
