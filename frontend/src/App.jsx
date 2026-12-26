import { useEffect, useRef, useState } from 'react'
import {
  Upload, LoaderCircle,
  FileText, LayoutDashboard, Wallet, Frame, Layers3, Plus, Search, Share2, Play, ZoomIn,
  Minus, Eye, Check, Grid2X2, ArrowUpRight,
  FileCheck2, X, Monitor, Smartphone,
  ArrowRight, Image as ImageIcon, AlertCircle, ArrowLeft
} from 'lucide-react'

import { restoreProject, savedProjects, saveProject, shareLink } from './projects'
import InlineText from './InlineText'

const API = import.meta.env.VITE_API_URL ||
  (['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) ? 'http://localhost:8000' : '')
const MAX_FILE_SIZE = 15 * 1024 * 1024
const STAGES = ['Uploading document...', 'Reading requirements...', 'Mapping screens...', 'Building preview...']

const sampleSpec = {
  application_name: 'Northstar Finance',
  summary: 'A workspace for tracking balances, reviewing activity, and managing payment requests.',
  user_roles: ['Administrator', 'Finance team'],
  screens: [
    {
      id: 'overview',
      requirements: ['Show workspace balances and recent account activity.'],
      name: 'Overview',
      description: 'Account activity and balances for the current workspace.',
      components: [
        { type: 'heading', title: 'Workspace overview' },
        { type: 'text', text: 'Balances and recent activity for this week.' },
        { type: 'stat-card', label: 'Total balance', value: '$48,290.00', change: '+12% vs last month' },
        { type: 'stat-card', label: 'Incoming', value: '$12,840.00', change: '+8% vs last month' },
        { type: 'stat-card', label: 'Pending review', value: '8', change: '3 fewer vs last week' },
        { type: 'chart', title: 'Monthly activity', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], values: [18, 24, 16, 30, 26, 34] },
        { type: 'table', columns: ['Activity', 'Date', 'Amount'], rows: [['Acme Studio invoice', 'Today, 10:42 AM', '$2,400'], ['Morrow Supply Co.', 'Yesterday', '$860'], ['Lumen Creative', 'Dec 18, 2026', '$1,200.00']] }
      ]
    },
    {
      id: 'payments',
      requirements: ['List recent transfers and payment requests with their status.'],
      name: 'Payments',
      description: 'Recent transfers and payment requests.',
      components: [
        { type: 'heading', title: 'Payments' },
        { type: 'text', text: 'A record of recent transfers and requests.' },
        { type: 'search', placeholder: 'Search payments' },
        { type: 'list', title: 'Needs attention', items: ['INV-2047 · Morrow Supply Co. · In review', 'INV-2041 · North Oak · Missing reference'] },
        { type: 'table', columns: ['Recipient', 'Reference', 'Status', 'Amount'], rows: [['Acme Studio', 'INV-2048', 'Completed', '$2,400'], ['Morrow Supply Co.', 'INV-2047', 'In review', '$860'], ['Lumen Creative', 'INV-2046', 'Completed', '$1,200.00']] }
      ]
    },
    {
      id: 'new-payment',
      requirements: ['Let the finance team enter recipient details, an amount, and a payment reference.'],
      name: 'New payment',
      description: 'Send a payment to a recipient.',
      components: [
        { type: 'heading', title: 'Create a payment' },
        { type: 'text', text: 'Add the payment details. You can review them before sending.' },
        { type: 'form', fields: ['Recipient name', 'Email address', 'Amount', 'Payment reference'] },
        { type: 'button', label: 'Review payment' }
      ]
    }
  ]
}

function fitZoom(width) {
  return Math.max(15, Math.min(100, Math.floor((width - (width < 600 ? 32 : 64)) / 1440 * 100)))
}

function formatType(type = '') {
  return type.replace(/[-_]/g, ' ')
}

function PreviewImage({ item }) {
  const [failed, setFailed] = useState(false)
  const description = item.alt || item.title || item.label || item.text || 'Image'
  if (!failed && /^https?:\/\//i.test(item.src || '')) {
    return <img className="webImage" src={item.src} alt={description}
      referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
  }
  return <div className="webImagePlaceholder">
    <ImageIcon size={32} strokeWidth={1.5} aria-hidden="true"/>
    <strong>{description}</strong>
    <span>{failed ? 'Image unavailable' : 'Image placeholder'}</span>
  </div>
}

function RenderComponent({ item, onEdit }) {
  function editable(key, label, fallback = '') {
    const value = item[key] || fallback
    return onEdit ? <InlineText label={label} value={value} onSave={next => onEdit({ [key]: next })}/> : value
  }
  switch (item.type) {
    case 'heading': return <h2 className="webHeading">{editable('title', 'Heading', item.text || 'Section heading')}</h2>
    case 'text': return <p className="webText">{editable('text', 'Paragraph', item.title)}</p>
    case 'image': return <PreviewImage key={item.src || ''} item={item}/>
    case 'stat-card': return <div className="webStat">
      <span className="webStatLabel">{editable('label', 'Metric label', item.title || 'Metric')}</span>
      {item.value?.trim() && item.value.trim() !== '—'
        ? <strong className="webStatValue">{item.value}</strong>
        : <span className="webText">{item.text || 'Value not provided'}</span>}
      {item.change && <small className="webStatChange">{item.change}</small>}
    </div>
    case 'button': return onEdit ? editable('label', 'Button label', item.title || 'Continue')
      : <button className="webButton" type="button">{item.label || item.title || 'Continue'} <ArrowRight size={14} /></button>
    case 'form': return <div className="webForm">{(item.fields || []).map((f, index) => onEdit
      ? <div key={index}><InlineText label={'Field label ' + (index + 1)} value={f}
          onSave={next => onEdit({ fields: item.fields.map((field, i) => i === index ? next : field) })}/></div>
      : <label key={index}><span>{f}</span><input placeholder={f}/></label>)}</div>
    case 'table': return <div className="webTable"><table><thead><tr>{(item.columns || []).map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{(item.rows || []).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
    case 'search': return <div className="webSearch"><Search size={14}/><input placeholder={item.placeholder || item.label || 'Search'} readOnly /></div>
    case 'list': {
      const items = item.items || item.rows?.map(r => r.join(' · ')) || []
      return <div className="webList">{item.title ? <div className="webBlockTitle">{item.title}</div> : null}<ul>{items.map((entry, i) => <li key={i}><span className="listDot"/><span>{entry}</span></li>)}</ul></div>
    }
    case 'chart': {
      const values = (item.values || [12, 18, 14, 24, 20, 28]).map(n => Number(n) || 0)
      const max = Math.max(...values, 1)
      const labels = item.labels || values.map((_, i) => `Item ${i + 1}`)
      return <div className="webChart">{item.title ? <div className="webBlockTitle">{item.title}</div> : null}<div className="chartBars">{values.map((v, i) => <div className="chartCol" key={i}><div className="chartBar" style={{ height: `${Math.max(8, (v / max) * 100)}%` }} /><span>{labels[i] || ''}</span></div>)}</div></div>
    }
    case 'card':
    case 'panel': {
      const entries = item.items || item.fields || []
      return <div className="webPanel">{item.title ? <div className="webBlockTitle">{item.title}</div> : null}{item.text ? <p className="webPanelText">{item.text}</p> : null}{entries.length ? <ul className="webPanelList">{entries.map((entry, i) => <li key={i}>{entry}</li>)}</ul> : null}</div>
    }
    default: return <div className="unknown"><span className="unknownType">{formatType(item.type) || 'component'}</span><span>Unsupported component</span></div>
  }
}

function ScreenPreview({ screen, spec, allScreens, activeIndex, onNavigate, onEdit }) {
  const navScreens = (allScreens || [screen])
  const ref = String((activeIndex ?? 0) + 1).padStart(2, '0')
  return <div className="browserFrame">
    <div className="browserBar">
      <div className="browserDots"><i/><i/><i/></div>
      <div className="browserAddress"><span className="lockDot"/> preview.briefly.app/{screen.id}</div>
      <span className="browserRef">{ref}</span>
    </div>
    <div className="website">
      <nav className="websiteNav">
        <div className="websiteBrand"><span className="websiteMark">{(spec?.application_name || 'B').slice(0, 1)}</span><span className="websiteName">{spec?.application_name || 'Application'}</span></div>
        <div className="websiteLinks">{navScreens.map((s, i) => <button key={s.id} aria-current={s.id === screen.id ? "page" : undefined} onClick={() => onNavigate(i)}>{s.name}</button>)}</div>
      </nav>
      <div className="websiteBody">
        <div className="websiteTitle">
          <div>
            <span className="pageRef">Screen {ref}</span>
            <h1>{onEdit ? <InlineText label="Screen name" value={screen.name} onSave={name => onEdit({ name })}/> : screen.name}</h1>
            <p>{onEdit ? <InlineText label="Screen description" value={screen.description} onSave={description => onEdit({ description })}/>
              : screen.description || 'Generated from your requirements document.'}</p>
          </div>
        </div>
        <div className="componentGrid">{screen.components.map((item, i) => <div className={`component component-${item.type}`} key={i}>
          <RenderComponent item={item} onEdit={onEdit && (patch => onEdit({
            components: screen.components.map((component, index) => index === i ? { ...component, ...patch } : component)
          }))}/>
        </div>)}</div>
      </div>
    </div>
  </div>
}
function SlidingTabs({ items, activeKey, onChange, className = '', ariaLabel, idPrefix = '' }) {
  function keyDown(event, index) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (index + step + items.length) % items.length
    onChange(items[next].key)
    event.currentTarget.parentElement.children[next].focus()
  }
  return <div role="tablist" aria-label={ariaLabel} className={'t-tabs ' + className}>
    {items.map((item, i) => <button key={item.key} role="tab"
      id={idPrefix ? idPrefix + '-tab-' + item.key : undefined}
      aria-controls={idPrefix ? idPrefix + '-panel-' + item.key : undefined}
      aria-selected={activeKey === item.key} tabIndex={activeKey === item.key ? 0 : -1}
      onKeyDown={event => keyDown(event, i)} onClick={() => onChange(item.key)}>{item.label}</button>)}
  </div>
}

function SampleBoard({ selected, onSelect, onOpen, loading }) {
  const screen = sampleSpec.screens.find(item => item.id === selected)
  const icons = [LayoutDashboard, Wallet, Plus]
  return <section className="sampleBoard" aria-label="Interactive sample project">
    <header className="boardHeader"><span><i/> Sample project</span>
      <button onClick={onOpen} disabled={loading}>Open in editor <ArrowUpRight size={15}/></button></header>
    <div className="drawing">
      <div className="sheet">
        <div className="sheetTitle"><span className="northstar">✳</span> Northstar Finance</div>
        <div className="sheetLayout">
          <div className="sheetRail">{sampleSpec.screens.map((item, i) => {
            const Icon = icons[i]
            return <button key={item.id} onClick={() => onSelect(item.id)} aria-label={item.name}
              aria-pressed={selected === item.id}><Icon size={16}/></button>
          })}</div>
          <div className="sheetContent">
            <h3>{selected === 'overview' ? 'Account overview' : screen.name}</h3>
            {selected === 'overview' ? <>
              <div className="balance"><small>Total balance</small><strong>$48,290<span>.00</span></strong></div>
              <RenderComponent item={screen.components.find(item => item.type === 'chart')}/>
            </> : selected === 'payments' ? <RenderComponent item={screen.components.find(item => item.type === 'table')}/>
              : <RenderComponent item={screen.components.find(item => item.type === 'form')}/>}
          </div>
        </div>
      </div>
    </div>
    <SlidingTabs className="boardTabs" ariaLabel="Sample screens" activeKey={selected} onChange={onSelect}
      items={sampleSpec.screens.map((screen, i) => ({ key: screen.id, label: <><small>0{i + 1}</small>{screen.name}</> }))}/>
  </section>
}

export default function App() {
  const [navigation, setNavigation] = useState(0)
  useEffect(() => {
    const navigate = () => setNavigation(value => value + 1)
    window.addEventListener('popstate', navigate)
    window.addEventListener('hashchange', navigate)
    return () => {
      window.removeEventListener('popstate', navigate)
      window.removeEventListener('hashchange', navigate)
    }
  }, [])
  return <Workspace key={navigation}/>
}

function Workspace() {
  const [initial] = useState(() => restoreProject(new URL(window.location.href)))
  const [projectId, setProjectId] = useState(initial.id)
  const [shared, setShared] = useState(initial.shared)
  const [saveError, setSaveError] = useState(false)
  const [library, setLibrary] = useState(savedProjects)
  const shareDialog = useRef(null)
  const requirementDialog = useRef(null)
  const [editing, setEditing] = useState(false)
  const [link, setLink] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const [file, setFile] = useState(null)
  const [spec, setSpec] = useState(initial.spec || null)
  const [active, setActive] = useState(initial.active || 0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(initial.error || '')
  const [stage, setStage] = useState('')
  const [visibleStage, setVisibleStage] = useState('')
  const [heroScreen, setHeroScreen] = useState('overview')
  const stageRef = useRef(null)
  const [zoom, setZoom] = useState(60)
  const [dragging, setDragging] = useState(false)
  const [screenSearch, setScreenSearch] = useState('')
  const [sidebarTab, setSidebarTab] = useState('Layers')
  const [inspectorTab, setInspectorTab] = useState('Design')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewClosing, setPreviewClosing] = useState(false)
  const dialogRef = useRef(null)
  const [previewDevice, setPreviewDevice] = useState('desktop')
  const [sampleMode, setSampleMode] = useState(initial.sampleMode || false)

  useEffect(() => {
    if (!spec) return undefined
    const fitCanvas = () => {
      const canvas = document.querySelector('.canvas')
      if (!canvas) return
      setZoom(fitZoom(canvas.clientWidth))
    }
    fitCanvas()
    window.addEventListener('resize', fitCanvas)
    return () => window.removeEventListener('resize', fitCanvas)
  }, [projectId, shared])

  useEffect(() => {
    if (!spec) return
    const url = new URL(window.location.href)
    url.searchParams.set('screen', spec.screens[active].id)
    if (!shared) {
      url.hash = ''
      url.searchParams.set('project', projectId)
    }
    window.history.replaceState({}, '', url)
  }, [spec, active, shared, projectId])

  useEffect(() => {
    const el = stageRef.current
    if (!el || stage === visibleStage) return undefined
    const dur = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--text-swap-dur')
    ) || 150
    el.classList.add('is-exit')
    const timer = window.setTimeout(() => {
      setVisibleStage(stage)
      el.classList.remove('is-exit')
      el.classList.add('is-enter-start')
      void el.offsetHeight
      el.classList.remove('is-enter-start')
    }, dur)
    return () => window.clearTimeout(timer)
  }, [stage])

  useEffect(() => {
    if (!previewOpen) return undefined
    const closeOnEscape = event => {
      if (event.key === 'Escape') closePreview()
    }
    const trapFocus = event => {
      if (event.key !== 'Tab' || !dialogRef.current) return
      const nodes = dialogRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('keydown', trapFocus)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('keydown', trapFocus)
    }
  }, [previewOpen])

  function chooseFile(nextFile) {
    setError('')
    if (!nextFile) return
    if (!/\.(pdf|docx|txt)$/i.test(nextFile.name)) {
      setFile(null)
      setError('Choose a PDF, DOCX, or TXT file.')
      return
    }
    if (nextFile.size > MAX_FILE_SIZE) {
      setFile(null)
      setError('This file is larger than 15 MB. Choose a smaller document.')
      return
    }
    setFile(nextFile)
  }

  function openProject(nextSpec, isSample, startScreen = 0) {
    const id = isSample ? 'sample' : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
    try {
      saveProject(id, nextSpec, isSample)
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
    setProjectId(id)
    setShared(false)
    setSpec(nextSpec)
    setActive(startScreen)
    setSampleMode(isSample)
    setError('')
  }

  function resetProject() {
    setEditing(false)
    setSpec(null)
    setFile(null)
    setSampleMode(false)
    setError('')
    setStage('')
    const url = new URL(window.location.href)
    setLibrary(savedProjects())
    setScreenSearch('')
    url.hash = ''
    url.searchParams.delete('project')
    url.searchParams.delete('screen')
    window.history.replaceState({}, '', url)
  }

  function shareProject() {
    setLink(shareLink(spec, sampleMode, active))
    setCopyMessage('')
    shareDialog.current.showModal()
  }

  function editScreen(patch) {
    const screens = spec.screens.map((screen, index) => index === active ? { ...screen, ...patch } : screen)
    const updated = { ...spec, screens }
    // Keep the sample available even after the user starts editing a copy.
    const id = projectId === 'sample' ? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') : projectId
    setProjectId(id)
    setSpec(updated)
    try {
      saveProject(id, updated, sampleMode)
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopyMessage('Link copied.')
    } catch {
      shareDialog.current.querySelector('input').select()
      setCopyMessage('Copy the selected link with your browser’s Copy command.')
    }
  }

  function closePreview() {
    const closeMs = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--modal-close-dur')
    ) || 150
    setPreviewClosing(true)
    setPreviewOpen(false)
    window.setTimeout(() => setPreviewClosing(false), closeMs)
  }

  function openPreview() {
    setPreviewDevice(window.innerWidth < 650 ? 'mobile' : 'desktop')
    setPreviewClosing(false)
    setPreviewOpen(true)
  }

  async function generate() {
    if (!file) return
    setLoading(true); setError(''); setSpec(null); setStage(STAGES[0])
    const timers = [
      window.setTimeout(() => setStage(STAGES[1]), 500),
      window.setTimeout(() => setStage(STAGES[2]), 1600),
      window.setTimeout(() => setStage(STAGES[3]), 3200),
    ]
    const body = new FormData(); body.append('file', file)
    try {
      const response = await fetch(`${API}/api/generate`, { method: 'POST', body })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.detail || 'Generation failed')
      openProject(data, false)
      setStage('')
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Something went wrong'
      setError(message.includes('Failed to fetch') ? 'Could not reach the Briefly API. Start the backend on localhost:8000 and try again.' : message)
      setStage('')
    }
    finally {
      timers.forEach(clearTimeout)
      setLoading(false)
    }
  }

  const screens = spec?.screens || []
  const activeScreen = screens[active]
  const filteredScreens = screens.map((s, i) => ({ screen: s, index: i })).filter(({ screen }) => screen.name.toLowerCase().includes(screenSearch.toLowerCase()))

  return <main className={`app ${!spec ? 'app-landing' : ''}`}>
    {!spec && <div className="landingPage">
      <header className="landingHeader">
        <span className="brand"><span className="brandMark" aria-hidden="true"><Layers3/></span>Briefly</span>
        <div className="landingHeaderRight">
          {library.length > 0 && <select className="projectPicker" aria-label="Open saved project" value="" disabled={loading}
            onChange={event => window.location.assign('?project=' + encodeURIComponent(event.target.value))}>
            <option value="" disabled>Saved projects</option>
            {library.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>}
          <button className="headerSample" disabled={loading} onClick={() => openProject(sampleSpec, true)}>View sample <ArrowUpRight size={16} strokeWidth={1.5}/></button>
        </div>
      </header>

      <section className="landingMain">
        <div className="landingLeft">
          <h1>From brief<br/>to <em>interface.</em></h1>
          <p className="heroLead">Turn your requirements document into a set of screens you can explore, review, and share.</p>

          <div className="uploadPanel" id="upload">
            <h2>Start with a document</h2>
            <label className={`fileDrop ${dragging ? 'isDragging' : ''} ${file ? 'hasFile' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); chooseFile(e.dataTransfer.files?.[0]) }}>
              <input type="file" accept=".pdf,.docx,.txt" onChange={e => chooseFile(e.target.files?.[0])}/>
              {file ? <>
                <div className="fileRow">
                  <span className="fileIcon"><FileCheck2 size={16} strokeWidth={1.5}/></span>
                  <span className="fileMeta"><span className="fileName">{file.name}</span><small>{(file.size / 1024 / 1024).toFixed(2)} MB · Ready to generate</small></span>
                  <button type="button" className="removeFile" aria-label="Remove selected file" onClick={e => { e.preventDefault(); setFile(null) }}><X size={16} strokeWidth={1.5}/></button>
                </div>
              </> : <>
                <span className="dropIcon"><Upload size={16} strokeWidth={1.5}/></span>
                <span className="dropText"><strong>Choose a file</strong> or drag it here</span>
                <small>PDF, DOCX or TXT · Up to 15 MB</small>
              </>}
            </label>
            {error && <div className="error" role="alert"><AlertCircle size={16} strokeWidth={1.5}/>{error}</div>}
            <button className="generate" disabled={!file || loading} onClick={generate}>
              {loading ? <><LoaderCircle className="spin" size={16} strokeWidth={1.5}/><span className="t-text-swap" ref={stageRef}>{visibleStage || 'Generating screens...'}</span></> : <>Generate screens <ArrowRight size={16} strokeWidth={1.5}/></>}
            </button>
          </div>

        </div>
        <SampleBoard selected={heroScreen} onSelect={setHeroScreen} loading={loading}
          onOpen={() => openProject(sampleSpec, true, sampleSpec.screens.findIndex(screen => screen.id === heroScreen))}/>
      </section>
      <section className="projectShelf">
        <div className="shelfTitle"><h2>Your projects</h2><span>Saved in this browser</span></div>
        {library.length ? <div className="libraryList">{library.map(project => <a key={project.id}
          href={'?project=' + encodeURIComponent(project.id)}><FileText size={19}/><strong>{project.name}</strong><ArrowUpRight size={16}/></a>)}</div>
          : <div className="libraryEmpty"><FileText size={18}/> Your generated projects will appear here.</div>}
      </section>
    </div>}

    {spec && <section className="designEditor">
      <aside className="editorLeft">
        <div className="editorBrandRow">
          <button className="editorBack" onClick={resetProject} aria-label="Back to upload"><ArrowLeft size={16}/></button>
          <span className="editorBrand"><span className="brandMark small" aria-hidden="true"><Layers3 size={16}/></span> Briefly</span>
        </div>
        <SlidingTabs
          className="editorTabs"
          ariaLabel="Sidebar view"
          idPrefix="sidebar"
          activeKey={sidebarTab}
          onChange={setSidebarTab}
          items={[
            { key: 'Layers', label: <><Layers3 size={15}/>Screens</> },
            { key: 'Assets', label: <><Grid2X2 size={15}/>Components</> },
          ]}
        />
        <div className="projectName"><span>{spec.application_name}</span>{sampleMode && <span className="sampleTag">Sample</span>}</div>
        <div id="sidebar-panel-Layers" role="tabpanel" aria-labelledby="sidebar-tab-Layers" hidden={sidebarTab !== 'Layers'}>
          <div className="pagesTitle"><span>Screens <small>{screens.length}</small></span></div>
          <div className="layersSearch"><Search size={14}/><input aria-label="Search screens" value={screenSearch} onChange={e => setScreenSearch(e.target.value)} placeholder="Find a screen"/></div>
          <div className="screenList">
            {filteredScreens.map(({ screen, index }) => <button className={`layerRow ${active === index ? 'activeLayer' : ''}`} key={screen.id} onClick={() => setActive(index)}><span className="layerNum">{String(index + 1).padStart(2, '0')}</span><Frame size={14}/><span className="layerName">{screen.name}</span></button>)}
            {screens.length === 0 && <p className="emptyScreens">No screens were returned.</p>}
          </div>
        </div>
        <div id="sidebar-panel-Assets" role="tabpanel" aria-labelledby="sidebar-tab-Assets" hidden={sidebarTab !== 'Assets'} className="assetsPanel">
          <span className="panelLabel">Components in this preview</span>{Array.from(new Set(screens.flatMap(screen => screen.components.map(component => component.type)))).map(type => <div className="assetRow" key={type}><Grid2X2 size={14}/><span>{formatType(type)}</span><small>{screens.reduce((count, screen) => count + screen.components.filter(component => component.type === type).length, 0)}</small></div>)}
        </div>
        <div className="sidebarBottom">
          <div className="sidebarStatus">{shared ? 'Shared snapshot' : saveError ? 'Browser storage unavailable' : 'Saved in this browser'}</div>
          <button className="newFile" onClick={resetProject}><Plus size={14}/> New project</button>
        </div>
      </aside>

      <div className="editorMain">
        <div className="editorToolbar">
          <div className="screenTitle"><span>{spec.application_name}</span><span className="titleSep">/</span><span className="screenTitleName">{activeScreen?.name || 'No screen selected'}</span></div>
          <div className="toolbarActions">
            <button className="mobileProjects" aria-label="Back to projects" onClick={resetProject}><ArrowLeft size={16}/></button>
            <button className="previewButton" onClick={openPreview}><Play size={14}/> Preview</button>
            <button className="shareButton" onClick={shareProject}><Share2 size={14}/> Share</button>
          </div>
        </div>
        <div className="canvas">
          <div className="reviewTools">
            {!shared && <button className="previewButton" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? 'Done editing' : 'Edit text'}
            </button>}
            <button className="previewButton" onClick={() => requirementDialog.current.showModal()}><FileText size={14}/> Show requirement</button>
            {saveError && <span role="status">Changes are in this tab only.</span>}
          </div>
          <div className="canvasLabel"><span>Screen {String(active + 1).padStart(2, '0')}</span><span className="canvasRef">{activeScreen?.id}</span></div>
          <div className="artboard" style={{ zoom: zoom / 100 }}>
            {activeScreen && <ScreenPreview key={active} screen={activeScreen} spec={spec} allScreens={screens} activeIndex={active} onNavigate={setActive}
              onEdit={editing && !shared ? editScreen : undefined}/>}
          </div>
          <div className="mobileScreenPicker"><select aria-label="Select screen" value={active} onChange={e => setActive(Number(e.target.value))}>{screens.map((screen, index) => <option key={screen.id} value={index}>{String(index + 1).padStart(2, '0')} {screen.name}</option>)}</select></div>
        </div>
          <div className="canvasControls">
            <button onClick={() => setZoom(z => Math.max(20, z - 10))} aria-label="Zoom out"><Minus size={14}/></button>
            <span className="zoomValue">{zoom}%</span>
            <button onClick={() => setZoom(z => Math.min(100, z + 10))} aria-label="Zoom in"><ZoomIn size={14}/></button>
            <i className="controlDivider"/>
            <button className="fitButton" onClick={() => { const width = document.querySelector('.canvas')?.clientWidth || 900; setZoom(fitZoom(width)) }}>Fit</button>
            <button className="fitButton" onClick={() => setZoom(100)}>100%</button>
          </div>
      </div>

      <aside className="editorRight">
        <SlidingTabs
          className="inspectorTabs"
          ariaLabel="Inspector view"
          idPrefix="inspector"
          activeKey={inspectorTab}
          onChange={setInspectorTab}
          items={[
            { key: 'Design', label: 'Details' },
            { key: 'Prototype', label: 'Preview' },
          ]}
        />
        <div id="inspector-panel-Design" role="tabpanel" aria-labelledby="inspector-tab-Design" hidden={inspectorTab !== 'Design'}>
          <div className="inspectorSection"><div className="panelLabel">Selected screen</div><h2>{activeScreen?.name}</h2><p>{activeScreen?.description}</p></div>
          <div className="inspectorSection"><div className="inspectorTitle"><span>Content</span></div><div className="contentInfo"><Eye size={14}/><span>{activeScreen?.components.length || 0} components</span></div><p className="inspectorText">{spec.summary || 'Generated interface preview.'}</p></div>
          <div className="inspectorSection"><div className="inspectorTitle"><span>User roles</span></div><div className="roleList">{(spec.user_roles || []).map(role => <span key={role}><Check size={13}/>{role}</span>)}{(!spec.user_roles || spec.user_roles.length === 0) && <span className="muted">No roles specified</span>}</div></div>
        </div>
        <div id="inspector-panel-Prototype" role="tabpanel" aria-labelledby="inspector-tab-Prototype" hidden={inspectorTab !== 'Prototype'} className="prototypePanel">
          <div className="prototypeIcon"><Play size={16}/></div><strong>Preview this flow</strong><p>Open the preview to click through the generated screens.</p><button onClick={openPreview}>Open preview <ArrowUpRight size={16} strokeWidth={1.5}/></button><div className="prototypeFlow"><span className="panelLabel">Starting point</span><strong>{activeScreen?.name || 'No screen selected'}</strong><small>Desktop · 1440 × 900</small></div>
        </div>
      </aside>
    </section>}

    {(previewOpen || previewClosing) && spec && <div className={`previewOverlay t-modal ${previewDevice} ${previewOpen ? 'is-open' : ''} ${previewClosing ? 'is-closing' : ''}`} role="dialog" aria-modal="true" aria-label="Screen preview" ref={dialogRef}>
      <header className="previewHeader">
        <div className="previewHeaderBrand"><span className="brandMark small" aria-hidden="true"><Layers3 size={16}/></span><strong>{spec.application_name}</strong><span className="previewLive"><span className="statusDot"/> Preview</span></div>
        <div className="previewDevice"><button className={previewDevice === 'desktop' ? 'selected' : ''} aria-label="Desktop preview" onClick={() => setPreviewDevice('desktop')}><Monitor size={15}/></button><button className={previewDevice === 'mobile' ? 'selected' : ''} aria-label="Mobile preview" onClick={() => setPreviewDevice('mobile')}><Smartphone size={15}/></button></div>
        <button className="closePreview" aria-label="Close preview" onClick={closePreview} autoFocus><X size={18}/></button>
      </header>
      <SlidingTabs
        className="previewScreenTabs"
        ariaLabel="Preview screens"
        activeKey={String(active)}
        onChange={(key) => setActive(Number(key))}
        items={screens.map((screen, index) => ({ key: String(index), label: <><span className="tabNum">{String(index + 1).padStart(2, '0')}</span>{screen.name}</> }))}
      />
      <div className="previewOverlayCanvas">{activeScreen && <ScreenPreview screen={activeScreen} spec={spec} allScreens={screens} activeIndex={active} onNavigate={setActive}/>}</div>
    </div>}

    {spec && <dialog ref={requirementDialog} className="shareDialog requirementDialog" aria-labelledby="requirementTitle">
      <h2 id="requirementTitle">Requirements for {activeScreen?.name}</h2>
      {activeScreen?.requirements?.length ? <>
        <p>{sampleMode ? 'Illustrative sample brief' : 'Passages from the uploaded BRD'}</p>
        {activeScreen.requirements.map((quote, i) => <blockquote key={i}>{quote}</blockquote>)}
      </> : <p>{activeScreen?.requirements ? 'No exact supporting passage was found for this screen.'
        : 'This project was created without requirement links. Generate a new project from the original BRD to see its passages.'}</p>}
      {!!spec.processed_chars && <p>Generation used the first {spec.processed_chars.toLocaleString()} of {spec.total_chars.toLocaleString()} extracted characters.</p>}
      {!!spec.unmapped_requirements?.length && <details><summary>Requirements without a matching screen ({spec.unmapped_requirements.length})</summary>
        {spec.unmapped_requirements.map((quote, i) => <blockquote key={i}>{quote}</blockquote>)}
      </details>}
      <div><button className="headerSample" onClick={() => requirementDialog.current.close()}>Close</button></div>
    </dialog>}
    {spec && <dialog ref={shareDialog} className="shareDialog" aria-labelledby="shareTitle">
      <h2 id="shareTitle">Share preview</h2>
      <p>Anyone with the link can open a copy of these screens and any attached requirement excerpts.</p>
      {['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) &&
        <p>This address opens on this computer. To share across devices, open Briefly at an address your recipient can reach and copy the link there.</p>}
      <input aria-label="Preview link" value={link} readOnly onFocus={event => event.target.select()}/>
      {copyMessage && <p role="status">{copyMessage}</p>}
      <div><button className="headerSample" onClick={() => shareDialog.current.close()}>Close</button>
        <button className="shareButton" onClick={copyLink}>Copy link</button></div>
    </dialog>}
  </main>
}
