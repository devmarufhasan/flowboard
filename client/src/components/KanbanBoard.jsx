import { useEffect, useMemo, useState } from 'react'
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd'
import { Check, CheckCircle2, ChevronDown, Circle, Clock3, LogOut, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api, getApiError } from '../api'
import TaskModal from './TaskModal'

const COLUMNS = [
  { id: 'TODO', title: 'To Do', icon: Circle },
  { id: 'IN_PROGRESS', title: 'In Progress', icon: Clock3 },
  { id: 'REVIEW', title: 'Review', icon: Search },
  { id: 'DONE', title: 'Done', icon: Check },
]

export default function KanbanBoard({ user, onLogout }) {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [modal, setModal] = useState(null)
  const [openMenu, setOpenMenu] = useState(null)

  useEffect(() => {
    let active = true
    api.get('/tasks')
      .then(({ data }) => { if (active) setTasks(data.tasks) })
      .catch((requestError) => {
        if (!active) return
        if (requestError.response?.status === 401) onLogout()
        else setError(getApiError(requestError))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [onLogout])

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const matchesPriority = priorityFilter === 'ALL' || task.priority === priorityFilter
    const needle = query.trim().toLowerCase()
    const matchesQuery = !needle || `${task.title} ${task.description}`.toLowerCase().includes(needle)
    return matchesPriority && matchesQuery
  }), [tasks, query, priorityFilter])

  const grouped = useMemo(() => Object.fromEntries(COLUMNS.map(({ id }) => [
    id,
    visibleTasks.filter((task) => task.status === id).sort((a, b) => a.position - b.position),
  ])), [visibleTasks])

  const saveTask = async (values) => {
    setSaving(true)
    setError('')
    try {
      if (modal?.task) {
        const { data } = await api.put(`/tasks/${modal.task.id}`, values)
        setTasks((current) => current.map((item) => item.id === data.task.id ? data.task : item))
      } else {
        const { data } = await api.post('/tasks', values)
        setTasks((current) => [...current, data.task])
      }
      setModal(null)
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setSaving(false)
    }
  }

  const deleteTask = async (task) => {
    setOpenMenu(null)
    if (!window.confirm(`Delete “${task.title}”?`)) return
    const previous = tasks
    setTasks((current) => current.filter(({ id }) => id !== task.id))
    try {
      await api.delete(`/tasks/${task.id}`)
    } catch (requestError) {
      setTasks(previous)
      setError(getApiError(requestError))
    }
  }

  const onDragEnd = async ({ source, destination, draggableId }) => {
    if (!destination || (source.droppableId === destination.droppableId && source.index === destination.index)) return
    if (query || priorityFilter !== 'ALL') {
      setError('Clear filters before reordering tasks.')
      return
    }

    const previous = tasks
    const movedId = Number(draggableId)
    const sourceList = grouped[source.droppableId].filter((task) => task.id !== movedId)
    const destinationList = source.droppableId === destination.droppableId
      ? sourceList
      : grouped[destination.droppableId].filter((task) => task.id !== movedId)
    const movedTask = tasks.find((task) => task.id === movedId)
    destinationList.splice(destination.index, 0, { ...movedTask, status: destination.droppableId })

    const updates = new Map()
    sourceList.forEach((task, position) => updates.set(task.id, { ...task, position }))
    destinationList.forEach((task, position) => updates.set(task.id, { ...task, status: destination.droppableId, position }))
    setTasks((current) => current.map((task) => updates.get(task.id) || task))

    try {
      await api.patch(`/tasks/${movedId}/status`, { status: destination.droppableId, position: destination.index })
    } catch (requestError) {
      setTasks(previous)
      setError(getApiError(requestError))
    }
  }

  const initials = user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const completed = tasks.filter((task) => task.status === 'DONE').length

  return (
    <div className="app-shell" onClick={() => openMenu && setOpenMenu(null)}>
      <header className="topbar">
        <div className="app-brand"><span className="brand-mark"><CheckCircle2 size={21} /></span><span>FlowBoard</span></div>
        <div className="profile">
          <span className="avatar">{initials}</span>
          <span className="profile-copy"><strong>{user.name}</strong><small>{user.email}</small></span>
          <button className="icon-button logout-button" onClick={onLogout} title="Log out" aria-label="Log out"><LogOut size={18} /></button>
        </div>
      </header>

      <main className="workspace">
        <section className="workspace-heading">
          <div><span className="eyebrow">MY WORKSPACE</span><h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, {user.name.split(' ')[0]}.</h1><p>Here’s what’s moving forward today.</p></div>
          <button className="primary-button" onClick={() => setModal({ status: 'TODO' })}><Plus size={18} /> Add task</button>
        </section>

        <section className="board-summary">
          <span><strong>{tasks.length}</strong> total tasks</span><span className="summary-dot">•</span><span><strong>{completed}</strong> completed</span>
          <div className="progress-track"><span style={{ width: `${tasks.length ? (completed / tasks.length) * 100 : 0}%` }} /></div>
        </section>

        <section className="board-toolbar">
          <label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks…" aria-label="Search tasks" /></label>
          <label className="filter-field"><span>Priority:</span><select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="ALL">All</option><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></select><ChevronDown size={15} /></label>
        </section>

        {error && <div className="board-error" role="alert"><span>{error}</span><button onClick={() => setError('')}>Dismiss</button></div>}

        {loading ? <div className="board-loading">Loading your tasks…</div> : (
          <DragDropContext onDragEnd={onDragEnd}>
            <section className="kanban-board">
              {COLUMNS.map((column) => {
                const Icon = column.icon
                return (
                  <div className={`kanban-column column-${column.id.toLowerCase()}`} key={column.id}>
                    <header className="column-header"><span><Icon size={16} />{column.title}<b>{grouped[column.id].length}</b></span><button className="icon-button" onClick={() => setModal({ status: column.id })} aria-label={`Add task to ${column.title}`}><Plus size={18} /></button></header>
                    <Droppable droppableId={column.id}>
                      {(provided, snapshot) => (
                        <div className={`task-list ${snapshot.isDraggingOver ? 'dragging-over' : ''}`} ref={provided.innerRef} {...provided.droppableProps}>
                          {grouped[column.id].map((task, index) => (
                            <Draggable key={task.id} draggableId={String(task.id)} index={index} isDragDisabled={Boolean(query) || priorityFilter !== 'ALL'}>
                              {(dragProvided, dragSnapshot) => (
                                <article className={`task-card ${dragSnapshot.isDragging ? 'dragging' : ''}`} ref={dragProvided.innerRef} {...dragProvided.draggableProps} {...dragProvided.dragHandleProps}>
                                  <div className="task-card-top"><span className={`priority priority-${task.priority.toLowerCase()}`}><i />{task.priority.toLowerCase()}</span><div className="task-menu-wrap"><button className="icon-button" onClick={(event) => { event.stopPropagation(); setOpenMenu(openMenu === task.id ? null : task.id) }} aria-label="Task actions"><MoreHorizontal size={18} /></button>{openMenu === task.id && <div className="task-menu" onClick={(event) => event.stopPropagation()}><button onClick={() => { setModal({ task }); setOpenMenu(null) }}><Pencil size={15} /> Edit</button><button className="danger" onClick={() => deleteTask(task)}><Trash2 size={15} /> Delete</button></div>}</div></div>
                                  <h3>{task.title}</h3>
                                  {task.description && <p>{task.description}</p>}
                                  <footer><Clock3 size={14} /><span>{new Date(task.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></footer>
                                </article>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                          {!grouped[column.id].length && <button className="empty-column" onClick={() => setModal({ status: column.id })}><Plus size={18} /> Add a task</button>}
                        </div>
                      )}
                    </Droppable>
                  </div>
                )
              })}
            </section>
          </DragDropContext>
        )}
      </main>
      {modal && <TaskModal task={modal.task} initialStatus={modal.status} onClose={() => setModal(null)} onSave={saveTask} saving={saving} />}
    </div>
  )
}
