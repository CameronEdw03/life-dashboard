import { describe, expect, it } from 'vitest'
import { guessCategory, parseAssignments, parseLine } from './parseAssignments'

// A fixed "now" so results don't depend on when the tests run: Dec 17, 2026, 3 PM local time
const NOW = new Date(2026, 11, 17, 15, 0)

const at = (y, m, d, h = 23, min = 59) => new Date(y, m - 1, d, h, min)
const parse = (line) => parseLine(line, NOW)

describe('dates', () => {
  it.each([
    ['Problem set 4 — Jan 20', at(2027, 1, 20)],
    ['Problem set 4 - January 20th', at(2027, 1, 20)],
    ['Problem set 4, due Fri, Jan 22', at(2027, 1, 22)],
    ['Problem set 4 1/20', at(2027, 1, 20)],
    ['Problem set 4 1/20/27', at(2027, 1, 20)],
    ['Problem set 4 1/20/2028', at(2028, 1, 20)],
    ['Problem set 4 2027-03-05', at(2027, 3, 5)],
    ['Problem set 4 20 Jan', at(2027, 1, 20)],
    ['Problem set 4 Jan 20, 2028', at(2028, 1, 20)],
  ])('%s', (line, expected) => {
    expect(parse(line).due).toEqual(expected)
    expect(parse(line).title).toBe('Problem set 4')
  })

  it('uses this year for dates still ahead', () => {
    expect(parse('Final exam Dec 21').due).toEqual(at(2026, 12, 21))
  })

  it('keeps a recently passed date in this year instead of jumping a year ahead', () => {
    expect(parse('Essay Dec 1').due).toEqual(at(2026, 12, 1))
  })

  it('moves a long-past month to next year', () => {
    expect(parse('Essay Sep 10').due).toEqual(at(2027, 9, 10))
  })

  it('rejects impossible dates', () => {
    expect(parse('Lab 2/30').due).toBeNull()
  })

  it('leaves the date empty when there is none', () => {
    expect(parse('Read chapter 5')).toEqual({ title: 'Read chapter 5', due: null, category: 'reading' })
  })
})

describe('times', () => {
  it.each([
    ['Midterm exam: Fri, Feb 12 at 10am', at(2027, 2, 12, 10, 0)],
    ['Midterm exam Feb 12 @ 2:30 pm', at(2027, 2, 12, 14, 30)],
    ['Midterm exam Feb 12 5 p.m.', at(2027, 2, 12, 17, 0)],
    ['Midterm exam Feb 12 12am', at(2027, 2, 12, 0, 0)],
    ['Midterm exam Feb 12 12pm', at(2027, 2, 12, 12, 0)],
    ['Midterm exam Feb 12 17:45', at(2027, 2, 12, 17, 45)],
  ])('%s', (line, expected) => {
    expect(parse(line).due).toEqual(expected)
    expect(parse(line).title).toBe('Midterm exam')
  })

  it('defaults to 11:59 PM', () => {
    expect(parse('Quiz 3 Feb 2').due).toEqual(at(2027, 2, 2, 23, 59))
  })
})

describe('titles', () => {
  it.each([
    ['- Problem set 4 (due Jan 20)', 'Problem set 4'],
    ['• Quiz 2: Jan 22', 'Quiz 2'],
    ['3. Lab report due by Jan 25', 'Lab report'],
    ['Jan 20: Read chapter 4', 'Read chapter 4'],
    ['1/27 - Essay draft', 'Essay draft'],
    ['Project 2: Hash map — due Feb 3 at 11pm', 'Project 2: Hash map'],
  ])('%s -> %s', (line, title) => {
    expect(parse(line).title).toBe(title)
  })
})

describe('categories', () => {
  it.each([
    ['Midterm', 'exam'],
    ['Final exam', 'exam'],
    ['Quiz 3', 'quiz'],
    ['Research paper', 'project'],
    ['Group presentation', 'project'],
    ['Read ch. 4', 'reading'],
    ['Chapter 7 notes', 'reading'],
    ['HW 5', 'homework'],
    ['Problem set 2', 'homework'],
    ['PS3', 'homework'],
    ['Lab 4', 'homework'],
    ['Office hours', 'other'],
  ])('%s -> %s', (title, category) => {
    expect(guessCategory(title)).toBe(category)
  })
})

describe('parseAssignments', () => {
  it('splits lines and skips blank ones', () => {
    const items = parseAssignments('HW 1 — Jan 12\n\n  \nQuiz 1 — Jan 15\r\nRead ch. 2', NOW)
    expect(items.map((i) => i.title)).toEqual(['HW 1', 'Quiz 1', 'Read ch. 2'])
    expect(items.map((i) => i.category)).toEqual(['homework', 'quiz', 'reading'])
    expect(items[2].due).toBeNull()
  })

  it('keeps the original line for reference', () => {
    expect(parseAssignments('HW 1 — Jan 12', NOW)[0].line).toBe('HW 1 — Jan 12')
  })
})
