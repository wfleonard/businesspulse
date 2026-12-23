import type { PanelQuestion } from '@/lib/aeo/questions'
import { categoryLabel } from '@/lib/aeo/report'

/** The questions of a free snapshot, numbered in the order they're asked. */
export function SnapshotQuestions({ questions }: { questions: PanelQuestion[] }) {
  if (questions.length === 0) return <p className="text-sm text-text-secondary">No questions can be filled in from these details.</p>
  return (
    <ol className="list-decimal space-y-1.5 pl-6 text-sm text-dark">
      {questions.map((q) => (
        <li key={q.q}>
          {q.q} <span className="text-xs text-text-secondary">· {categoryLabel(q.c)}</span>
        </li>
      ))}
    </ol>
  )
}
