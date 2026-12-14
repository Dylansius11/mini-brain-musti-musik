import { useState } from 'react'
import { KeyChip } from '../components/ui/KeyChip'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Button, Card, Pill } from '../components/ui/Primitives'
import { KeyboardLoader } from '../components/ui/KeyboardLoader'
import { AdaptiveOverlay, Tooltip } from '../components/ui/Overlay'
import { CountUp } from '../components/ui/CountUp'

export function KitScreen() {
  const [popOpen, setPopOpen] = useState(false)

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-amber">
          Design Kit
        </p>
        <h1 className="mt-1 text-[2rem] font-extrabold tracking-tight">
          Primitif Otak Mini
        </h1>
        <p className="mt-1 text-sm text-text-dim">
          Halaman pratinjau komponen dasar untuk memeriksa warna, ketajaman, dan rasa tekan.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
            Key Chips (Tuts Piano)
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <KeyChip sourceId="K06" />
            <KeyChip sourceId="K08" />
            <KeyChip sourceId="M17" />
            <KeyChip sourceId="M21" />
            <KeyChip sourceId="P01" />
            <KeyChip sourceId="P04" />
          </div>
          <p className="text-xs text-text-dim">
            Putih = aturan (K), hitam = murid (M), amber = pembayaran (P). Tekan untuk rasa turun 2 px.
          </p>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
            Status Badge
          </h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status="answered" />
            <StatusBadge status="unknown" />
            <StatusBadge status="conflict" />
            <StatusBadge status="ambiguous" />
          </div>
          <p className="text-xs text-text-dim">
            Selalu memakai ikon dan kata, tidak bergantung pada warna saja.
          </p>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
            Tombol & Pill
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Setujui</Button>
            <Button variant="secondary">Pakai contoh 12 Des</Button>
            <Button variant="ghost">Tolak</Button>
            <Button variant="danger">Hapus</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Pill>Default</Pill>
            <Pill tone="amber">Per tanggal 15 Des</Pill>
            <Pill tone="ok">Disetujui</Pill>
            <Pill tone="conflict">Nama 1 kata (K02)</Pill>
            <Pill tone="ambiguous">Nama kembar</Pill>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
            Keyboard Loader & CountUp
          </h2>
          <KeyboardLoader />
          <div className="flex items-baseline gap-6 pt-1 font-mono tabular-nums">
            <div>
              <span className="text-2xl font-bold text-text">
                <CountUp from={0} to={22} />
              </span>
              <span className="ml-2 text-xs text-text-dim">murid</span>
            </div>
            <div>
              <span className="text-2xl font-bold text-ok">
                <CountUp from={20} to={25} durationMs={280} />
              </span>
              <span className="ml-2 text-xs text-text-dim">menit</span>
            </div>
          </div>
        </Card>

        <Card className="space-y-4 md:col-span-2" interactive>
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
            Popover / Sheet & Tooltip
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <AdaptiveOverlay
              open={popOpen}
              onOpenChange={setPopOpen}
              title="Contoh Sumber K06"
              trigger={<KeyChip sourceId="K06" />}
            >
              <p className="text-sm text-text leading-relaxed">
                Free trial berlangsung 20 menit. Jangan tawarkan diskon atau paket di luar daftar harga.
              </p>
            </AdaptiveOverlay>

            <Tooltip content="Asli: Yosua -> Kak Yosua">
              <span className="inline-block border-b border-dashed border-amber text-sm text-text cursor-help">
                Kak Yosua (arahkan kursor)
              </span>
            </Tooltip>
          </div>
        </Card>
      </div>
    </div>
  )
}
