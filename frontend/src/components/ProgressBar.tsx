interface Props {
  percent: number
  total: number
  completed: number
}

export default function ProgressBar({ percent }: Props) {
  const done  = percent >= 100
  const color = done ? 'bg-emerald-500' : 'bg-orange-500'

  return (
    <div>
      <div className="flex justify-between text-xs font-medium mb-2">
        <span className={done ? 'text-emerald-600' : 'text-orange-500'}>
          {percent.toFixed(0)}% complete
        </span>
        <span className="text-gray-400">{done ? 'Done' : 'In progress…'}</span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${color}`}
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
    </div>
  )
}
