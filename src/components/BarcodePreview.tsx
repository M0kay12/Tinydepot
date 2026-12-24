import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'
import { translate, type LanguageCode } from '../i18n'

type BarcodePreviewProps = {
  value: string
  language: LanguageCode
}

export function BarcodePreview({ value, language }: BarcodePreviewProps) {
  const t = (key: string) => translate(language, key)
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
          <title>${t('Barcode Label')}</title>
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
      <p className="mb-2 text-sm font-medium text-gray-700">{t('Barcode Preview')}</p>
      {value.trim() ? (
        <>
          <svg ref={svgRef} className="mx-auto max-w-full" />
          <button
            type="button"
            onClick={printLabel}
            className="mt-2 rounded-lg border border-blue-600 px-3 py-2 text-sm text-blue-700"
          >
            {t('Print Barcode Label')}
          </button>
        </>
      ) : (
        <p className="text-sm text-gray-500">{t('Enter a barcode to preview it.')}</p>
      )}
    </div>
  )
}
