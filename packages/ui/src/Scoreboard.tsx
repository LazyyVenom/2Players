export interface ScoreboardProps {
  left: { name: string; score: number }
  right: { name: string; score: number }
  secondsLeft: number
}

export function formatClock(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export function Scoreboard({ left, right, secondsLeft }: ScoreboardProps) {
  return (
    <div className="ui-scoreboard">
      <p className="ui-sr" role="status">
        {left.name} {left.score}, {right.name} {right.score}
      </p>
      <div aria-hidden="true" className="ui-scoreboard-row">
        <span className="ui-scoreboard-name">{left.name}</span>
        <span className="ui-scoreboard-score">{left.score}</span>
        <span className="ui-scoreboard-clock">{formatClock(secondsLeft)}</span>
        <span className="ui-scoreboard-score">{right.score}</span>
        <span className="ui-scoreboard-name">{right.name}</span>
      </div>
    </div>
  )
}
