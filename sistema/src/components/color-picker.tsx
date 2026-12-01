'use client'

const PRESETS = [
  '#FF751A',
  '#9933FF',
  '#FF0000',
  '#B0E0E6',
  '#454545',
  '#8B4513',
  '#008080',
  '#00FFFF',
  '#7B68EE',
  '#00FA9A',
  '#E600E6',
  '#248F24',
  '#D2B48C',
  '#D87093',
  '#5CD65C',
  '#1D4ED8',
  '#BE123C',
  '#0F766E',
]

type Props = {
  value: string
  onChange: (color: string) => void
}

export function ColorPicker({ value, onChange }: Props) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => onChange(c)}
            className={`h-7 w-7 rounded-full border-2 ${
              value.toLowerCase() === c.toLowerCase() ? 'border-slate-900' : 'border-transparent'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-28 rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm"
          pattern="^#[0-9A-Fa-f]{6}$"
        />
      </div>
    </div>
  )
}
