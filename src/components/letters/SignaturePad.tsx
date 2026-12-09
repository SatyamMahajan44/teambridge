import { useEffect, useRef, useState } from 'react'
import { Button } from '../ui/Button'
import { Tabs } from '../ui/Tabs'

const WIDTH = 600
const HEIGHT = 200
const INK = '#1c1c1a'

function blank(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  return ctx
}

/**
 * Draw a signature with a mouse, finger or pen, or type it. Either way the result is a small JPEG
 * data URL; `onChange` receives undefined while the pad is empty.
 */
export function SignaturePad({ typedName, onChange, error }: { readonly typedName: string; readonly onChange: (dataUrl: string | undefined) => void; readonly error?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef<{ x: number; y: number } | null>(null)
  const [mode, setMode] = useState<'draw' | 'type'>('draw')
  const [drawn, setDrawn] = useState(false)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = blank(canvas)
    if (mode === 'type') {
      const name = typedName.trim()
      if (!ctx || !name) return onChangeRef.current(undefined)
      ctx.fillStyle = INK
      ctx.textBaseline = 'middle'
      let size = 64
      do {
        ctx.font = `italic ${size}px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Apple Chancery", cursive`
        size -= 4
      } while (ctx.measureText(name).width > WIDTH - 40 && size > 20)
      ctx.fillText(name, 20, HEIGHT / 2)
      onChangeRef.current(canvas.toDataURL('image/jpeg', 0.88))
    } else {
      setDrawn(false)
      onChangeRef.current(undefined)
    }
  }, [mode, typedName])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - rect.left) / rect.width) * WIDTH, y: ((e.clientY - rect.top) / rect.height) * HEIGHT }
  }
  const finish = () => {
    if (!drawing.current) return
    drawing.current = null
    if (canvasRef.current) onChange(canvasRef.current.toDataURL('image/jpeg', 0.88))
  }
  const clear = () => {
    if (canvasRef.current) blank(canvasRef.current)
    setDrawn(false)
    onChange(undefined)
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink">Signature</legend>
      <Tabs label="How to sign" idPrefix="signature" value={mode} onChange={setMode} tabs={[{ id: 'draw', label: 'Draw' }, { id: 'type', label: 'Type' }]} />
      <div className={`relative overflow-hidden rounded-xl border bg-white ${error ? 'border-danger' : 'border-line-strong'}`}>
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          aria-label={mode === 'draw' ? 'Signature pad. Draw your signature with a mouse, finger or pen.' : `Typed signature for ${typedName || 'your name'}`}
          role="img"
          className={`block aspect-[3/1] w-full ${mode === 'draw' ? 'cursor-crosshair touch-none' : ''}`}
          onPointerDown={(e) => {
            if (mode !== 'draw') return
            e.currentTarget.setPointerCapture(e.pointerId)
            drawing.current = point(e)
          }}
          onPointerMove={(e) => {
            const from = drawing.current
            const ctx = canvasRef.current?.getContext('2d')
            if (mode !== 'draw' || !from || !ctx) return
            const to = point(e)
            ctx.strokeStyle = INK
            ctx.lineWidth = 3.2
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            ctx.beginPath()
            ctx.moveTo(from.x, from.y)
            ctx.lineTo(to.x, to.y)
            ctx.stroke()
            drawing.current = to
            if (!drawn) setDrawn(true)
          }}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={finish}
        />
        {mode === 'draw' && !drawn && <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">Sign here</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted">{mode === 'draw' ? 'Prefer the keyboard? Choose Type to use your name instead.' : 'Your full name is set in a handwriting style. This replaces any drawing.'}</p>
        {mode === 'draw' && <Button type="button" size="sm" variant="ghost" onClick={clear} disabled={!drawn}>Clear</Button>}
      </div>
      {error && <p className="text-[13px] font-medium text-danger">{error}</p>}
    </fieldset>
  )
}
