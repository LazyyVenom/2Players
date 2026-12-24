import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { ChatPanel, formatClock, Scoreboard } from './index.tsx'
import { nearestBox, toMask } from './touch.ts'

const left = { left: 0, top: 0, right: 60, bottom: 100 }
const right = { left: 66, top: 0, right: 126, bottom: 100 }

test('a finger picks the button under it, then the neighbour it slides to', () => {
  expect(nearestBox(30, 50, [left, right], 48)).toBe(0)
  expect(nearestBox(65, 50, [left, right], 48)).toBe(1)
  expect(nearestBox(100, 50, [left, right], 48)).toBe(1)
})

test('a finger just outside keeps the nearest button, far away releases it', () => {
  expect(nearestBox(30, 130, [left, right], 48)).toBe(0)
  expect(nearestBox(30, 160, [left, right], 48)).toBe(-1)
})

test('several fingers combine into one mask', () => {
  expect(toMask([1, 4, 4])).toBe(5)
  expect(toMask([])).toBe(0)
})

test('clock rounds up so it reads 0:00 only when time is over', () => {
  expect(formatClock(60)).toBe('1:00')
  expect(formatClock(0.2)).toBe('0:01')
  expect(formatClock(-1)).toBe('0:00')
})

test('scoreboard announces names and scores', () => {
  const html = renderToStaticMarkup(
    <Scoreboard left={{ name: 'You', score: 2 }} right={{ name: 'AI', score: 1 }} secondsLeft={41} />,
  )
  expect(html).toContain('You 2, AI 1')
  expect(html).toContain('0:41')
})

test('chat text is escaped, never treated as markup', () => {
  const html = renderToStaticMarkup(
    <ChatPanel
      messages={[{ id: 1, from: 'them', text: '<img src=x onerror=alert(1)>' }]}
      themName="<b>Riya</b>"
      muted={false}
      onToggleMute={() => {}}
      onSend={() => true}
      maxLength={200}
    />,
  )
  expect(html).not.toContain('<img')
  expect(html).not.toContain('<b>Riya')
  expect(html).toContain('&lt;img')
})
