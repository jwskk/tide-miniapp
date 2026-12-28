'use strict'
// 作品页里的横向翻页图，以及全屏看图。两处都先用小图垫底，清晰的图到了再盖上去。

// 一页里的两层图。只有正在看的那页才装清晰的图。
function makeSlide(cls) {
  const el = make(`<div class="slide ${cls}"></div>`)
  let small, large
  return {
    el,
    // loaded：这一页有图可看以后才去装旁边的页。
    show(sheet, sharp, loaded) {
      if (!small && sheet.small) {
        small = Pics.make([sheet.small], sheet.large ? 'quiet' : '')
        el.prepend(small)
      }
      if (small) {
        small.onready = loaded
        if (small.classList.contains('ready')) loaded?.()
        Pics.start(small)
      }
      if (!sharp || !sheet.large) return
      if (!large) {
        large = Pics.make([sheet.large], 'sharp')
        el.append(large)
      }
      Pics.start(large)
    },
    hide() {
      if (small) Pics.stop(small)
      if (large) Pics.stop(large)
    },
  }
}

class Reel {
  constructor(host, item, onopen) {
    this.slides = []
    this.index = 0
    this.el = make(`<div class="reel-box"><div class="reel" style="aspect-ratio:${clamp(item.w / item.h, 0.62, 2.2)}"></div><span class="count" hidden></span></div>`)
    this.track = $('.reel', this.el)
    host.append(this.el)
    this.count = item.pages
    this.set([{small: item.thumb, large: '', w: item.w, h: item.h}])
    this.track.addEventListener('scroll', () => {
      const index = clamp(Math.round(this.track.scrollLeft / (this.track.clientWidth || 1)), 0, this.sheets.length - 1)
      if (index !== this.index) this.draw(index)
    }, {passive: true})
    this.track.addEventListener('click', event => {
      const failed = event.target.closest('.pic.failed')
      if (failed) return Pics.retry(failed)
      if (this.sheets[0].large) onopen(this.index)
    })
    // 旋转屏幕或改变窗口宽度时留在同一页。
    this.watcher = new ResizeObserver(() => this.go(this.index))
    this.watcher.observe(this.track)
  }
  set(sheets) {
    this.sheets = sheets
    for (let i = this.slides.length; i < sheets.length; i++) {
      const slide = makeSlide('')
      slide.el.setAttribute('role', 'button')
      slide.el.setAttribute('aria-label', tide.t('page', {n: i + 1}))
      this.slides.push(slide)
      this.track.append(slide.el)
    }
    this.draw(this.index)
  }
  draw(index) {
    this.index = index
    this.slides.forEach((slide, i) => { if (Math.abs(i - index) > 2) slide.hide() })
    this.slides[index].show(this.sheets[index], true, () => {
      if (this.index === index) for (const i of [index + 1, index - 1]) this.slides[i]?.show(this.sheets[i], false)
    })
    const badge = $('.count', this.el)
    badge.hidden = this.count < 2
    badge.textContent = `${index + 1} / ${this.count}`
  }
  go(index) {
    const left = index * this.track.clientWidth
    if (Math.abs(this.track.scrollLeft - left) > 1) this.track.scrollTo({left, behavior: 'instant'})
  }
  close() {
    this.watcher.disconnect()
    this.slides.forEach(slide => slide.hide())
  }
}

