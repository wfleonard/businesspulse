'use client'

/** Opens the browser's print dialog, where the report can be saved as a PDF. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-md border border-border bg-white px-3 py-1.5 text-sm font-medium text-dark hover:bg-gray-50 print:hidden"
    >
      Print or save as PDF
    </button>
  )
}
