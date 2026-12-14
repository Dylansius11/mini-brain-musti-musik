interface WordToken {
  text: string
  changed: boolean
}

function diffWords(oldStr: string, newStr: string): {
  removed: WordToken[]
  added: WordToken[]
} {
  const a = oldStr.split(/(\s+)/)
  const b = newStr.split(/(\s+)/)

  // Simple LCS on word tokens
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }
  }

  const removed: WordToken[] = []
  const added: WordToken[] = []
  let i = 0
  let j = 0

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      removed.push({ text: a[i], changed: false })
      added.push({ text: b[j], changed: false })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      removed.push({ text: a[i], changed: a[i].trim().length > 0 })
      i++
    } else {
      added.push({ text: b[j], changed: b[j].trim().length > 0 })
      j++
    }
  }

  while (i < m) {
    removed.push({ text: a[i], changed: a[i].trim().length > 0 })
    i++
  }
  while (j < n) {
    added.push({ text: b[j], changed: b[j].trim().length > 0 })
    j++
  }

  return { removed, added }
}

interface WordDiffProps {
  from: string
  to: string
}

export function WordDiff({ from, to }: WordDiffProps) {
  const { removed, added } = diffWords(from, to)

  return (
    <div className="overflow-hidden rounded-[12px] border border-line bg-bg font-mono text-xs leading-relaxed">
      <div className="flex gap-2.5 border-b border-line bg-st-conflict/10 px-3 py-2 text-text">
        <span className="select-none font-bold text-st-conflict" aria-hidden="true">
          -
        </span>
        <span className="break-words">
          {removed.map((tok, idx) =>
            tok.changed ? (
              <mark
                key={idx}
                className="rounded bg-st-conflict/30 px-1 py-0.5 text-text font-bold"
              >
                {tok.text}
              </mark>
            ) : (
              <span key={idx} className="text-text-dim">
                {tok.text}
              </span>
            ),
          )}
        </span>
      </div>

      <div className="flex gap-2.5 bg-ok/10 px-3 py-2 text-text">
        <span className="select-none font-bold text-ok" aria-hidden="true">
          +
        </span>
        <span className="break-words">
          {added.map((tok, idx) =>
            tok.changed ? (
              <mark
                key={idx}
                className="rounded bg-ok/28 px-1 py-0.5 text-text font-bold"
              >
                {tok.text}
              </mark>
            ) : (
              <span key={idx} className="text-text">
                {tok.text}
              </span>
            ),
          )}
        </span>
      </div>
    </div>
  )
}
