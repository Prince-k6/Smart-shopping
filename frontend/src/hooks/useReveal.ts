import { useEffect, type RefObject } from 'react'

/**
 * Progressively reveals `[data-reveal]` descendants inside `rootRef` using
 * IntersectionObserver (plus a MutationObserver for async-mounted sections),
 * and updates `--hero-shift` on `heroRef` via a passive rAF scroll listener.
 */
export function useScrollExperience(
  rootRef: RefObject<HTMLElement | null>,
  heroRef?: RefObject<HTMLElement | null>
) {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const revealAll = () => {
      root.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-revealed)').forEach((el) => {
        el.classList.add('is-revealed')
      })
    }

    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      revealAll()
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 80px 0px' }
    )

    const observeNewTargets = () => {
      root.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-revealed)').forEach((el) => {
        observer.observe(el)
      })
    }

    observeNewTargets()

    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => observeNewTargets())
        : null
    mutationObserver?.observe(root, { childList: true, subtree: true })

    let rafId = 0
    const updateParallax = () => {
      rafId = 0
      const hero = heroRef?.current
      if (!hero) return
      const rect = hero.getBoundingClientRect()
      const progress = Math.max(-1, Math.min(1, -rect.top / Math.max(rect.height, 1)))
      hero.style.setProperty('--hero-shift', progress.toFixed(3))
    }

    const onScroll = () => {
      if (!rafId && heroRef?.current) {
        rafId = window.requestAnimationFrame(updateParallax)
      }
    }

    if (heroRef?.current) {
      updateParallax()
      window.addEventListener('scroll', onScroll, { passive: true })
    }

    return () => {
      observer.disconnect()
      mutationObserver?.disconnect()
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
    }
  }, [rootRef, heroRef])
}
