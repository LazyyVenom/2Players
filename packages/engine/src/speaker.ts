/** Sounds made on the spot from tones and noise, so there are no audio files to download. */
export interface Speaker {
  /** A note sliding from one pitch to another, in hertz. */
  tone(o: { from: number; to?: number; ms: number; gain: number; wave?: OscillatorType; pan?: number; at?: number }): void
  /**
   * A sound that goes on, such as an engine. Call it for every picture with the same key; it fades
   * out by itself soon after the last call. A pitch above the cut comes out duller.
   */
  drone(key: string, o: { wave: OscillatorType | 'noise'; pitch: number; cut: number; gain: number; pan?: number }): void
  /** A burst of noise around one pitch. A longer rise makes it swell instead of snap. */
  noise(o: { pitch: number; to?: number; q?: number; ms: number; gain: number; rise?: number; pan?: number; at?: number }): void
}

interface Drone { at: number; pitch: AudioParam | null; cut: AudioParam; gain: AudioParam; pan?: AudioParam }

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const

class WebSpeaker implements Speaker {
  private ctx: AudioContext | null = null
  private out: AudioNode | null = null
  private hiss: AudioBuffer | null = null
  private quiet = false
  private drones = new Map<string, Drone>()

  /** Browsers allow sound only after a tap or a key, and phones silence it again after a call. */
  attach(): () => void {
    const wake = () => {
      if (this.quiet) return
      if (!this.ctx) this.open()
      if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    }
    for (const g of GESTURES) window.addEventListener(g, wake, { capture: true, passive: true })
    if (navigator.userActivation?.hasBeenActive) wake()
    return () => {
      for (const g of GESTURES) window.removeEventListener(g, wake, { capture: true })
      this.ctx?.suspend().catch(() => {})
    }
  }

  set muted(muted: boolean) {
    this.quiet = muted
    if (muted) this.ctx?.suspend().catch(() => {})
    // The tap that turned the sound on is itself enough to start it.
    else if (!this.ctx && navigator.userActivation?.isActive) this.open()
    else this.ctx?.resume().catch(() => {})
  }

  tone({ from, to = from, ms, gain, wave = 'sine', pan = 0, at = 0 }: Parameters<Speaker['tone']>[0]) {
    const ctx = this.ready()
    if (!ctx) return
    const start = ctx.currentTime + at / 1000
    const end = start + ms / 1000
    const osc = ctx.createOscillator()
    osc.type = wave
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, end)
    this.play(ctx, osc, osc, start, end, gain, 0.004, pan)
  }

  noise({ pitch, to = pitch, q = 1, ms, gain, rise = 2, pan = 0, at = 0 }: Parameters<Speaker['noise']>[0]) {
    const ctx = this.ready()
    if (!ctx) return
    const start = ctx.currentTime + at / 1000
    const end = start + ms / 1000
    const source = ctx.createBufferSource()
    source.buffer = this.hiss
    source.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = q
    band.frequency.setValueAtTime(pitch, start)
    band.frequency.exponentialRampToValueAtTime(to, end)
    source.connect(band)
    this.play(ctx, source, band, start, end, gain, rise / 1000, pan)
  }

  drone(key: string, { wave, pitch, cut, gain, pan = 0 }: Parameters<Speaker['drone']>[1]) {
    const ctx = this.ready()
    if (!ctx) return
    const d = this.drones.get(key) ?? this.startDrone(ctx, key, wave)
    const now = ctx.currentTime
    if (now - d.at < 0.03) return // more often than this cannot be heard
    d.at = now
    if (d.pitch) d.pitch.setTargetAtTime(pitch, now, 0.03)
    d.cut.setTargetAtTime(cut, now, 0.04)
    d.pan?.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.05)
    d.gain.cancelScheduledValues(now)
    d.gain.setTargetAtTime(gain, now, 0.04)
    d.gain.setTargetAtTime(0, now + 0.15, 0.05)
  }

  private startDrone(ctx: AudioContext, key: string, wave: OscillatorType | 'noise'): Drone {
    const source = wave === 'noise' ? ctx.createBufferSource() : ctx.createOscillator()
    if ('buffer' in source) {
      source.buffer = this.hiss
      source.loop = true
    } else source.type = wave as OscillatorType
    const low = ctx.createBiquadFilter()
    low.type = wave === 'noise' ? 'bandpass' : 'lowpass'
    const volume = ctx.createGain()
    volume.gain.value = 0
    const side = ctx.createStereoPanner?.()
    source.connect(low).connect(volume)
    if (side) volume.connect(side).connect(this.out!)
    else volume.connect(this.out!)
    source.start()
    const drone: Drone = { at: -1, pitch: 'frequency' in source ? source.frequency : null, cut: low.frequency, gain: volume.gain, pan: side?.pan }
    this.drones.set(key, drone)
    return drone
  }

  /** Nothing is queued while sound is off, or it would all come out at once later. */
  private ready() {
    return !this.quiet && this.ctx?.state === 'running' ? this.ctx : null
  }

  private play(
    ctx: AudioContext, source: AudioScheduledSourceNode, last: AudioNode,
    start: number, end: number, gain: number, rise: number, pan: number,
  ) {
    const volume = ctx.createGain()
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + rise)
    volume.gain.exponentialRampToValueAtTime(0.0001, end)
    last.connect(volume)
    if (ctx.createStereoPanner) {
      const side = ctx.createStereoPanner()
      side.pan.value = Math.max(-1, Math.min(1, pan))
      volume.connect(side).connect(this.out!)
    } else volume.connect(this.out!)
    source.start(start)
    source.stop(end + 0.02)
  }

  private open() {
    if (typeof AudioContext === 'undefined') return
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    // Keeps a goal, a whistle and a slap at the same moment from distorting.
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -14
    limit.ratio.value = 12
    limit.connect(ctx.destination)
    const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.ctx = ctx
    this.out = limit
    this.hiss = hiss
  }
}

export const speaker = new WebSpeaker()
