import { useEffect, useState } from 'react'

/** Counts down to the end of a match whose other player has gone quiet. */
export function Away({ name }: { name: string }) {
  const [left, setLeft] = useState(10)
  useEffect(() => {
    const end = performance.now() + 10_000
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - performance.now()) / 1000))), 250)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      <h2 role="status">{name} is away</h2>
      <p>They may have opened another tab or app. If they don't come back, you'll go on in {left}.</p>
    </>
  )
}
