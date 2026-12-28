'use strict'
// 动图：取帧、保留、播放。

// ----- 取帧 -----
// fetchFrames 是唯一的入口：把还缺的每一帧交给 each(n, picture)，缺得太多就报错。
// 平时下载网站自己用的 zip，比逐张取原图小好几倍。潮汐 73 没有 tide.file，或 zip 用不了时，逐张取原图。
const flaw = code => Object.assign(new Error(code), {code})
async function fetchFrames(source, options) {
  const {signal} = options
  if (typeof tide.file === 'function' && source.zip && !source.single) {
    for (let turn = 1; ; turn++) {
      try {
        return await fetchZip(source, options)
      } catch (error) {
        signal.throwIfAborted()
        if (['rate', 'verification'].includes(error.code) && turn > 1) throw error
        if (error.code === 'verification') await Site.check(source.zip)
        else if (['network', 'timeout', 'server'].includes(error.code) && turn === 1) await Site.sleep(800)
        else if (['network', 'timeout', 'rate'].includes(error.code)) throw error
        else {
          console.warn('animation zip: ' + (error.code || error.message))
          break
        }
        signal.throwIfAborted()
      }
    }
    source.single = true
    options.onbytes(null)
  }
  return fetchSingles(source, options)
}

// 默认用 1920x1080 的一份：多数不超过 10 MB，也不到 600 那份的两倍。
// 更大的潮汐不缓存，看到大小就断开，改取 600 的，不会两份都下载。
const ZIP_LARGE = 10 * 1048576
async function fetchZip(source, {todo, each, onbytes, signal}) {
  const open = async url => {
    const stop = new AbortController()
    const reply = await Site.file(url, AbortSignal.any([signal, stop.signal]))
    if (reply.status === 429) throw flaw('rate')
    if (reply.status !== 200) throw flaw(reply.status >= 500 ? 'server' : 'refused')
    return {reply, total: Number(reply.headers.get('content-length')) || 0, stop: () => stop.abort()}
  }
  onbytes(0, 0)
  let file = await open(source.zip).catch(error => {
    if (error.code !== 'too_large' || !source.small) throw error
  })
  if (!file || file.total > ZIP_LARGE && source.small) {
    file?.stop()
    file = await open(source.small)
  }
  let bytes = await readAll(file, onbytes)
  signal.throwIfAborted()
  const files = unzip(bytes)
  if (files.size !== source.files.length || !source.files.every(name => files.has(name))) throw flaw('frames of the zip')
  bytes = null
  // 一帧一帧解码、缩小，交出去就放掉。
  for (const n of todo()) {
    await each(n, new Blob([files.get(source.files[n])]), 0)
    signal.throwIfAborted()
    files.delete(source.files[n])
  }
}

// 知道大小就直接写进一整块内存，不在最后再拼一遍。
async function readAll({reply, total}, onbytes) {
  const whole = total ? new Uint8Array(total) : null
  const parts = []
  let got = 0
  try {
    for (const reader = reply.body.getReader(); ;) {
      const {done, value} = await reader.read()
      if (done) break
      if (whole) whole.set(value, got)
      else parts.push(value)
      got += value.length
      onbytes(got, total)
    }
  } catch (error) {
    // 没说大小的文件超过 50 MB 时，潮汐也是中途断开，再试还是一样。
    throw flaw(error instanceof RangeError ? 'length' : got > 49 * 1048576 ? 'too_large' : 'network')
  }
  if (whole && got !== total) throw flaw('length')
  return whole || new Uint8Array(await new Blob(parts).arrayBuffer())
}

// 按末尾的中央目录读，不信中间的头。图片本来就压过，网站是原样存放的；真压缩了就当作用不了。
function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const text = new TextDecoder()
  const files = new Map()
  try {
    let end = bytes.length - 22
    const last = Math.max(0, end - 65535)
    while (end >= last && view.getUint32(end, true) !== 0x06054b50) end--
    if (end < last) throw flaw('not a zip')
    let at = view.getUint32(end + 16, true)
    for (let left = view.getUint16(end + 10, true); left > 0; left--) {
      if (view.getUint32(at, true) !== 0x02014b50) throw flaw('zip directory')
      if (view.getUint16(at + 10, true) !== 0 || view.getUint16(at + 8, true) & 1) throw flaw('zip compression')
      const size = view.getUint32(at + 20, true)
      const named = view.getUint16(at + 28, true)
      const head = view.getUint32(at + 42, true)
      if (view.getUint32(head, true) !== 0x04034b50) throw flaw('zip entry')
      const from = head + 30 + view.getUint16(head + 26, true) + view.getUint16(head + 28, true)
      if (!size || from + size > bytes.length) throw flaw('zip entry')
      files.set(text.decode(bytes.subarray(at + 46, at + 46 + named)), bytes.subarray(from, from + size))
      at += 46 + named + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    }
  } catch (error) {
    throw error.code ? error : flaw('zip damaged')
  }
  return files
}

// ----- 逐张取原图 -----
const frameRoom = make('<div hidden></div>') // 图片要在文档里，潮汐才知道何时停止下载
document.body.append(frameRoom)

