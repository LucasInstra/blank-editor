import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Crop,
  FlipHorizontal,
  FlipVertical,
  Lock,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { useModalFocus } from '../../lib/useModalFocus'
import { useT } from '../../lib/i18n'
import {
  ADJUSTMENT_CONTROLS,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_CROP,
  IMAGE_PRESETS,
  MAX_OUTPUT_EDGE,
  MIN_CROP,
  adjustmentsEqual,
  cropPixelRect,
  fitDimensions,
  flipCrop,
  initialOutputDimensions,
  loadImageForEditing,
  normalizeAdjustments,
  normalizeCrop,
  renderEditedImage,
  renderImagePreview,
  rotateCrop,
  rotateDimensions,
} from '../../lib/imageEditor'

const controlButton =
  'flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 sm:h-8 sm:min-w-8 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50'
const controlBorder = 'border-zinc-200 dark:border-zinc-700'
const activeBorder =
  'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/60 dark:bg-blue-500/10 dark:text-blue-300'

const CROP_HANDLES = [
  { id: 'nw', className: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize' },
  { id: 'n', className: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize' },
  { id: 'ne', className: 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize' },
  { id: 'e', className: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize' },
  { id: 'se', className: 'bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize' },
  { id: 's', className: 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 cursor-ns-resize' },
  { id: 'sw', className: 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize' },
  { id: 'w', className: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize' },
]

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function clampDimension(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 1
  return clamp(Math.round(number), 1, MAX_OUTPUT_EDGE)
}

export default function ImageEditorDialog({ src, alt = '', onApply, onRemove, onClose }) {
  const t = useT()
  const [image, setImage] = useState(null)
  const [loadState, setLoadState] = useState('loading')
  const [error, setError] = useState('')
  const [rotation, setRotation] = useState(0)
  const [flipX, setFlipX] = useState(false)
  const [flipY, setFlipY] = useState(false)
  const [adjustments, setAdjustments] = useState(DEFAULT_ADJUSTMENTS)
  const [crop, setCropState] = useState(DEFAULT_CROP)
  const [width, setWidth] = useState(1)
  const [height, setHeight] = useState(1)
  const [widthDraft, setWidthDraft] = useState('1')
  const [heightDraft, setHeightDraft] = useState('1')
  const [locked, setLocked] = useState(true)
  const [applying, setApplying] = useState(false)
  const canvasRef = useRef(null)
  const previewRef = useRef(null)
  const dragRef = useRef(null)
  const cropRef = useRef(DEFAULT_CROP)
  const dialogRef = useModalFocus(onClose)

  const setDimensions = (w, h) => {
    setWidth(w)
    setHeight(h)
    setWidthDraft(String(w))
    setHeightDraft(String(h))
  }

  const setCrop = (next) => {
    const normalized = normalizeCrop(next)
    cropRef.current = normalized
    setCropState(normalized)
    return normalized
  }

  useEffect(() => {
    let cancelled = false
    loadImageForEditing(src)
      .then((loaded) => {
        if (cancelled) return
        const dims = initialOutputDimensions(loaded)
        setImage(loaded)
        setDimensions(dims.width, dims.height)
        setLoadState('ready')
      })
      .catch(() => {
        if (cancelled) return
        setLoadState('error')
        setError(t('image.loadError'))
      })
    return () => {
      cancelled = true
    }
  }, [src, t])

  // Throttle preview canvas redraws to animation frames so rapid slider drags stay smooth.
  useEffect(() => {
    if (!image || !canvasRef.current) return undefined
    let cancelled = false
    const frame = requestAnimationFrame(() => {
      if (cancelled || !canvasRef.current) return
      try {
        renderImagePreview(canvasRef.current, image, {
          rotation,
          flipX,
          flipY,
          adjustments,
          maxEdge: 1100,
        })
      } catch (err) {
        console.error('Image preview failed', err)
        if (!cancelled) setError(t('image.loadError'))
      }
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [image, rotation, flipX, flipY, adjustments, t])

  const natural = image
    ? { width: image.naturalWidth || image.width, height: image.naturalHeight || image.height }
    : { width: 1, height: 1 }
  const oriented = rotateDimensions(natural.width, natural.height, rotation)
  const cropPixels = cropPixelRect(crop, oriented.width, oriented.height)
  const cropAspect = cropPixels.width / Math.max(1, cropPixels.height)

  const syncOutputToCrop = (nextCrop, orientedDims = oriented) => {
    const rect = cropPixelRect(nextCrop, orientedDims.width, orientedDims.height)
    const fit = fitDimensions(rect.width, rect.height, MAX_OUTPUT_EDGE)
    setDimensions(fit.width, fit.height)
  }

  const handleRotate = (clockwise) => {
    if (!image) return
    const direction = clockwise ? 'cw' : 'ccw'
    // Because drawTransformed applies flip outside rotate (F * R), rotating the
    // displayed image clockwise when mirrored on a single axis corresponds to R(-90).
    const mirrored = flipX !== flipY
    const step = clockwise ? (mirrored ? 270 : 90) : mirrored ? 90 : 270
    const nextRotation = (rotation + step) % 360
    const nextOriented = rotateDimensions(natural.width, natural.height, nextRotation)
    const nextCrop = rotateCrop(cropRef.current, direction)
    setRotation(nextRotation)
    setCrop(nextCrop)
    syncOutputToCrop(nextCrop, nextOriented)
  }

  const handleFlip = (axis) => {
    if (axis === 'x') setFlipX((value) => !value)
    else setFlipY((value) => !value)
    setCrop(flipCrop(cropRef.current, axis))
  }

  const resetCrop = () => {
    const next = setCrop(DEFAULT_CROP)
    syncOutputToCrop(next)
  }

  const resetAll = () => {
    if (!image) return
    setRotation(0)
    setFlipX(false)
    setFlipY(false)
    setAdjustments(DEFAULT_ADJUSTMENTS)
    const next = setCrop(DEFAULT_CROP)
    syncOutputToCrop(next, { width: natural.width, height: natural.height })
    setError('')
  }

  const commitWidth = (raw) => {
    if (!String(raw).trim()) {
      setWidthDraft(String(width))
      return
    }
    let nextW = clampDimension(raw)
    if (locked) {
      let nextH = Math.round(nextW / cropAspect)
      if (nextH > MAX_OUTPUT_EDGE) {
        nextH = MAX_OUTPUT_EDGE
        nextW = clampDimension(nextH * cropAspect)
      } else if (nextH < 1) {
        nextH = 1
      }
      setDimensions(nextW, nextH)
    } else {
      setDimensions(nextW, height)
    }
  }

  const commitHeight = (raw) => {
    if (!String(raw).trim()) {
      setHeightDraft(String(height))
      return
    }
    let nextH = clampDimension(raw)
    if (locked) {
      let nextW = Math.round(nextH * cropAspect)
      if (nextW > MAX_OUTPUT_EDGE) {
        nextW = MAX_OUTPUT_EDGE
        nextH = clampDimension(nextW / cropAspect)
      } else if (nextW < 1) {
        nextW = 1
      }
      setDimensions(nextW, nextH)
    } else {
      setDimensions(width, nextH)
    }
  }

  const updateAdjustment = (id, value) => {
    setAdjustments((previous) => normalizeAdjustments({ ...previous, [id]: value }))
  }

  const applyPreset = (preset) => {
    setAdjustments(normalizeAdjustments(preset.values))
  }

  const pointFromEvent = (event) => {
    const rect = previewRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    }
  }

  const handlePointerDown = (event) => {
    if (!image || loadState !== 'ready' || event.button !== 0) return
    const point = pointFromEvent(event)
    if (!point) return
    const current = cropRef.current
    const handle =
      event.target instanceof HTMLElement ? event.target.dataset?.handle || null : null
    const inside =
      point.x >= current.x &&
      point.x <= current.x + current.width &&
      point.y >= current.y &&
      point.y <= current.y + current.height
    const mode = handle ? 'resize' : inside ? 'move' : 'new'
    dragRef.current = {
      mode,
      handle,
      startPoint: point,
      startCrop: { ...current },
      moved: false,
    }
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handlePointerMove = (event) => {
    const drag = dragRef.current
    if (!drag) return
    const point = pointFromEvent(event)
    if (!point) return
    const deltaX = Math.abs(point.x - drag.startPoint.x)
    const deltaY = Math.abs(point.y - drag.startPoint.y)
    if (!drag.moved) {
      if (deltaX <= 0.005 && deltaY <= 0.005) return
      drag.moved = true
    }
    const start = drag.startCrop
    let next
    if (drag.mode === 'move') {
      const dx = point.x - drag.startPoint.x
      const dy = point.y - drag.startPoint.y
      next = {
        x: clamp(start.x + dx, 0, 1 - start.width),
        y: clamp(start.y + dy, 0, 1 - start.height),
        width: start.width,
        height: start.height,
      }
    } else if (drag.mode === 'new') {
      const x0 = Math.min(drag.startPoint.x, point.x)
      const x1 = Math.max(drag.startPoint.x, point.x)
      const y0 = Math.min(drag.startPoint.y, point.y)
      const y1 = Math.max(drag.startPoint.y, point.y)
      next = {
        x: x0,
        y: y0,
        width: Math.max(MIN_CROP, x1 - x0),
        height: Math.max(MIN_CROP, y1 - y0),
      }
    } else {
      let left = start.x
      let top = start.y
      let right = start.x + start.width
      let bottom = start.y + start.height
      const dx = point.x - drag.startPoint.x
      const dy = point.y - drag.startPoint.y
      const handle = drag.handle || ''
      if (handle.includes('w')) left = clamp(start.x + dx, 0, right - MIN_CROP)
      if (handle.includes('e')) right = clamp(right + dx, left + MIN_CROP, 1)
      if (handle.includes('n')) top = clamp(start.y + dy, 0, bottom - MIN_CROP)
      if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_CROP, 1)
      next = { x: left, y: top, width: right - left, height: bottom - top }
    }
    setCrop(next)
  }

  const handlePointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag || !drag.moved) return
    if (drag.mode === 'move') return
    syncOutputToCrop(cropRef.current)
  }

  const handleApply = async () => {
    if (!image || applying || loadState !== 'ready') return
    setApplying(true)
    setError('')
    try {
      const result = await renderEditedImage(image, {
        width,
        height,
        crop: cropRef.current,
        rotation,
        flipX,
        flipY,
        adjustments,
      })
      onApply?.(result.dataUrl, { width: result.width, height: result.height })
    } catch (err) {
      console.error('Image edit failed', err)
      setError(t('image.loadError'))
      setApplying(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('image.editorTitle')}
    >
      <button
        type="button"
        aria-label={t('confirm.closeDialog')}
        className="absolute inset-0 bg-zinc-950/45 backdrop-blur-[1px] dark:bg-black/65"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex max-h-[92dvh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2.5 sm:px-5 sm:py-3.5 dark:border-zinc-800">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50">
              {t('image.editorTitle')}
            </h2>
            {alt?.trim() && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{alt}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('confirm.closeDialog')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 sm:h-8 sm:w-8 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X size={17} />
          </button>
        </div>

        {loadState === 'error' ? (
          <div className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
            <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
              {error || t('image.loadError')}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t('common.close')}
            </button>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto overscroll-contain md:grid-cols-[minmax(0,1fr)_270px] md:overflow-hidden">
            <div className="flex min-h-[160px] shrink-0 items-center justify-center bg-zinc-100 p-3 sm:min-h-[220px] sm:p-4 md:min-h-[260px] md:max-h-[70vh] md:overflow-auto dark:bg-zinc-950/60">
              {loadState === 'loading' || !image ? (
                <div className="text-sm text-zinc-500 dark:text-zinc-400">{t('app.loading')}</div>
              ) : (
                <div
                  ref={previewRef}
                  data-testid="image-editor-preview"
                  className="relative inline-block max-w-full touch-none rounded-lg select-none"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                >
                  <canvas
                    ref={canvasRef}
                    className="block max-h-[40vh] max-w-full rounded-lg sm:max-h-[46vh] md:max-h-[54vh]"
                  />
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
                    <div
                      className="absolute"
                      style={{
                        left: `${crop.x * 100}%`,
                        top: `${crop.y * 100}%`,
                        width: `${crop.width * 100}%`,
                        height: `${crop.height * 100}%`,
                        boxShadow: '0 0 0 9999px rgba(9,9,11,0.5)',
                      }}
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute border border-white shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.width * 100}%`,
                      height: `${crop.height * 100}%`,
                    }}
                  >
                    {CROP_HANDLES.map((handle) => (
                      <span
                        key={handle.id}
                        data-handle={handle.id}
                        aria-hidden="true"
                        className={clsx(
                          'pointer-events-auto absolute h-3 w-3 rounded-sm border border-zinc-400 bg-white shadow-sm after:absolute after:-inset-1.5 after:content-[""] dark:border-zinc-500',
                          handle.className
                        )}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex min-h-0 flex-col gap-4 border-t border-zinc-100 p-3 sm:p-4 md:overflow-y-auto md:border-t-0 md:border-l dark:border-zinc-800">
              <section>
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                  Transform
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={t('image.rotateLeft')}
                    title={t('image.rotateLeft')}
                    onClick={() => handleRotate(false)}
                    className={clsx(controlButton, controlBorder)}
                  >
                    <RotateCcw size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={t('image.rotateRight')}
                    title={t('image.rotateRight')}
                    onClick={() => handleRotate(true)}
                    className={clsx(controlButton, controlBorder)}
                  >
                    <RotateCw size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={t('image.flipHorizontal')}
                    title={t('image.flipHorizontal')}
                    aria-pressed={flipX}
                    onClick={() => handleFlip('x')}
                    className={clsx(controlButton, flipX ? activeBorder : controlBorder)}
                  >
                    <FlipHorizontal size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={t('image.flipVertical')}
                    title={t('image.flipVertical')}
                    aria-pressed={flipY}
                    onClick={() => handleFlip('y')}
                    className={clsx(controlButton, flipY ? activeBorder : controlBorder)}
                  >
                    <FlipVertical size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={t('image.clearCrop')}
                    title={t('image.clearCrop')}
                    onClick={resetCrop}
                    className={clsx(controlButton, controlBorder)}
                  >
                    <Crop size={15} />
                  </button>
                </div>
              </section>

              <section>
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                  {t('image.dimensions')}
                </div>
                <div className="flex items-center gap-2">
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">Width</span>
                    <input
                      type="number"
                      aria-label="Width"
                      min={1}
                      max={MAX_OUTPUT_EDGE}
                      value={widthDraft}
                      onChange={(event) => {
                        const raw = event.target.value
                        setWidthDraft(raw)
                        if (raw.trim() && Number.isFinite(Number(raw)) && Number(raw) > 0) {
                          commitWidth(raw)
                        }
                      }}
                      onBlur={(event) => commitWidth(event.target.value)}
                      className="w-full rounded-md border border-zinc-200 bg-white px-2 py-2 text-base text-zinc-900 outline-none focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={t('image.lockRatio')}
                    title={t('image.lockRatio')}
                    aria-pressed={locked}
                    onClick={() => setLocked((value) => !value)}
                    className={clsx(controlButton, locked ? activeBorder : controlBorder, 'px-2')}
                  >
                    {locked ? <Lock size={14} /> : <Unlock size={14} />}
                  </button>
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">Height</span>
                    <input
                      type="number"
                      aria-label="Height"
                      min={1}
                      max={MAX_OUTPUT_EDGE}
                      value={heightDraft}
                      onChange={(event) => {
                        const raw = event.target.value
                        setHeightDraft(raw)
                        if (raw.trim() && Number.isFinite(Number(raw)) && Number(raw) > 0) {
                          commitHeight(raw)
                        }
                      }}
                      onBlur={(event) => commitHeight(event.target.value)}
                      className="w-full rounded-md border border-zinc-200 bg-white px-2 py-2 text-base text-zinc-900 outline-none focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
                    />
                  </label>
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {t('image.cropHint')}
                </p>
              </section>

              <section>
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                  Filters
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {IMAGE_PRESETS.map((preset) => {
                    const active = adjustmentsEqual(adjustments, preset.values)
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => applyPreset(preset)}
                        className={clsx(
                          'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-2 sm:py-1',
                          active
                            ? activeBorder
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                        )}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="space-y-2.5">
                <div className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                  Adjust
                </div>
                {ADJUSTMENT_CONTROLS.map((control) => {
                  const value = adjustments[control.id]
                  return (
                    <label key={control.id} className="block">
                      <span className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                        <span>{control.label}</span>
                        <span className="tabular-nums">
                          {control.id !== 'fade' && value > 0 ? `+${value}` : value}
                        </span>
                      </span>
                      <input
                        type="range"
                        aria-label={control.label}
                        min={control.min}
                        max={control.max}
                        step={1}
                        value={value}
                        onChange={(event) => updateAdjustment(control.id, event.target.value)}
                        className="mt-1 h-5 w-full accent-blue-500 sm:h-4"
                      />
                    </label>
                  )
                })}
              </section>
            </div>
          </div>
        )}

        {error && loadState !== 'error' && (
          <div className="border-t border-zinc-100 px-5 py-2 text-xs text-red-600 dark:border-zinc-800 dark:text-red-400">
            {error}
          </div>
        )}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-3 py-2.5 sm:px-5 sm:py-3 dark:border-zinc-800">
          <div className="flex items-center gap-1">
            {onRemove && loadState === 'ready' && (
              <button
                type="button"
                onClick={onRemove}
                disabled={applying}
                className="flex items-center gap-1.5 rounded-md px-2 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 sm:py-1.5 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <Trash2 size={14} />
                {t('link.remove')}
              </button>
            )}
            {loadState === 'ready' && (
              <button
                type="button"
                onClick={resetAll}
                disabled={applying}
                className="rounded-md px-2 py-2 text-sm text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 sm:py-1.5 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {t('image.reset')}
              </button>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 sm:py-1.5 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={loadState !== 'ready' || applying || !image}
              className="flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 sm:py-1.5 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <Check size={15} />
              {applying ? t('image.applying') : t('image.apply')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
