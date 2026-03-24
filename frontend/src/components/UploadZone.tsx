import { useState, useRef } from 'react'
import type { DragEvent, ChangeEvent } from 'react'

interface Props {
  onUpload: (file: File) => void
}

export default function UploadZone({ onUpload }: Props) {
  const [dragging, setDragging] = useState(false)
  const [file, setFile]         = useState<File | null>(null)
  const inputRef                = useRef<HTMLInputElement>(null)

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f?.name.endsWith('.xlsx')) setFile(f)
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (f) setFile(f)
  }

  return (
    <div className="space-y-4">
      <div
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onClick={() => inputRef.current?.click()}
        className={`
          group cursor-pointer rounded-xl border-2 border-dashed px-8 py-12 text-center
          transition-all duration-200 select-none
          ${dragging
            ? 'border-orange-400 bg-orange-50'
            : 'border-gray-200 hover:border-orange-300 hover:bg-orange-50/30 bg-gray-50'
          }
        `}
      >
        <input ref={inputRef} type="file" accept=".xlsx" className="hidden" onChange={handleChange} />

        {file ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900 truncate max-w-xs">{file.name}</p>
              <p className="text-xs text-gray-400 mt-0.5">{(file.size / 1024).toFixed(1)} KB · click to change file</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors
              ${dragging ? 'bg-orange-100' : 'bg-gray-100 group-hover:bg-orange-100'}`}>
              <svg className={`w-6 h-6 transition-colors ${dragging ? 'text-orange-500' : 'text-gray-400 group-hover:text-orange-500'}`}
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-700">
                Drop your Excel file here
              </p>
              <p className="text-xs text-gray-400 mt-0.5">or click to browse · .xlsx files only</p>
            </div>
          </div>
        )}
      </div>

      <button
        disabled={!file}
        onClick={() => file && onUpload(file)}
        className="
          w-full py-3 rounded-xl font-semibold text-sm transition-all duration-150
          disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none
          bg-orange-500 hover:bg-orange-600 active:scale-[0.99] text-white shadow-sm hover:shadow-md
        "
      >
        Run Analysis
      </button>
    </div>
  )
}