function loadFrame(url, signal) {
  return new Promise((done, fail) => {
    const img = new Image()
    // 排在眼前的图片之后，和看不见的图片合计最多占四个名额。
    const job = {far: () => 2, go: () => { img.src = Site.image(url) }}
    const end = (settle, value) => {
      Slots.drop(job)
      signal.removeEventListener('abort', stop)
      img.onload = img.onerror = null
      settle(value)
    }
    const drop = () => {
      img.removeAttribute('src')
      img.remove()
    }
    const stop = () => {
      drop()
      end(fail, signal.reason)
    }
    img.onload = () => end(done, {img, drop, bytes: performance.getEntriesByName(img.src).at(-1)?.encodedBodySize || 0})
    img.onerror = () => {
      drop()
      end(fail, new Error('frame'))
    }
    signal.addEventListener('abort', stop)
    frameRoom.append(img)
    Slots.add(job)
  })
}

async function fetchSingles(source, {todo, each, signal}) {
  const stop = new AbortController()
  const either = AbortSignal.any([signal, stop.signal])
  const lost = n => Object.assign(new Error('frames'), {code: 'frames', lost: n})
  const take = async (n, ext) => {
    const frame = await loadFrame(`${source.base}${n}.${ext}`, either)
    try {
      await each(n, frame.img, frame.bytes)
    } finally {
      frame.drop()
    }
  }
  const queue = todo()
  // 扩展名以网站给的为准，没给就用一帧试出来；第一帧坏了再用下一帧试。
  probe: for (const n of source.ext ? [] : queue.slice(0, 2)) {
    for (const wait of [0, 600]) {
      await Site.sleep(wait)
      for (const ext of ['jpg', 'png', 'gif']) {
        try {
          await take(n, ext)
          source.ext = ext
          queue.splice(queue.indexOf(n), 1)
          break probe
        } catch {
          either.throwIfAborted()
        }
      }
    }
  }
  if (!source.ext) throw lost(queue.length)
  const most = Math.max(2, Math.floor(source.delays.length * 0.1))
  let missing = 0
  const worker = async () => {
    while (queue.length) {
      const n = queue.shift()
      for (const wait of [0, 600, 1800]) {
        if (wait) await Site.sleep(wait)
        either.throwIfAborted()
        try {
          await take(n, source.ext)
          break
        } catch {
          either.throwIfAborted()
          if (wait === 1800 && ++missing > most) {
            stop.abort(lost(missing))
            throw lost(missing)
          }
        }
      }
    }
  }
  await Promise.all([1, 2, 3, 4].map(worker))
}

// ----- 播放 -----
// 所有帧合计最多三千二百万像素（约 128 MB），超出就把每帧缩小；也不保留超过屏幕两倍精度的部分。
const FILM_PIXELS = 32e6
function filmSize(w, h, count) {
  const sharp = Math.min(devicePixelRatio || 1, 2)
  const k = Math.min(1, Math.min(innerWidth / w, innerHeight / h) * sharp, Math.sqrt(FILM_PIXELS / (w * h * count)))
  return {w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k))}
}

