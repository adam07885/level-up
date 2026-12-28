// Renders build/icon.svg into build/icon.ico (several sizes) and build/icon.png. Run: npm run icon
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const buildDir = join(__dirname, '..', 'build')

/** ICO container with PNG-encoded images, supported since Windows Vista. */
function toIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + images.length * 16
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size === 256 ? 0 : size, 0)
    entry.writeUInt8(size === 256 ? 0 : size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += png.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)])
}

app.whenReady().then(async () => {
  try {
    const svg = readFileSync(join(buildDir, 'icon.svg'), 'utf8')
    const source = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
    const window = new BrowserWindow({ show: false })
    await window.loadURL('data:text/html,<meta charset="utf-8"><body></body>')
    const images = []
    for (const size of SIZES) {
      const dataUrl = await window.webContents.executeJavaScript(`new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = ${size}
          canvas.getContext('2d').drawImage(image, 0, 0, ${size}, ${size})
          resolve(canvas.toDataURL('image/png'))
        }
        image.onerror = () => reject(new Error('SVG could not be drawn'))
        image.src = ${JSON.stringify(source)}
      })`)
      images.push({ size, png: Buffer.from(dataUrl.split(',')[1], 'base64') })
    }
    writeFileSync(join(buildDir, 'icon.ico'), toIco(images))
    writeFileSync(join(buildDir, 'icon.png'), images.at(-1).png)
    console.log('Icon written to build/icon.ico')
    app.exit(0)
  } catch (error) {
    console.error(error)
    app.exit(1)
  }
})
