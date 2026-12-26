const prefix = 'briefly.project.v1.'
const sharePrefix = '#briefly-v1='
const isText = value => typeof value === 'string'
const textList = value => Array.isArray(value) && value.every(isText)

function validComponent(item) {
  if (!item || !isText(item.type)) return false
  return ['title', 'text', 'label', 'value', 'change', 'placeholder', 'src', 'alt'].every(
    key => item[key] == null || isText(item[key])
  ) && ['columns', 'fields', 'items', 'labels'].every(
    key => item[key] == null || textList(item[key])
  ) && (item.rows == null || (Array.isArray(item.rows) && item.rows.every(textList)))
    && (item.values == null || (Array.isArray(item.values) && item.values.every(Number.isFinite)))
}

function readProject(json) {
  const project = JSON.parse(json)
  const spec = project?.spec
  if (!spec || !isText(spec.application_name) || !isText(spec.summary)
    || (spec.unmapped_requirements != null && !textList(spec.unmapped_requirements))
    || (spec.processed_chars != null && !Number.isSafeInteger(spec.processed_chars))
    || (spec.processed_chars > 0 && (!Number.isSafeInteger(spec.total_chars) || spec.total_chars < spec.processed_chars))
    || !textList(spec.user_roles) || !Array.isArray(spec.screens) || !spec.screens.length
    || !spec.screens.every(screen => screen && isText(screen.id) && isText(screen.name)
      && isText(screen.description) && (screen.requirements == null || textList(screen.requirements))
      && Array.isArray(screen.components)
      && screen.components.every(validComponent))) {
    throw new Error('Invalid project')
  }
  return { spec, sampleMode: project.sampleMode === true }
}

export function saveProject(id, spec, sampleMode) {
  localStorage.setItem(prefix + id, JSON.stringify({ spec, sampleMode, savedAt: Date.now() }))
}

export function savedProjects() {
  const entries = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      try {
        const record = JSON.parse(localStorage.getItem(key))
        if (isText(record?.spec?.application_name)) {
          entries.push({ id: key.slice(prefix.length), name: record.spec.application_name, time: record.savedAt })
        }
      } catch { /* Other projects can still be opened. */ }
    }
  } catch { /* Storage can be unavailable in private browsing. */ }
  return entries.sort((a, b) => b.time - a.time)
}

export function restoreProject(url) {
  const id = url.searchParams.get('project')
  const shared = url.hash.startsWith(sharePrefix)
  if (!id && !shared) return {}
  try {
    const json = shared
      ? new TextDecoder().decode(Uint8Array.from(atob(url.hash.slice(sharePrefix.length)), c => c.charCodeAt(0)))
      : localStorage.getItem(prefix + id)
    const project = readProject(json)
    const screenId = url.searchParams.get('screen')
    const active = Math.max(0, project.spec.screens.findIndex(screen => screen.id === screenId))
    return { ...project, id: shared ? null : id, shared, active }
  } catch {
    return { error: shared ? 'This preview link is incomplete or invalid. Ask for a new link.' : 'This project could not be opened from this browser.' }
  }
}

export function shareLink(spec, sampleMode, active) {
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('screen', spec.screens[active].id)
  const bytes = new TextEncoder().encode(JSON.stringify({ spec, sampleMode }))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  url.hash = sharePrefix + btoa(binary)
  return url.href
}
