import { useState } from 'react'
import { ArrowRight, CheckCircle2, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { api, getApiError } from '../api'

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const update = ({ target: { name, value } }) => setForm((current) => ({ ...current, [name]: value }))

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = mode === 'login' ? '/login' : '/register'
      const payload = mode === 'login'
        ? { email: form.email, password: form.password }
        : form
      const { data } = await api.post(endpoint, payload)
      onAuthenticated(data.user)
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }

  const switchMode = () => {
    setMode((current) => current === 'login' ? 'register' : 'login')
    setError('')
  }

  return (
    <main className="auth-layout">
      <section className="auth-story">
        <div className="auth-brand"><span className="brand-mark"><CheckCircle2 size={22} /></span> FlowBoard</div>
        <div className="story-copy">
          <span className="eyebrow">WORK SMARTER, TOGETHER</span>
          <h1>Turn your plans into <em>progress.</em></h1>
          <p>A calm, focused space to organize work, move ideas forward, and finish what matters.</p>
          <div className="mini-board" aria-hidden="true">
            <div><span>TO DO</span><i></i><i></i></div>
            <div><span>IN PROGRESS</span><i></i><i></i></div>
            <div><span>DONE</span><i></i></div>
          </div>
        </div>
        <p className="story-footer">Simple enough for today. Powerful enough for what’s next.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'START ORGANIZING'}</span>
          <h2>{mode === 'login' ? 'Sign in to FlowBoard' : 'Create your account'}</h2>
          <p>{mode === 'login' ? 'Pick up right where you left off.' : 'Your next clear, productive week starts here.'}</p>

          <form onSubmit={submit}>
            {mode === 'register' && (
              <label>Full name
                <input name="name" value={form.name} onChange={update} minLength="2" maxLength="100" placeholder="Alex Morgan" autoComplete="name" required />
              </label>
            )}
            <label>Email address
              <input name="email" type="email" value={form.email} onChange={update} placeholder="you@example.com" autoComplete="email" required />
            </label>
            <label>Password
              <span className="password-field">
                <input name="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={update} minLength="8" maxLength="72" placeholder="At least 8 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
                <button type="button" className="icon-button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-button auth-submit" disabled={loading}>
              {loading ? <LoaderCircle className="spin" size={18} /> : <>{mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={18} /></>}
            </button>
          </form>
          <p className="auth-switch">
            {mode === 'login' ? 'New to FlowBoard?' : 'Already have an account?'}{' '}
            <button type="button" onClick={switchMode}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button>
          </p>
        </div>
      </section>
    </main>
  )
}
