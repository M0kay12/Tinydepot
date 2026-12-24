import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { translate, type LanguageCode } from '../i18n'

type BarcodeScannerProps = {
  onDetected: (value: string) => void
  onClose: () => void
  language: LanguageCode
}

export function BarcodeScanner({ onDetected, onClose, language }: BarcodeScannerProps) {
  const t = (key: string) => translate(language, key)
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
          setError(t('No camera was found. Enter the barcode manually instead.'))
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
        setError(t('Camera access failed. Check camera permissions or enter the barcode manually.'))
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
        <h4 className="font-semibold text-blue-900">{t('Barcode Scanner')}</h4>
        <button type="button" onClick={onClose} className="text-sm text-blue-700">
          {t('Close')}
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
          placeholder={t("Enter barcode manually")}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2"
        />
        <button
          type="button"
          onClick={submitManualCode}
          disabled={!manualCode.trim()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {t('Find Item')}
        </button>
      </div>
    </div>
  )
}
