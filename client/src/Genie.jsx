import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowUp, Check, CircleUserRound, Clock3, LoaderCircle, MessageSquare, PackageCheck, Plus, ShieldCheck, ShoppingBag, Sparkles, Sun, Moon, Truck, Utensils, X } from 'lucide-react'

const api = (import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:3001`).replace(/\/+$/, '')
const starter = 'Hi, I’m Genie. Tell me what you’re craving, and I’ll help find something that fits your preferences.'
const orderStages = ['placed', 'accepted', 'preparing', 'out_for_delivery', 'delivered']

function putOrderFirst(current, order) {
  return [order, ...current.filter(item => item.id !== order.id)]
}

export default function Genie() {
  const [token, setToken] = useState(() => localStorage.getItem('twiggy-token') || '')
  const [diet, setDiet] = useState('veg')
  const [city, setCity] = useState('Bengaluru')
  const [address, setAddress] = useState('')
  const [allergens, setAllergens] = useState('')
  const [budget, setBudget] = useState('1000')
  const [authMode, setAuthMode] = useState('register')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [messages, setMessages] = useState([{ role: 'assistant', content: starter }])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [dark, setDark] = useState(false)
  const [tools, setTools] = useState([])
  const [cart, setCart] = useState(null)
  const [pending, setPending] = useState(null)
  const [highValuePending, setHighValuePending] = useState(null)
  const [orders, setOrders] = useState([])
  const [error, setError] = useState('')
  const scrollRef = useRef(null)
  const sessionEpochRef = useRef(0)
  const chatAbortRef = useRef(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, tools, busy])

  useEffect(() => {
    setCart(null)
    if (!token) return undefined
    const controller = new AbortController()
    async function loadCart() {
      try {
        const response = await fetch(`${api}/api/cart`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
        if (!response.ok) return
        const payload = await response.json()
        if (!controller.signal.aborted) setCart(payload.cart || null)
      } catch (cause) { if (cause.name !== 'AbortError') console.error('Could not load cart:', cause) }
    }
    void loadCart()
    return () => controller.abort()
  }, [token])

  useEffect(() => {
    if (!token) { setOrders([]); return undefined }
    const controller = new AbortController()
    async function loadOrders() {
      try {
        const response = await fetch(`${api}/api/orders`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
        if (!response.ok) return
        const payload = await response.json()
        if (!controller.signal.aborted) setOrders(payload.orders || [])
      } catch (cause) { if (cause.name !== 'AbortError') console.error('Could not load order history:', cause) }
    }
    void loadOrders()
    return () => controller.abort()
  }, [token])

  useEffect(() => {
    if (!token) return undefined
    const controller = new AbortController()
    async function loadProfile() {
      try {
        const response = await fetch(`${api}/api/auth/me`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
        if (!response.ok) return
        const payload = await response.json()
        const user = payload.user
        if (controller.signal.aborted || !user) return
        setName(user.name || '')
        setEmail(user.email || '')
        setDiet(user.diet || 'veg')
        setCity(user.city || 'Bengaluru')
        setAddress(user.address || '')
        setBudget(String(user.budget ?? 1000))
        setAllergens((user.allergens || []).join(', '))
      } catch (cause) { if (cause.name !== 'AbortError') console.error('Could not load profile:', cause) }
    }
    void loadProfile()
    return () => controller.abort()
  }, [token])

  const activeOrderIds = orders.filter(item => !['delivered', 'cancelled'].includes(item.status)).map(item => item.id).join(',')
  useEffect(() => {
    if (!token || !activeOrderIds) return undefined
    const controllers = activeOrderIds.split(',').map(orderId => {
      const controller = new AbortController()
      async function followOrder() {
        try {
          const response = await fetch(`${api}/api/orders/${orderId}/stream`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
          if (!response.ok) return
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          while (!controller.signal.aborted) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const blocks = buffer.split(/\r?\n\r?\n/)
            buffer = blocks.pop() || ''
            for (const block of blocks) {
              if (!/^event: status$/m.test(block)) continue
              const data = block.match(/^data: (.+)$/m)?.[1]
              if (!data) continue
              const update = JSON.parse(data)
              setOrders(current => current.map(item => item.id === orderId ? { ...item, status: update.status } : item))
            }
          }
        } catch (cause) { if (cause.name !== 'AbortError') console.error('Order tracking stream failed:', cause) }
      }
      void followOrder()
      return controller
    })
    return () => controllers.forEach(controller => controller.abort())
  }, [activeOrderIds, token])

 
async function startSession(event) {
  event.preventDefault()
  setError('')

  try {
    let route
    let body

    if (authMode === 'login') {
      route = '/api/auth/login'

      body = {
        email: email.trim(),
        password
      }
    } else if (authMode === 'eval') {
      route = '/api/eval/token'

      body = {
        diet,
        allergens: allergens
          .split(',')
          .map(item => item.trim())
          .filter(Boolean),
        city: city.trim(),
        budget: Number(budget),
        ...(address.trim() ? { address: address.trim() } : {})
      }
    } else {
      route = '/api/auth/register'

      body = {
        name: name.trim(),
        email: email.trim(),
        password,
        diet,
        city: city.trim(),
        address: address.trim(),
        budget: Number(budget),
        allergens: allergens
          .split(',')
          .map(item => item.trim())
          .filter(Boolean)
      }
    }

    const response = await fetch(`${api}${route}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    })

    const payload = await response.json()

    if (!response.ok) {
      throw new Error(
        payload.error || 'Could not start your session.'
      )
    }

    if (!payload.token) {
      throw new Error('The server did not return an authentication token.')
    }

    sessionEpochRef.current += 1

    localStorage.setItem('twiggy-token', payload.token)

    setToken(payload.token)
    setPassword('')
    setError('')

  } catch (cause) {
    console.error('Authentication error:', cause)

    setError(
      cause.message ||
      'Could not reach the Twiggy API on port 3001.'
    )
  }
}


  function clearUserSession() {
    sessionEpochRef.current += 1
    chatAbortRef.current?.abort()
    chatAbortRef.current = null
    localStorage.removeItem('twiggy-token')
    setToken('')
    setName('')
    setEmail('')
    setPassword('')
    setDiet('veg')
    setCity('Bengaluru')
    setAddress('')
    setAllergens('')
    setBudget('1000')
    setAuthMode('register')
    setMessages([{ role: 'assistant', content: starter }])
    setDraft('')
    setBusy(false)
    setTools([])
    setCart(null)
    setPending(null)
    setHighValuePending(null)
    setOrders([])
    setError('')
    setProfileOpen(false)
  }

  async function saveProfile(event) {
    event.preventDefault()
    setError('')
    try {
      const response = await fetch(`${api}/api/auth/me`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ...(name.trim() ? { name: name.trim() } : {}), city, address, diet, budget: Number(budget), allergens: allergens.split(',').map(item => item.trim()).filter(Boolean) }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not save profile.')
      setProfileOpen(false)
    } catch (cause) { setError(cause.message || 'Could not save profile.') }
  }

  async function send(message = draft, approval = null) {
    const text = message.trim()
    if (!text || busy || !token) return
    const prior = messages.filter(item => item.role === 'user' || item.role === 'assistant').slice(-18)
    const next = [...messages, { role: 'user', content: text }]
    setMessages(next)
    setDraft('')
    setTools([])
    setError('')
    setBusy(true)
    const requestEpoch = sessionEpochRef.current
    const abortController = new AbortController()
    chatAbortRef.current?.abort()
    chatAbortRef.current = abortController
    let assistantText = ''
    setMessages(current => [...current, { role: 'assistant', content: '' }])
    try {
      const response = await fetch(`${api}/api/genie/chat`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ message: text, history: prior, ...(approval ? { approvedConfirmationId: approval.confirmationId, ...(approval.highValue ? { approvedHighValueConfirmationId: approval.confirmationId } : {}) } : {}) }),
        signal: abortController.signal,
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || `Chat request failed (${response.status}).`)
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      const consume = block => {
        if (requestEpoch !== sessionEpochRef.current) return
        const event = block.match(/^event: (.+)$/m)?.[1]
        const data = block.match(/^data: (.+)$/m)?.[1]
        if (!event || !data) return
        let value
        try { value = JSON.parse(data) } catch { return }
        if (event === 'text') {
          assistantText += value.text
          setMessages(current => current.map((item, index) => index === current.length - 1 ? { ...item, content: assistantText } : item))
        } else if (event === 'tool-start') setTools(current => [...current, { name: value.tool, status: 'working' }])
        else if (event === 'tool-result') {
          setTools(current => current.map((item, index) => index === current.length - 1 ? { ...item, status: 'done' } : item))
          const result = value.result
          if (result?.cart) setCart(result.cart)
          if (result?.preview) setPending(result.preview)
          if (result?.order) { setPending(null); setOrders(current => putOrderFirst(current, result.order)) }
        } else if (event === 'tool-error') setTools(current => current.map((item, index) => index === current.length - 1 ? { ...item, status: 'blocked' } : item))
        else if (event === 'error') {
          setError(value.error)
          if (!assistantText) setMessages(current => current.slice(0, -1))
        }
      }
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const blocks = buffer.split(/\r?\n\r?\n/)
        buffer = blocks.pop() || ''
        blocks.forEach(consume)
      }
      if (buffer) consume(buffer)
    } catch (cause) {
      if (requestEpoch === sessionEpochRef.current && cause.name !== 'AbortError') {
        setError(cause.message || 'Genie could not connect to the API.')
        if (!assistantText) setMessages(current => current.slice(0, -1))
      }
    } finally {
      if (chatAbortRef.current === abortController) chatAbortRef.current = null
      if (requestEpoch === sessionEpochRef.current) setBusy(false)
    }
  }

  async function approveOrder(preview, additionalApproval = false) {
    if (busy || !token || !preview?.confirmationId) return
    setBusy(true)
    const requestEpoch = sessionEpochRef.current
    setError('')
    setTools([{ name: 'place_order', status: 'working' }])
    try {
      const response = await fetch(`${api}/api/genie/approve`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ confirmationId: preview.confirmationId, additionalApproval }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || `Order request failed (${response.status}).`)
      if (requestEpoch !== sessionEpochRef.current) return
      setTools([{ name: 'place_order', status: 'done' }])
      setPending(null)
      setHighValuePending(null)
      setCart({ items: [], subtotalPaise: 0 })
      setOrders(current => putOrderFirst(current, { ...payload.order, restaurantName: preview.restaurant?.name || 'Twiggy restaurant' }))
      setMessages(current => [...current,
        { role: 'user', content: additionalApproval ? 'I separately approve this order total above ₹2,000.' : 'I approve this exact order preview.' },
        { role: 'assistant', content: `Your order is placed. Order ${payload.order.id} is now ${String(payload.order.status).replaceAll('_', ' ')}.` },
      ])
    } catch (cause) {
      if (requestEpoch !== sessionEpochRef.current) return
      setTools([{ name: 'place_order', status: 'blocked' }])
      setError(cause.message || 'The order could not be placed. Your preview is still available to retry.')
    } finally { if (requestEpoch === sessionEpochRef.current) setBusy(false) }
  }

  const suggestions = ['Find something cozy under ₹300', 'Show me Jain friendly lunch', 'What’s open near me?']
  const orderCards = orders.map(item => {
    const stage = orderStages.indexOf(item.status === 'confirmed' ? 'accepted' : item.status)
    const cancelled = item.status === 'cancelled'
    const delivered = item.status === 'delivered'
    const statusLabel = item.status.replaceAll('_', ' ')
    return <article key={item.id} className={`genie-order-card ${delivered ? 'delivered' : ''} ${cancelled ? 'cancelled' : ''}`}>
      <div className="genie-order-card-top"><span className="genie-order-icon">{delivered ? <PackageCheck size={15} /> : item.status === 'out_for_delivery' ? <Truck size={15} /> : <Clock3 size={15} />}</span><div className="genie-order-info"><strong>{item.restaurantName || `Order #${item.id.slice(-6)}`}</strong><small>#{item.id.slice(-6)} · {new Date(item.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></div><span className="genie-order-status">{statusLabel}</span></div>
      <div className="genie-order-items">{item.items.map((line, index) => <span key={`${item.id}-${index}`}>{line.quantity} × {line.name}</span>)}</div>
      <div className="genie-order-total">Total <strong>₹{(item.totalPaise / 100).toFixed(2)}</strong></div>
      {!cancelled && <div className="genie-order-progress" aria-label={`Order ${statusLabel}`}>
        {orderStages.map((step, index) => <span key={step} className={index <= stage ? 'complete' : ''} title={step.replaceAll('_', ' ')} />)}
      </div>}
    </article>
  })
  return <div className={`genie-shell ${dark ? 'genie-dark' : ''} ${!token ? 'genie-auth-layout' : ''}`}>
    <aside className="genie-sidebar">
      <Link to="/" className="genie-logo"><span className="brand-mark"><Sparkles size={17} /></span><span className="font-display">twiggy<span>genie</span></span></Link>
      <button className="genie-new" onClick={() => { setMessages([{ role: 'assistant', content: starter }]); setTools([]); setPending(null) }}><Plus size={16} /> New conversation</button>
      <div className="genie-side-label">TODAY</div>
      <div className="genie-history"><MessageSquare size={15} /> Your food conversation</div>
      <div className="genie-sidebar-bottom"><div className="genie-safety"><ShieldCheck size={16} /><span>Dietary preferences stay in control.</span></div><button className="genie-profile" onClick={() => setProfileOpen(true)}><CircleUserRound size={17} /> <span>Session profile</span><span className="genie-online" /></button></div>
    </aside>
    <main className="genie-main">
      <header className="genie-topbar"><div className="genie-mobile-brand"><Link to="/"><ArrowLeft size={17} /></Link><span className="font-display">twiggy<span>genie</span></span></div><div className="genie-top-status"><span className="genie-live-dot" /> Genie is here to help</div>{token && <button className="genie-icon-button genie-mobile-profile" aria-label="Edit food profile" onClick={() => setProfileOpen(true)}><CircleUserRound size={16} /></button>}<button className="genie-icon-button" aria-label="Toggle theme" onClick={() => setDark(value => !value)}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button></header>
      {orders.length > 0 && <section className="genie-mobile-orders"><div className="genie-mobile-orders-heading"><span><PackageCheck size={15} /> Your orders</span><span>{orders.length} tracked</span></div><div className="genie-mobile-orders-list">{orderCards}</div></section>}
      {!token ? <section className="genie-onboard"><div className="genie-onboard-card"><div className="genie-orb"><Sparkles size={25} /></div><p className="genie-eyebrow">A TABLE FOR YOUR TASTES</p><h1 className="font-display">Let’s make it<br /><em>personal.</em></h1><p className="genie-onboard-copy">Create an account or sign in. Your food preferences stay attached to your profile.</p>
        <div className="genie-auth-tabs"><button type="button" className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); setError('') }}>Sign up</button><button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setError('') }}>Log in</button><button type="button" className={authMode === 'eval' ? 'active' : ''} onClick={() => { setAuthMode('eval'); setError('') }}>Eval demo</button></div>
        <form onSubmit={startSession} className="genie-form">{authMode !== 'eval' && <><label>Email<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength={authMode === 'register' ? 10 : 1} value={password} onChange={e => setPassword(e.target.value)} required /></label></>}{authMode === 'register' && <label>Name<input autoComplete="name" value={name} onChange={e => setName(e.target.value)} required /></label>}{authMode !== 'login' && <><label>City<input value={city} onChange={e => setCity(e.target.value)} required /></label><label>Delivery address<input value={address} onChange={e => setAddress(e.target.value)} placeholder="Street or neighbourhood" /></label><div className="genie-form-row"><label>Diet<select value={diet} onChange={e => setDiet(e.target.value)}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non vegetarian</option></select></label><label>Budget ₹<input type="number" min="0" value={budget} onChange={e => setBudget(e.target.value)} required /></label></div><label>Allergens <span>(comma separated)</span><input value={allergens} onChange={e => setAllergens(e.target.value)} placeholder="e.g. peanuts, dairy" /></label></>}<button className="genie-primary" type="submit">{authMode === 'register' ? 'Create account' : authMode === 'login' ? 'Log in' : 'Start demo session'} <ArrowUp size={15} /></button></form>{error && <p className="genie-error">{error}</p>}<p className="genie-form-foot">{authMode === 'eval' ? 'Uses the evaluation token endpoint. Preferences are enforced by the API.' : 'Your profile and every cart or order are scoped to your account.'}</p></div></section> : <>
        <section className="genie-conversation" ref={scrollRef}>
          <div className="genie-day">YOUR FOOD, YOUR WAY</div>
          {messages.map((item, index) => <article key={index} className={`genie-message ${item.role}`}>
            {item.role === 'assistant' && <span className="genie-avatar"><Sparkles size={15} /></span>}
            <div className="genie-bubble">{item.content || (busy && index === messages.length - 1 ? <span className="genie-thinking"><span /><span /><span /></span> : null)}</div>
          </article>)}
          {tools.length > 0 && <div className="genie-tool-stack">{tools.map((tool, index) => <div key={index} className={`genie-tool ${tool.status}`}><span className="genie-tool-icon">{tool.status === 'working' ? <LoaderCircle size={14} className="spin" /> : tool.status === 'blocked' ? <X size={14} /> : <Check size={14} />}</span><span>{tool.name.replaceAll('_', ' ')}</span><small>{tool.status === 'working' ? 'working' : tool.status}</small></div>)}</div>}
          {pending && <div className="genie-confirm"><div><strong>Order preview ready</strong><p>{pending.restaurant?.name} · ₹{(pending.totalPaise / 100).toFixed(2)}</p><small>{pending.items?.map(item => `${item.quantity} × ${item.name}`).join(' · ')}</small></div><button disabled={busy} onClick={() => { if (pending.additionalApprovalRequired) { setHighValuePending(pending); setPending(null) } else approveOrder(pending) }}>{pending.additionalApprovalRequired ? 'Review separate approval' : 'Approve order'} <Check size={14} /></button></div>}
          {highValuePending && <div className="genie-confirm"><div><strong>Separate approval required</strong><p>This order is above ₹2,000 · ₹{(highValuePending.totalPaise / 100).toFixed(2)}</p><small>{highValuePending.restaurant?.name} · {highValuePending.items?.map(item => `${item.quantity} × ${item.name}`).join(' · ')}</small></div><button disabled={busy} onClick={() => approveOrder(highValuePending, true)}>Approve total and place order <Check size={14} /></button></div>}
          {error && <div className="genie-inline-error">{error}</div>}
        </section>
        <footer className="genie-compose-wrap">{messages.length <= 1 && <div className="genie-suggestions">{suggestions.map(item => <button key={item} onClick={() => send(item)}>{item}</button>)}</div>}<form className="genie-compose" onSubmit={event => { event.preventDefault(); send() }}><textarea value={draft} onChange={event => setDraft(event.target.value)} placeholder="Tell Genie what sounds good…" rows="1" onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() } }} /><button aria-label="Send message" disabled={busy || !draft.trim()}><ArrowUp size={18} /></button></form><div className="genie-compose-note">Genie checks your preferences before suggesting food. Orders need your approval.</div></footer>
      </>}
    </main>
    <aside className="genie-rightbar"><div className="genie-right-heading"><div><p className="genie-eyebrow">YOUR TABLE</p><h2 className="font-display">A little overview</h2></div><ShoppingBag size={18} /></div><section className="genie-panel"><div className="genie-panel-title"><span><ShoppingBag size={15} /> Your cart</span><span className="genie-count">{cart?.items?.length || 0}</span></div>{cart?.items?.length ? <>{cart.items.map(item => <div className="genie-cart-row" key={item.dishId}><span>{item.quantity} × {item.name}</span><strong>₹{(item.lineTotalPaise / 100).toFixed(0)}</strong></div>)}<div className="genie-cart-total"><span>Subtotal</span><strong>₹{(cart.subtotalPaise / 100).toFixed(0)}</strong></div></> : <div className="genie-empty-cart"><span><Utensils size={17} /></span><p>Your cart is waiting</p><small>Ask Genie to find something you’ll love.</small></div>}</section><section className="genie-panel genie-orders-panel"><div className="genie-panel-title"><span><PackageCheck size={15} /> Your orders</span><span className="genie-count">{orders.length}</span></div>{orders.length ? <div className="genie-orders-list">{orderCards}</div> : <div className="genie-order-empty">Orders you place will appear here with live status updates.</div>}</section><section className="genie-panel genie-how-panel"><div className="genie-panel-title"><span><ShieldCheck size={15} /> Thoughtful by design</span></div><div className="genie-rule"><Check size={14} /><span>Your diet is respected</span></div><div className="genie-rule"><Check size={14} /><span>Allergens are checked</span></div><div className="genie-rule"><Check size={14} /><span>You approve before ordering</span></div></section><div className="genie-side-note">A good meal begins with listening.</div></aside>
    {profileOpen && token && <div className="genie-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setProfileOpen(false) }}><section className="genie-profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title"><div className="genie-profile-modal-head"><div><p className="genie-eyebrow">YOUR ACCOUNT</p><h2 id="profile-title" className="font-display">Food profile</h2></div><button type="button" aria-label="Close profile" onClick={() => setProfileOpen(false)}><X size={17} /></button></div><form className="genie-form" onSubmit={saveProfile}><label>Name<input value={name} onChange={e => setName(e.target.value)} /></label><label>City<input value={city} onChange={e => setCity(e.target.value)} required /></label><label>Delivery address<input value={address} onChange={e => setAddress(e.target.value)} /></label><div className="genie-form-row"><label>Diet<select value={diet} onChange={e => setDiet(e.target.value)}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non vegetarian</option></select></label><label>Budget ₹<input type="number" min="0" value={budget} onChange={e => setBudget(e.target.value)} required /></label></div><label>Allergens <span>(comma separated)</span><input value={allergens} onChange={e => setAllergens(e.target.value)} /></label><div className="genie-profile-modal-actions"><button className="genie-primary" type="submit">Save profile</button><button type="button" className="genie-logout" onClick={clearUserSession}>Log out</button></div></form>{error && <p className="genie-error">{error}</p>}</section></div>}
  </div>
}

