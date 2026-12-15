import { useEffect, useRef } from 'react'
import { applyPlainImageOffsets } from './imageOffset'

/** Ref + layout effect for plain rendered images with data-align/data-offset. */
export function usePlainImageOffsets(dependency) {
  const ref = useRef(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return undefined
    let frame = null
    const apply = () => {
      if (frame != null) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = null
        applyPlainImageOffsets(root)
      })
    }
    apply()
    const images = Array.from(root.querySelectorAll('img'))
    images.forEach((img) => img.addEventListener('load', apply))
    window.addEventListener('resize', apply)
    let observer = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(apply)
      observer.observe(root)
      images.forEach((img) => observer.observe(img))
    }
    return () => {
      if (frame != null) cancelAnimationFrame(frame)
      images.forEach((img) => img.removeEventListener('load', apply))
      window.removeEventListener('resize', apply)
      observer?.disconnect()
    }
  }, [dependency])
  return ref
}
