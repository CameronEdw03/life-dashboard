import { describe, expect, it } from 'vitest'
import { applyMove, columnOf, indexInColumn } from './board'

const task = (id, status, position, extra = {}) => ({ id, status, position, completed_at: null, ...extra })

// {status: [ids top to bottom]} - easy to compare
const layout = (tasks) => ({
  todo: columnOf(tasks, 'todo').map((t) => t.id),
  in_progress: columnOf(tasks, 'in_progress').map((t) => t.id),
  done: columnOf(tasks, 'done').map((t) => t.id),
})

const positions = (tasks, status) => columnOf(tasks, status).map((t) => t.position)

const board = [task(1, 'todo', 0), task(2, 'todo', 1), task(3, 'todo', 2), task(4, 'in_progress', 0)]

describe('columnOf', () => {
  it('sorts by position, then id for ties', () => {
    const tied = [task(9, 'todo', 1), task(5, 'todo', 1), task(7, 'todo', 0)]
    expect(columnOf(tied, 'todo').map((t) => t.id)).toEqual([7, 5, 9])
  })
})

describe('applyMove', () => {
  it('moves a card to another column at an index and closes the gap it left', () => {
    const next = applyMove(board, 1, 'in_progress', 0)
    expect(layout(next)).toEqual({ todo: [2, 3], in_progress: [1, 4], done: [] })
    expect(positions(next, 'todo')).toEqual([0, 1])
    expect(positions(next, 'in_progress')).toEqual([0, 1])
  })

  it('reorders within a column (index counted without the moving card)', () => {
    expect(layout(applyMove(board, 1, 'todo', 2)).todo).toEqual([2, 3, 1])
    expect(layout(applyMove(board, 3, 'todo', 0)).todo).toEqual([3, 1, 2])
    expect(layout(applyMove(board, 2, 'todo', 1)).todo).toEqual([1, 2, 3])
  })

  it('puts the card last when the index is past the end', () => {
    expect(layout(applyMove(board, 1, 'in_progress', 99)).in_progress).toEqual([4, 1])
    expect(layout(applyMove(board, 1, 'done', Number.MAX_SAFE_INTEGER)).done).toEqual([1])
  })

  it('sets completed_at entering Done and clears it leaving Done', () => {
    const done = applyMove(board, 1, 'done', 0)
    expect(done.find((t) => t.id === 1).completed_at).not.toBeNull()
    const reopened = applyMove(done, 1, 'todo', 0)
    expect(reopened.find((t) => t.id === 1).completed_at).toBeNull()
  })

  it('keeps completed_at when reordering inside Done', () => {
    const start = [task(1, 'done', 0, { completed_at: '2027-01-01T00:00:00Z' }), task(2, 'done', 1)]
    expect(applyMove(start, 1, 'done', 1).find((t) => t.id === 1).completed_at).toBe('2027-01-01T00:00:00Z')
  })

  it('does not change the input, and ignores unknown ids', () => {
    const copy = structuredClone(board)
    applyMove(board, 1, 'done', 0)
    expect(board).toEqual(copy)
    expect(applyMove(board, 999, 'done', 0)).toBe(board)
  })

  it('keeps every task exactly once', () => {
    const next = applyMove(board, 4, 'todo', 1)
    expect(next.map((t) => t.id).sort()).toEqual([1, 2, 3, 4])
  })
})

describe('indexInColumn', () => {
  it('finds where a card sits in its column', () => {
    expect(indexInColumn(board, board[2])).toBe(2)
    expect(indexInColumn(board, board[3])).toBe(0)
  })

  it('leaves items without completed_at (projects) alone', () => {
    const projects = [{ id: 1, status: 'todo', position: 0 }]
    expect(applyMove(projects, 1, 'done', 0)[0]).toEqual({ id: 1, status: 'done', position: 0 })
  })
})
