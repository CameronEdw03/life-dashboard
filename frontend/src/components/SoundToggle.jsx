import { useState } from 'react'
import { isSoundOn, playDing, setSoundOn } from '../lib/sound'
import { iconBtnSm } from '../lib/ui'
import { VolumeIcon, VolumeOffIcon } from './icons'

// Turns the reminder ding on/off. Turning it on plays the ding so you know what to listen for.
export default function SoundToggle() {
  const [on, setOn] = useState(isSoundOn)

  function toggle() {
    const next = !on
    setSoundOn(next)
    setOn(next)
    if (next) playDing({ force: true })
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? 'Reminder sound on' : 'Reminder sound off'}
      title={on ? 'Reminder sound on (click to mute)' : 'Reminder sound off (click to turn on)'}
      className={iconBtnSm}
    >
      {on ? <VolumeIcon /> : <VolumeOffIcon />}
    </button>
  )
}
