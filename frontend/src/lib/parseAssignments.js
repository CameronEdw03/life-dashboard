// Turns pasted text (one assignment per line) into draft assignments:
//
//   "Problem set 4 — Jan 20"            -> { title: 'Problem set 4', due: Jan 20 11:59 PM, category: 'homework' }
//   "Midterm exam: Fri, Feb 14 at 10am" -> { title: 'Midterm exam', due: Feb 14 10:00 AM, category: 'exam' }
//   "Read chapter 5"                    -> { title: 'Read chapter 5', due: null, category: 'reading' }
//
// Dates: 2027-01-20, 1/20, 1/20/27, Jan 20, January 20th, 20 Jan (with an optional weekday and year).
// Numeric dates are read US-style (month first). Without a year, the next upcoming occurrence is used
// (looking back up to 60 days, so a just-passed date in a semester isn't pushed a year ahead).
// Without a time, 11:59 PM.

const MONTH_NAMES = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const WEEKDAY = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+)?'
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const monthIndex = (name) => MONTHS.indexOf(name.slice(0, 3).toLowerCase())

const DATE_PATTERNS = [
  // 2027-01-20
  { re: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, read: (m) => ({ year: +m[1], month: +m[2] - 1, day: +m[3] }) },
  // (Fri,) Jan 20(th)(, 2027)
  {
    re: new RegExp(`\\b${WEEKDAY}(${MONTH_NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'i'),
    read: (m) => ({ month: monthIndex(m[1]), day: +m[2], year: m[3] ? +m[3] : null }),
  },
  // 20(th) Jan(uary)( 2027)
  {
    re: new RegExp(`\\b${WEEKDAY}(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAMES})\\.?(?:,?\\s+(\\d{4}))?\\b`, 'i'),
    read: (m) => ({ month: monthIndex(m[2]), day: +m[1], year: m[3] ? +m[3] : null }),
  },
  // (Fri) 1/20 or 1/20/27 or 1/20/2027
  {
    re: new RegExp(`\\b${WEEKDAY}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?\\b`, 'i'),
    read: (m) => ({ month: +m[1] - 1, day: +m[2], year: m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null }),
  },
]

// 10am, 10:30 pm, 5 p.m., 17:00 - optionally after "at" or "@"
const TIME_12 = /(?:\b(?:at)\s+|@\s*)?\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?(?![a-z])/i
const TIME_24 = /(?:\b(?:at)\s+|@\s*)?\b([01]?\d|2[0-3]):([0-5]\d)\b/

const CATEGORY_RULES = [
  [/\b(midterm|final|exam|test)s?\b/i, 'exam'],
  [/\bquiz(zes)?\b/i, 'quiz'],
  [/\b(project|essay|paper|presentation|proposal)s?\b/i, 'project'],
  [/\b(read|reading|chapters?|ch\.)/i, 'reading'],
  [/\b(hw|homework|problem sets?|psets?|ps\s?\d+|assignment|exercises?|worksheet|lab)\b/i, 'homework'],
]

export function guessCategory(title) {
  return CATEGORY_RULES.find(([re]) => re.test(title))?.[1] ?? 'other'
}

function validDate(year, month, day) {
  const d = new Date(year, month, day)
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day
}

function findDate(text, now) {
  for (const { re, read } of DATE_PATTERNS) {
    const m = text.match(re)
    if (!m) continue
    let { year, month, day } = read(m)
    if (month < 0 || month > 11) continue
    if (year == null) {
      year = now.getFullYear()
      const cutoff = new Date(now)
      cutoff.setDate(cutoff.getDate() - 60)
      if (new Date(year, month, day) < cutoff) year += 1
    }
    if (!validDate(year, month, day)) continue
    return { year, month, day, index: m.index, length: m[0].length }
  }
  return null
}

function findTime(text) {
  let m = text.match(TIME_12)
  if (m) {
    let hours = +m[1] % 12
    if (m[3].toLowerCase() === 'p') hours += 12
    const minutes = m[2] ? +m[2] : 0
    if (+m[1] >= 1 && +m[1] <= 12 && minutes < 60) return { hours, minutes, index: m.index, length: m[0].length }
  }
  m = text.match(TIME_24)
  if (m) return { hours: +m[1], minutes: +m[2], index: m.index, length: m[0].length }
  return null
}

const cut = (text, { index, length }) => `${text.slice(0, index)} ${text.slice(index + length)}`

function cleanTitle(text) {
  let s = text
    .replace(/^\s*(?:[-*•–—]+|\d+[.)])\s+/, '') // bullets and "1." numbering
    // brackets left empty (or holding only "due"/"by"...) once the date is taken out
    .replace(/[([]\s*(?:due(?:\s+(?:on|by|at))?|by|on|at)?\s*[,;]?\s*[)\]]/gi, ' ')
  // connector words left dangling where the date was: "due", "due on", "by", "on", "at"
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/\b(?:due(?:\s+(?:on|by|at))?|by|on|at)\b[\s\-–—:,|.]*$/i, '')
      .replace(/^[\s\-–—:,|.]*\b(?:due(?:\s+(?:on|by|at))?)\b/i, '')
      .replace(/^[\s\-–—:,|.(]+|[\s\-–—:,|(]+$/g, '')
  }
  return s.replace(/\s{2,}/g, ' ').trim()
}

export function parseLine(line, now = new Date()) {
  let rest = line
  const date = findDate(rest, now)
  if (date) rest = cut(rest, date)
  const time = date ? findTime(rest) : null
  if (time) rest = cut(rest, time)

  const title = cleanTitle(rest)
  const due = date ? new Date(date.year, date.month, date.day, time?.hours ?? 23, time?.minutes ?? 59) : null
  return { title, due, category: guessCategory(title) }
}

export function parseAssignments(text, now = new Date()) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({ line, ...parseLine(line, now) }))
    .filter((item) => item.title || item.due)
}
