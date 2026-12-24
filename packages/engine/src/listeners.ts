export class Listeners<T> {
  private fns = new Set<(value: T) => void>()
  get size() { return this.fns.size }
  add(fn: (value: T) => void): () => void {
    this.fns.add(fn)
    return () => { this.fns.delete(fn) }
  }
  emit(value: T) { for (const fn of [...this.fns]) fn(value) }
  clear() { this.fns.clear() }
}
