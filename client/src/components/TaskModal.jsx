import { useEffect, useState } from 'react'
import { LoaderCircle, X } from 'lucide-react'

const emptyTask = { title: '', description: '', priority: 'MEDIUM', status: 'TODO' }

export default function TaskModal({ task, initialStatus, onClose, onSave, saving }) {
  const [form, setForm] = useState(() => task
    ? { ...task }
    : { ...emptyTask, status: initialStatus || 'TODO' })

  useEffect(() => {
    const closeOnEscape = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const update = ({ target: { name, value } }) => setForm((current) => ({ ...current, [name]: value }))

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="task-modal" onSubmit={(event) => { event.preventDefault(); onSave(form) }}>
        <header>
          <div><span className="eyebrow">{task ? 'EDIT TASK' : 'NEW TASK'}</span><h2>{task ? 'Update task' : 'What needs doing?'}</h2></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </header>
        <label>Title
          <input name="title" value={form.title} onChange={update} maxLength="150" placeholder="e.g. Prepare product brief" autoFocus required />
        </label>
        <label>Description
          <textarea name="description" value={form.description} onChange={update} maxLength="5000" rows="5" placeholder="Add context, details, or next steps…" />
        </label>
        <div className="form-row">
          <label>Priority
            <select name="priority" value={form.priority} onChange={update}>
              <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
            </select>
          </label>
          {!task && <label>Status
            <select name="status" value={form.status} onChange={update}>
              <option value="TODO">To Do</option><option value="IN_PROGRESS">In Progress</option><option value="REVIEW">Review</option><option value="DONE">Done</option>
            </select>
          </label>}
        </div>
        <footer>
          <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
          <button className="primary-button" disabled={saving}>{saving ? <LoaderCircle className="spin" size={18} /> : (task ? 'Save changes' : 'Create task')}</button>
        </footer>
      </form>
    </div>
  )
}
