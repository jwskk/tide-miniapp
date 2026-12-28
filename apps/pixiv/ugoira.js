'use strict'
// 动图：取帧、保留、播放。

// ----- 取帧 -----
// 潮汐现在只能带 Referer 取图片，拿不到动图的 zip，所以逐张取原图。
// 以后能下载 zip 时只换 fetchFrames：把还缺的每一帧交给 each(n, picture)，缺得太多就报错。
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

async function fetchFrames(source, {todo, each, signal}) {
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
  const queue = [...todo]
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
      playing: false, index: 0, due: 0, bytes: 0, weighed: 0, wanted: !calm.matches})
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
    await tide.cache.show(key('ugoira:' + this.item.id), load, found => { this.source ||= {...found, ext: this.item.frame} }, {fresh: 864e5})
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
      await fetchFrames(this.source, {signal: task.signal, todo: delays.map((_, n) => n).filter(n => !this.frames[n]),
        each: (n, img, bytes) => this.keep(n, img, bytes, task.signal)})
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
  async keep(n, img, bytes, signal) {
    const size = this.size ||= filmSize(img.naturalWidth, img.naturalHeight, this.source.delays.length)
    const frame = await createImageBitmap(img, {resizeWidth: size.w, resizeHeight: size.h, resizeQuality: 'medium'})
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
    const done = this.frames.filter(Boolean).length
    const size = this.weighed >= 3 ? ' · ' + tide.t('ugoira.size', {n: Math.max(1, Math.round(this.bytes / this.weighed * total / 1048576))}) : ''
    $('.film-load b', this.panel).textContent = `${total ? Math.floor(done / total * 100) : 0}%${size}`
  }
  release() {
    this.task?.abort()
    this.playing = false
    this.frames.forEach(frame => frame?.close())
    Object.assign(this, {frames: [], order: null, bytes: 0, weighed: 0})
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
