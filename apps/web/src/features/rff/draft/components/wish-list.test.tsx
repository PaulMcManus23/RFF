import { useState } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { WishList } from './wish-list'

/** A wish list that keeps its order in state, as the store would. */
function Harness() {
  const [names, setNames] = useState(['Ash', 'Blake', 'Corey'])
  return (
    <div
      style={{
        height: 500,
        width: 380,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <WishList
        canPick={false}
        onChoose={() => {}}
        wishes={{
          summary: '',
          filters: null,
          clearFilter: null,
          noMatches: null,
          isWished: () => true,
          toggle: () => {},
          move: (key, to) =>
            setNames((n) => arrayMove(n, n.indexOf(key), n.indexOf(to))),
          available: names.map((player, i) => ({
            key: player,
            pick: { player, club: null },
            player,
            note: '',
            detail: 'Available',
            setNote: () => {},
            tags: [],
            remove: () => {},
            rank: i + 1,
          })),
          taken: [],
        }}
      />
    </div>
  )
}

const order = (root: Element) =>
  [...root.querySelectorAll('ol > li button[data-dragging]')].map((b) =>
    b.getAttribute('aria-label')!.replace('Move ', '')
  )

describe('WishList', () => {
  it('reorders by dragging the handle', async () => {
    const { getByRole, container } = await render(<Harness />)
    await userEvent.dragAndDrop(
      getByRole('button', { name: 'Move Corey', exact: true }),
      getByRole('button', { name: 'Move Ash', exact: true }),
      { steps: 10 }
    )
    await expect.poll(() => order(container)).toEqual(['Corey', 'Ash', 'Blake'])
  })

  it('reorders from the keyboard', async () => {
    const { getByRole, container } = await render(<Harness />)
    const handle = getByRole('button', { name: 'Move Ash', exact: true })
    ;(handle.element() as HTMLElement).focus()
    await userEvent.keyboard(' ')
    await expect.element(handle).toHaveAttribute('data-dragging', 'true')
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(getByRole('status')).toHaveTextContent('Number 2.')
    await userEvent.keyboard(' ')
    await expect.poll(() => order(container)).toEqual(['Blake', 'Ash', 'Corey'])
  })
})
