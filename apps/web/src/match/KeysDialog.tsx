import type { GameMeta } from '@2p/engine'
import { Dialog } from '@2p/ui'

const KEY_NAMES: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
export const keyName = (code: string) => KEY_NAMES[code] ?? code.replace(/^Key/, '')

export function KeysDialog({ meta, online, quick, onClose }: {
  meta: GameMeta
  online: boolean
  quick: readonly string[]
  onClose: () => void
}) {
  const rows: [string[], string][] = [
    ...(meta.drag ? [[['Mouse'], 'Move'] as [string[], string]] : []),
    ...meta.controls.map((c): [string[], string] => [c.keys.map(keyName), c.label]),
    ...(online
      ? ([
          [['Enter'], 'Jump to the chat box, and send'],
          [['Esc'], 'Back to the game from the chat box'],
          [quick.map((_, i) => String(i + 1)), quick.join(', ')],
          [['R'], 'Rematch, when a match is over'],
          [['N'], 'Skip this player. Press it twice during a match'],
        ] as [string[], string][])
      : ([
          [['Enter'], 'Skip a wait, or play again'],
          [['P'], 'Pause'],
          [['R'], 'Restart'],
        ] as [string[], string][])),
    [['M'], 'Sound on or off'],
    [['F'], 'Full screen'],
    [['Esc', 'Esc'], 'Leave'],
  ]
  return (
    <Dialog title="Keys" onClose={onClose}>
      <dl className="keys">
        {rows.map(([keys, does]) => (
          <div key={does}>
            <dt>
              {keys.map((k, i) => (
                <kbd key={i}>{k}</kbd>
              ))}
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