// ----- 全屏看图 -----
// 手势全部由 Pointer 事件算出：双指缩放以手指中点为准，放大后拖动，原始大小时左右翻页、下滑关闭。
const MAX = 5
const Viewer = {
  open(sheets, index, onclose) {
    const el = make(`<div class="viewer" role="dialog" aria-modal="true" aria-label="${esc(tide.t('viewer'))}">
      <div class="stage"></div>
      <div class="viewer-bar"><button class="round" data-act="back" aria-label="${esc(tide.t('close'))}">${icon('close')}</button><span class="num"></span></div></div>`)
    const view = this.view = {el, stage: $('.stage', el), sheets, index, slides: new Map(), scale: 1, x: 0, y: 0, pull: 0, drop: 0}
    const color = document.createElement('meta')
    color.name = 'theme-color'
    color.content = '#000000'
    document.head.append(color)
    this.bind(view)
    push({el, overlay: true, destroy: () => {
      color.remove()
      clearTimeout(view.tapTimer)
      removeEventListener('resize', view.resize)
      removeEventListener('keydown', view.keys)
      view.slides.forEach(slide => slide.hide())
      el.remove()
      this.view = null
      onclose(view.index)
    }})
    this.turn(view, index)
  },

  size: view => ({w: view.stage.clientWidth, h: view.stage.clientHeight}),
  // 图片在原始大小时占的宽高，以及放大后能拖动的范围。
  limits(view, scale = view.scale) {
    const {w, h} = this.size(view)
    const sheet = view.sheets[view.index]
    const fit = Math.min(w / sheet.w, h / sheet.h)
    return {x: Math.max(0, (sheet.w * fit * scale - w) / 2), y: Math.max(0, (sheet.h * fit * scale - h) / 2)}
  },

  turn(view, index) {
    view.index = index
    Object.assign(view, {scale: 1, x: 0, y: 0, pull: 0, drop: 0})
    for (const [i, slide] of view.slides) if (Math.abs(i - index) > 1) {
      slide.hide()
      slide.el.remove()
      view.slides.delete(i)
    }
    for (const i of [index, index + 1, index - 1]) {
      if (!view.sheets[i]) continue
      let slide = view.slides.get(i)
      if (!slide) {
        slide = makeSlide('full')
        view.slides.set(i, slide)
        view.stage.append(slide.el)
      }
      slide.show(view.sheets[i], i === index)
    }
    $('.num', view.el).textContent = view.sheets.length > 1 ? `${index + 1} / ${view.sheets.length}` : ''
    this.paint(view)
  },

  paint(view) {
    const {w, h} = this.size(view)
    for (const [i, slide] of view.slides) {
      const mine = i === view.index
      const shrink = mine ? 1 - Math.min(0.25, view.drop / h / 2) : 1
      const x = (i - view.index) * (w + 16) + view.pull + (mine ? view.x : 0)
      slide.el.style.transform = `translate3d(${x}px, ${mine ? view.y + view.drop : 0}px, 0) scale(${mine ? view.scale * shrink : 1})`
    }
    view.el.style.setProperty('--shade', String(1 - Math.min(0.75, view.drop / h * 1.6)))
  },

  // 松手后的收尾动作带过渡，跟手时没有。
  glide(view, change) {
    view.el.classList.add('glide')
    change()
    this.paint(view)
    clearTimeout(view.glideTimer)
    view.glideTimer = setTimeout(() => view.el.classList.remove('glide'), 320)
  },

  zoom(view, scale, px, py) {
    // 让手指下的那一点留在原处。
    view.x = px - (px - view.x) * scale / view.scale
    view.y = py - (py - view.y) * scale / view.scale
    view.scale = scale
    const edge = this.limits(view)
    view.x = clamp(view.x, -edge.x, edge.x)
    view.y = clamp(view.y, -edge.y, edge.y)
  },

  bind(view) {
    const stage = view.stage
    const points = new Map()
    let from = null
    let mode = ''
    let lastTap = null
    let trail = []
    const soft = (value, edge) => Math.abs(value) <= edge ? value : Math.sign(value) * (edge + (Math.abs(value) - edge) * 0.35)
    const middle = () => {
      const [a, b] = [...points.values()]
      const box = stage.getBoundingClientRect()
      return {gap: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        x: (a.x + b.x) / 2 - box.left - box.width / 2, y: (a.y + b.y) / 2 - box.top - box.height / 2}
    }
    const begin = () => {
      const [point] = points.values()
      from = {x: view.x, y: view.y, scale: view.scale, px: point.x, py: point.y, ...(points.size === 2 ? {mid: middle()} : {})}
      trail = []
    }

    stage.addEventListener('pointerdown', event => {
      if (points.size >= 2 || (event.pointerType === 'mouse' && event.button)) return
      try {
        stage.setPointerCapture(event.pointerId)
      } catch {} // 手指可能已经离开
      view.el.classList.remove('glide')
      points.set(event.pointerId, {x: event.clientX, y: event.clientY})
      if (points.size === 2) {
        mode = 'pinch'
        view.pull = view.drop = 0
        clearTimeout(view.tapTimer)
        lastTap = null
      } else mode = ''
      begin()
    })

    stage.addEventListener('pointermove', event => {
      const point = points.get(event.pointerId)
      if (!point) return
      point.x = event.clientX
      point.y = event.clientY
      if (mode === 'pinch') {
        if (points.size < 2) return
        const now = middle()
        const raw = from.scale * now.gap / from.mid.gap
        view.scale = raw < 1 ? 1 - (1 - raw) * 0.5 : raw > MAX ? MAX + (raw - MAX) * 0.2 : raw
        view.x = now.x - (from.mid.x - from.x) * view.scale / from.scale
        view.y = now.y - (from.mid.y - from.y) * view.scale / from.scale
        return this.paint(view)
      }
      const dx = event.clientX - from.px
      const dy = event.clientY - from.py
      if (!mode) {
        if (Math.hypot(dx, dy) < 8) return
        mode = view.scale > 1.01 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'page' : dy > 0 ? 'close' : 'none'
        clearTimeout(view.tapTimer)
        lastTap = null
      }
      trail.push({x: event.clientX, y: event.clientY, t: event.timeStamp})
      if (trail.length > 5) trail.shift()
      if (mode === 'pan') {
        const edge = this.limits(view)
        view.x = soft(from.x + dx, edge.x)
        view.y = soft(from.y + dy, edge.y)
      } else if (mode === 'page') {
        view.pull = view.sheets[view.index - Math.sign(dx)] ? dx : dx * 0.3
      } else if (mode === 'close') view.drop = Math.max(0, dy)
      this.paint(view)
    })

    const speed = () => {
      const [a, b] = [trail[0], trail.at(-1)]
      const time = b?.t - a?.t
      return time > 0 ? {x: (b.x - a.x) / time, y: (b.y - a.y) / time} : {x: 0, y: 0}
    }
    const finish = (event, cancelled) => {
      if (!points.delete(event.pointerId)) return
      if (points.size) {
        // 双指抬起一只后，剩下的手指接着拖动。
        mode = view.scale > 1.01 ? 'pan' : 'none'
        return begin()
      }
      const v = cancelled ? {x: 0, y: 0} : speed()
      if (mode === 'pinch' || mode === 'pan' || view.scale !== 1 && mode === 'none') {
        this.glide(view, () => {
          const scale = clamp(view.scale, 1, MAX)
          view.x *= scale / view.scale
          view.y *= scale / view.scale
          view.scale = scale
          const edge = this.limits(view)
          view.x = clamp(view.x + (mode === 'pan' ? v.x * 140 : 0), -edge.x, edge.x)
          view.y = clamp(view.y + (mode === 'pan' ? v.y * 140 : 0), -edge.y, edge.y)
        })
      } else if (mode === 'page') {
        const step = -Math.sign(view.pull)
        const far = Math.abs(view.pull) > this.size(view).w * 0.22 || Math.abs(v.x) > 0.45 && Math.sign(v.x) === -step
        if (!cancelled && far && view.sheets[view.index + step]) this.step(view, step)
        else this.glide(view, () => { view.pull = 0 })
      } else if (mode === 'close') {
        if (!cancelled && (view.drop > 110 || v.y > 0.6 && view.drop > 24)) goBack()
        else this.glide(view, () => { view.drop = 0 })
      } else if (!mode && !cancelled) tap(event)
      mode = ''
    }
    stage.addEventListener('pointerup', event => finish(event, false))
    stage.addEventListener('pointercancel', event => finish(event, true))
    // 老一点的 WebKit 仍会把双指当成网页缩放。
    for (const type of ['touchmove', 'gesturestart']) stage.addEventListener(type, event => event.preventDefault(), {passive: false})

    const tap = event => {
      const failed = document.elementFromPoint(event.clientX, event.clientY)?.closest('.pic.failed')
      if (failed) return Pics.retry(failed)
      const again = lastTap && event.timeStamp - lastTap.t < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 40
      if (again) {
        clearTimeout(view.tapTimer)
        lastTap = null
        const box = stage.getBoundingClientRect()
        const zoomed = view.scale > 1.01
        return this.glide(view, () => this.zoom(view, zoomed ? 1 : 2.5,
          event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2))
      }
      lastTap = {t: event.timeStamp, x: event.clientX, y: event.clientY}
      view.tapTimer = setTimeout(() => view.el.classList.toggle('bare'), 310)
    }

    view.resize = () => {
      Object.assign(view, {scale: 1, x: 0, y: 0, pull: 0, drop: 0})
      this.paint(view)
    }
    view.keys = event => {
      if (stack.at(-1)?.el !== view.el) return
      if (event.key === 'Escape') goBack()
      const step = {ArrowRight: 1, ArrowLeft: -1}[event.key]
      if (step && view.sheets[view.index + step]) this.step(view, step)
    }
    addEventListener('resize', view.resize)
    addEventListener('keydown', view.keys)
  },

  // 先把新的一页设为中心，再从手指松开的位置滑过去。
  step(view, step) {
    const pull = view.pull + step * (this.size(view).w + 16)
    view.el.classList.remove('glide')
    this.turn(view, view.index + step)
    view.pull = pull
    this.paint(view)
    view.stage.getBoundingClientRect()
    this.glide(view, () => { view.pull = 0 })
  },
}
