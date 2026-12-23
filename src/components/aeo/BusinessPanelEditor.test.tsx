import { fireEvent, render, screen } from '@testing-library/react'
import { BusinessPanelEditor } from './BusinessPanelEditor'

const question = (c: string, q: string) => ({ c, q, offering: 'Trays', why: '', origin: 'new' as const })

function setup(monitorTarget?: number) {
  const { container } = render(
    <BusinessPanelEditor
      businessId="b"
      panelId="p"
      status="draft"
      questions={[question('cost', 'one?'), question('cost', 'two?'), question('problem', 'three?')]}
      directoryDomains={[]}
      referenceDomains={[]}
      note=""
      categories={[{ value: 'cost', label: 'Cost' }, { value: 'problem', label: 'Problem' }]}
      offerings={['Trays']}
      costPerQuestion={0.15}
      monitorCostPerQuestion={0.1}
      monitorTarget={monitorTarget}
      action={async () => {}}
    />
  )
  return () => {
    const payload = JSON.parse(container.querySelector<HTMLInputElement>('input[name=payload]')!.value)
    return payload.questions.filter((q: { baseline: boolean }) => q.baseline).map((q: { q: string }) => q.q)
  }
}

describe('BusinessPanelEditor monitor boxes', () => {
  it('ticks every question, then lets one be unticked', () => {
    const monitored = setup(25)
    fireEvent.click(screen.getByRole('button', { name: 'Tick Monitor on all' }))
    expect(monitored()).toEqual(['one?', 'two?', 'three?'])
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Monitor' })[1])
    expect(monitored()).toEqual(['one?', 'three?'])
    fireEvent.click(screen.getByRole('button', { name: 'Untick all' }))
    expect(monitored()).toEqual([])
  })

  it('ticks only the questions a filter shows', () => {
    const monitored = setup(25)
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'cost' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tick Monitor on these' }))
    expect(monitored()).toEqual(['one?', 'two?'])
  })

  it('leaves dropped questions alone', () => {
    const monitored = setup(25)
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Drop' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Tick Monitor on all' }))
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Drop' })[0])
    expect(monitored()).toEqual(['two?', 'three?'])
  })

  it('has no monitor buttons when monitoring is off', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Tick Monitor on all' })).toBeNull()
  })
})
