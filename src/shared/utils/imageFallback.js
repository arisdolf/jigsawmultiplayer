const placeholderSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">
  <rect width="320" height="200" rx="18" fill="#e8eef2" />
  <g fill="none" stroke="#8ba1af" stroke-linecap="round" stroke-linejoin="round" stroke-width="4">
    <rect x="132" y="65" width="56" height="56" rx="9" />
    <circle cx="148" cy="82" r="4" fill="#8ba1af" stroke="none" />
    <path d="m140 113 14-15 11 10 9-8 8 13" />
  </g>
</svg>`

export const IMAGE_ERROR_PLACEHOLDER = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(placeholderSvg)}`

export function setImageFallback(event) {
  const image = event.currentTarget
  if (image.dataset.imageFallback === 'true') return
  image.dataset.imageFallback = 'true'
  image.src = IMAGE_ERROR_PLACEHOLDER
}
