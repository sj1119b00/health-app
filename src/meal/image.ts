/** 고른 사진을 긴 변 1024px JPEG로 줄여 base64(머리말 없음)로. 원본은 어디에도 저장하지 않는다. */
export async function photoToBase64(file: Blob, max = 1024): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('PHOTO_UNREADABLE')); img.src = url })
    const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight, 1))
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.round(img.naturalWidth * f)); cv.height = Math.max(1, Math.round(img.naturalHeight * f))
    const g = cv.getContext('2d')
    if (!g) throw new Error('PHOTO_UNREADABLE')
    g.drawImage(img, 0, 0, cv.width, cv.height)
    const data = cv.toDataURL('image/jpeg', 0.8).split(',')[1]
    if (!data) throw new Error('PHOTO_UNREADABLE')
    return data
  } finally { URL.revokeObjectURL(url) }
}
