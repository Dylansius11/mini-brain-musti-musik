import { motion, useReducedMotion } from 'motion/react'
import type { Answer } from '../../api/types'
import { Card } from '../ui/Primitives'
import { SourceDetail } from '../SourceKeyChip'

/** The cited sources, opened in full beside the answer, so nobody has to click a chip to check it. */
export function EvidencePanel({ answer, asOf }: { answer: Answer; asOf?: string }) {
  const reduce = useReducedMotion()
  const ids = Array.from(new Set(answer.sources))

  return (
    <aside aria-label="Bukti dari sumber" className="space-y-3 xl:sticky xl:top-24">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-faint m-0">
        Bukti · {ids.length} sumber
      </p>

      {ids.length === 0 && (
        <Card className="p-5 text-sm text-text-dim">
          Tidak ada aturan atau data yang menjawab pertanyaan ini, jadi tidak ada sumber untuk ditampilkan.
        </Card>
      )}

      {ids.map((id, i) => (
        <motion.div
          key={id}
          initial={reduce ? false : { opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.28, delay: reduce ? 0 : 0.12 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
        >
          <Card className="p-4">
            <SourceDetail sourceId={id} asOf={asOf} />
          </Card>
        </motion.div>
      ))}
    </aside>
  )
}
