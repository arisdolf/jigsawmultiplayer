import { useEffect, useEffectEvent } from 'react'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

/**
 * Traps keyboard focus inside `containerRef` while `active` is true.
 * Saves the previously-focused element and restores it when deactivated.
 *
 * @param {boolean}   active         - Whether the trap is on.
 * @param {RefObject} containerRef   - Ref to the container element.
 * @param {object}    [options]
 * @param {function}  [options.onEscape]      - Called when Escape is pressed.
 * @param {RefObject} [options.initialFocusRef] - Element to focus first; falls back to first focusable.
 * @param {boolean}   [options.restoreFocus=true] - Whether to restore focus on deactivate.
 */
export function useFocusTrap(active, containerRef, { onEscape, initialFocusRef, restoreFocus = true } = {}) {
  const handleEscape = useEffectEvent(() => onEscape?.())

  useEffect(() => {
    if (!active) return
    const container = containerRef.current
    if (!container) return

    const previouslyFocused = document.activeElement

    const initial = initialFocusRef?.current || container.querySelector(FOCUSABLE)
    initial?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        handleEscape()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = [...container.querySelectorAll(FOCUSABLE)]
      if (!focusable.length) { event.preventDefault(); return }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey) {
        if (document.activeElement === first) { event.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (restoreFocus && previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus()
      }
    }
  }, [active, containerRef, initialFocusRef, restoreFocus])
}
