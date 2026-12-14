const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]

export function formatDateId(iso: string): string {
  if (!iso) return ''
  const parts = iso.slice(0, 10).split('-')
  if (parts.length !== 3) return iso
  const year = parts[0]
  const monthIdx = Number(parts[1]) - 1
  const day = Number(parts[2])
  if (Number.isNaN(day) || monthIdx < 0 || monthIdx > 11) return iso
  return `${day} ${MONTHS_ID[monthIdx]} ${year}`
}

/** "14 Des 2026, 16.20 WIB" from an ISO timestamp with any offset. */
export function formatDateTimeId(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return formatDateId(iso)
  const date = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const time = d
    .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' })
    .replace(':', '.')
  return `${formatDateId(date)}, ${time} WIB`
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount)
  return `Rp${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2).replace('.', ',')}`
}

export function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1).replace('.', ',')}%`
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}
