import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import JsBarcode from 'jsbarcode'

type BarcodeScannerProps = {
  onDetected: (value: string) => void
  onClose: () => void
}

export function BarcodeScanner({ onDetected, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const [manualCode, setManualCode] = useState('')

  useEffect(() => {
    const reader = new BrowserMultiFormatReader()
    let controls: { stop: () => void } | undefined
    let cancelled = false

    const startCamera = async () => {
      try {
        const devices = await BrowserMultiFormatReader.listVideoInputDevices()

        if (devices.length === 0) {
          setError('No camera was found. Enter the barcode manually instead.')
          return
        }

        const deviceId = devices[devices.length - 1].deviceId

        const result = await reader.decodeFromVideoDevice(
          deviceId,
          videoRef.current!,
          (scanResult) => {
            if (scanResult && !cancelled) {
              cancelled = true
              onDetected(scanResult.getText())
            }
          }
        )

        controls = result

        if (cancelled) {
          controls.stop()
        }
      } catch {
        setError('Camera access failed. Check camera permissions or enter the barcode manually.')
      }
    }

    void startCamera()

    return () => {
      cancelled = true
      controls?.stop()
    }
  }, [onDetected])

  const submitManualCode = () => {
    const value = manualCode.trim()
    if (value) onDetected(value)
  }

  return (
    <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="font-semibold text-blue-900">Barcode Scanner</h4>
        <button type="button" onClick={onClose} className="text-sm text-blue-700">
          Close
        </button>
      </div>

      <video
        ref={videoRef}
        className="mb-3 max-h-64 w-full rounded-lg bg-black object-cover"
        muted
        playsInline
      />

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <input
          value={manualCode}
          onChange={event => setManualCode(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submitManualCode()
            }
          }}
          placeholder="Enter barcode manually"
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2"
        />
        <button
          type="button"
          onClick={submitManualCode}
          disabled={!manualCode.trim()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          Find Item
        </button>
      </div>
    </div>
  )
}

type BarcodePreviewProps = {
  value: string
}

export function BarcodePreview({ value }: BarcodePreviewProps) {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!svgRef.current || !value.trim()) return

    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        displayValue: true,
        height: 55,
        margin: 8,
        fontSize: 13
      })
    } catch {
      svgRef.current.innerHTML = ''
    }
  }, [value])

  const printLabel = () => {
    if (!svgRef.current || !value.trim()) return

    const popup = window.open('', '_blank', 'width=420,height=300')
    if (!popup) return

    const barcodeMarkup = svgRef.current.outerHTML

    popup.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Barcode Label</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 24px; }
            svg { max-width: 100%; height: auto; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <h3>${value.replace(/[&<>"']/g, '')}</h3>
          ${barcodeMarkup}
          <script>window.onload = () => window.print()</script>
        </body>
      </html>
    `)

    popup.document.close()
  }

  return (
    <div className="mt-3 rounded-lg border border-gray-200 bg-white p-3">
      <p className="mb-2 text-sm font-medium text-gray-700">Barcode Preview</p>
      {value.trim() ? (
        <>
          <svg ref={svgRef} className="mx-auto max-w-full" />
          <button
            type="button"
            onClick={printLabel}
            className="mt-2 rounded-lg border border-blue-600 px-3 py-2 text-sm text-blue-700"
          >
            Print Barcode Label
          </button>
        </>
      ) : (
        <p className="text-sm text-gray-500">Enter a barcode to preview it.</p>
      )}
    </div>
  )
}