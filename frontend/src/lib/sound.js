// The reminder "ding", made with the Web Audio API (no audio file to ship).
//
// Browsers block sound until the user has interacted with the page, so the audio engine is
// created on the first click/keypress. A reminder that fires before that still pops up, silently.

const SOUND_KEY = 'reminderSound'
let ctx = null

function unlock() {
  if (!ctx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (AudioContext) ctx = new AudioContext()
  }
  if (ctx?.state === 'suspended') ctx.resume()
}
for (const event of ['pointerdown', 'keydown']) window.addEventListener(event, unlock, { capture: true })

export const isSoundOn = () => localStorage.getItem(SOUND_KEY) !== 'off'
export const setSoundOn = (on) => localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')

// A soft two-note chime: each note is a sine wave with a quick attack and a long fade,
// plus a quiet overtone an octave up so it sounds like a bell rather than a beep
function note(frequency, start, duration) {
  for (const [multiple, level] of [[1, 0.22], [2, 0.05]]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequency * multiple
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(level, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.05)
  }
}

export function playDing({ force = false } = {}) {
  if (!force && !isSoundOn()) return
  if (!ctx || ctx.state !== 'running') return // not unlocked yet
  const now = ctx.currentTime
  note(880, now, 0.9) // A5
  note(1318.5, now + 0.13, 1.1) // E6
}
