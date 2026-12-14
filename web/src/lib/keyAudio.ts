const SOUND_KEY = 'otakmini_sound_enabled'

// C major pentatonic / diatonic frequencies across 20 keys (C4 .. G6)
const KEY_FREQS = [
  261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88,
  523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77,
  1046.5, 1174.66, 1318.51, 1396.91, 1567.98, 1760.0,
]

let sharedCtx: AudioContext | null = null

export function getSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SOUND_KEY) === '1'
  } catch {
    return false
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? '1' : '0')
  } catch {
    // storage blocked
  }
}

export function playKeyTone(keyIndex: number, dissonant = false): void {
  if (!getSoundEnabled() || typeof window === 'undefined') return
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return
  if (!sharedCtx) sharedCtx = new AudioCtx()
  if (sharedCtx.state === 'suspended') void sharedCtx.resume()

  const now = sharedCtx.currentTime
  const freq = KEY_FREQS[Math.max(0, Math.min(KEY_FREQS.length - 1, keyIndex))]
  const osc = sharedCtx.createOscillator()
  const gain = sharedCtx.createGain()
  osc.type = dissonant ? 'triangle' : 'sine'
  osc.frequency.setValueAtTime(dissonant ? freq * 1.03 : freq, now)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
  osc.connect(gain)
  gain.connect(sharedCtx.destination)
  osc.start(now)
  osc.stop(now + 0.24)
}
