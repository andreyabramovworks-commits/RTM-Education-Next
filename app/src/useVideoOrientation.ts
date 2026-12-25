import { useEffect, useState } from 'react'

export default function useVideoOrientation(thumbnailUrl?: string | null) {
  const [portrait, setPortrait] = useState(false)
  useEffect(() => {
    setPortrait(false)
    if (!thumbnailUrl) return
    const image = new Image()
    image.onload = () => setPortrait(image.naturalHeight > image.naturalWidth * 1.15)
    image.src = thumbnailUrl
    return () => { image.onload = null }
  }, [thumbnailUrl])
  return [portrait, setPortrait] as const
}
