// Kanban board helpers for tasks and projects. These mirror what the API does on a move, so the board can
// update the moment a card is dropped and then be replaced by the server's answer.

const byPosition = (a, b) => a.position - b.position || a.id - b.id

// The tasks in one column, top to bottom
export const columnOf = (tasks, status) => tasks.filter((t) => t.status === status).sort(byPosition)

// Move a task to `status` at `index` (counted without the moving task; past the end = last),
// then renumber the affected columns 0..n-1. Returns a new array; the input isn't changed.
export function applyMove(tasks, taskId, status, index) {
  const task = tasks.find((t) => t.id === taskId)
  if (!task) return tasks

  const others = tasks.filter((t) => t.id !== taskId)
  const target = columnOf(others, status)
  const moved = { ...task, status }
  if ('completed_at' in task && status !== task.status) {
    moved.completed_at = status === 'done' ? new Date().toISOString() : null
  }
  target.splice(Math.min(Math.max(index, 0), target.length), 0, moved)

  const updated = new Map(target.map((t, position) => [t.id, { ...t, position }]))
  if (task.status !== status) {
    columnOf(others, task.status).forEach((t, position) => updated.set(t.id, { ...t, position }))
  }
  return [...others.filter((t) => !updated.has(t.id)), ...updated.values()]
}

// Where a card currently sits, counted the same way applyMove counts (used to skip no-op drops)
export function indexInColumn(tasks, task) {
  return columnOf(tasks, task.status).findIndex((t) => t.id === task.id)
}