// wanted 是用户的意思（自动开始，或取消、暂停过），是否真的在动还要看页面在不在眼前。
class Film {
  static all = new Set()
  constructor(page, reel, item, onfull) {
    Object.assign(this, {page, reel, item, source: null, frames: [], order: null, size: null, error: null, task: null,
      playing: false, index: 0, due: 0, bytes: 0, weighed: 0, got: null, total: 0, wanted: !calm.matches})
    this.canvas = make('<canvas class="film" hidden></canvas>')
    this.panel = make(`<div class="film-panel">
      <button class="film-play">${icon('play')}${icon('retry')}</button><p class="film-note"></p>
      <div class="film-load" role="status">${ring}<b></b><button>${esc(tide.t('cancel'))}</button></div>
      <button class="film-full" aria-label="${esc(tide.t('ugoira.full'))}">${icon('full')}</button></div>`)
    $('.film-play', this.panel).addEventListener('click', () => this.want(true))
    $('.film-load button', this.panel).addEventListener('click', () => this.want(false))
    $('.film-full', this.panel).addEventListener('click', onfull)
    Film.all.add(this)
    this.back()
    this.meta().catch(() => {}).finally(() => this.update())
  }
  // 画面和按钮在作品页和全屏之间搬动，播放不中断。
  mount(picture, buttons) {
    picture.append(this.canvas)
    buttons.append(this.panel)
  }
  back() {
    this.mount(this.reel.slides[0].el, this.reel.el)
  }
  get active() {
    return Film.all.has(this) && !this.page.covered && !document.hidden
  }
  async meta() {
    if (this.source) return
    const load = () => Site.ugoira(this.item, Session.user)
    await tide.cache.show(key('film:' + this.item.id), load, found => { this.source ||= {...found, ext: this.item.frame} }, {fresh: 864e5})
  }
  want(yes) {
    this.wanted = yes
    if (yes) this.error = null
    this.update()
  }
  tap() {
    if (!this.order) return false
    this.want(!this.playing)
    return true
  }
  update() {
    const go = this.active && this.wanted && !this.error
    if (!go) {
      this.task?.abort()
      this.playing = false
      cancelAnimationFrame(this.raf)
    } else if (this.order) this.play()
    // 封面先出来，再开始取帧。
    else if (this.reel.slides[0].settled()) this.download()
    this.show()
  }
  async download() {
    if (this.task) return
    const task = this.task = new AbortController()
    // 只留最近两个动图的帧；更早的放掉，回去时从潮汐的缓存里取。
    Film.all.delete(this)
    Film.all.add(this)
    ;[...Film.all].filter(film => film.frames.length).slice(0, -2).forEach(film => film !== this && film.release())
    try {
      performance.setResourceTimingBufferSize(2000)
      await this.meta()
      task.signal.throwIfAborted()
      const {delays} = this.source
      await fetchFrames(this.source, {signal: task.signal, todo: () => delays.map((_, n) => n).filter(n => !this.frames[n]),
        each: (n, picture, bytes) => this.keep(n, picture, bytes, task.signal),
        // zip 的进度按字节算，每次都从头来；null 表示改成了逐张。
        onbytes: (got, total) => {
          Object.assign(this, {got, total})
          this.show()
        }})
      task.signal.throwIfAborted()
      // 个别帧没拿到，用前一帧顶替。
      let last = this.frames.findIndex(Boolean)
      this.order = delays.map((_, n) => last = this.frames[n] ? n : last)
      this.index = 0
    } catch (error) {
      if (!task.signal.aborted) {
        if (await sessionDoubt(error)) return
        this.error = error
      }
    } finally {
      this.task = null
      if (Film.all.has(this)) this.update()
    }
  }
  async keep(n, picture, bytes, signal) {
    if (!this.size) {
      const whole = await createImageBitmap(picture)
      this.size = filmSize(whole.width, whole.height, this.source.delays.length)
      whole.close()
    }
    const size = this.size
    const frame = await createImageBitmap(picture, {resizeWidth: size.w, resizeHeight: size.h, resizeQuality: 'medium'})
    if (signal.aborted) return frame.close()
    this.frames[n] = frame
    if (bytes) {
      this.bytes += bytes
      this.weighed++
    }
    this.show()
  }
  play() {
    if (this.playing) return
    this.playing = true
    this.due = 0
    if (!this.canvas.width || this.canvas.width !== this.size.w) Object.assign(this.canvas, {width: this.size.w, height: this.size.h})
    this.paint()
    const tick = now => {
      if (!this.playing) return
      this.raf = requestAnimationFrame(tick)
      const {delays} = this.source
      // 刚开始或停顿很久以后重新计时，不追赶。
      if (!this.due || now - this.due > 1000) this.due = now + delays[this.index]
      if (now < this.due) return
      while (now >= this.due) {
        this.index = (this.index + 1) % delays.length
        this.due += delays[this.index]
      }
      this.paint()
    }
    this.raf = requestAnimationFrame(tick)
  }
  paint() {
    const {w, h} = this.size
    const pen = this.canvas.getContext('2d')
    pen.fillStyle = '#fff'
    pen.fillRect(0, 0, w, h)
    pen.drawImage(this.frames[this.order[this.index]], 0, 0)
  }
  show() {
    const total = this.source?.delays.length
    const state = this.error ? 'failed' : this.order ? this.playing || !this.active && this.wanted ? 'playing' : 'paused' : this.wanted ? 'loading' : 'idle'
    this.panel.dataset.film = state
    this.canvas.hidden = !this.order
    $('.film-play', this.panel).setAttribute('aria-label', state === 'failed' ? tide.t('retry') : tide.t('ugoira.play'))
    const note = $('.film-note', this.panel)
    note.textContent = state === 'failed' ? this.error.code === 'frames' ? tide.t('ugoira.lost', {n: this.error.lost}) : reason(this.error)
      : total ? tide.t('ugoira.facts', {n: total, s: (this.source.delays.reduce((a, b) => a + b, 0) / 1000).toFixed(1)}) : ''
    if (state !== 'loading') return
    const label = $('.film-load b', this.panel)
    if (this.got != null) {
      const size = n => (n / 1048576).toFixed(1) + ' MB'
      label.textContent = this.total ? `${Math.floor(this.got / this.total * 100)}% · ${size(this.total)}` : this.got ? size(this.got) : '0%'
      return
    }
    const done = this.frames.filter(Boolean).length
    const size = this.weighed >= 3 ? ' · ' + tide.t('ugoira.size', {n: Math.max(1, Math.round(this.bytes / this.weighed * total / 1048576))}) : ''
    label.textContent = `${total ? Math.floor(done / total * 100) : 0}%${size}`
  }
  release() {
    this.task?.abort()
    this.playing = false
    this.frames.forEach(frame => frame?.close())
    Object.assign(this, {frames: [], order: null, bytes: 0, weighed: 0, got: null})
    this.canvas.width = 0
  }
  close() {
    Film.all.delete(this)
    this.release()
    this.canvas.remove()
    this.panel.remove()
  }
}

document.addEventListener('visibilitychange', () => Film.all.forEach(film => film.update()))
