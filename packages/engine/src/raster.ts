/** A piece of SVG art drawn once to a bitmap, with its place in logical units. */
export interface Sprite { image: HTMLCanvasElement; x: number; y: number; w: number; h: number }

export async function raster(body: string, x: number, y: number, w: number, h: number, scale: number): Promise<Sprite> {
  const pw = Math.max(1, Math.ceil(w * scale))
  const ph = Math.max(1, Math.ceil(h * scale))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none">${body}</svg>`
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await img.decode()
  const image = document.createElement('canvas')
  image.width = pw
  image.height = ph
  image.getContext('2d')!.drawImage(img, 0, 0, pw, ph)
  return { image, x, y, w, h }
}
