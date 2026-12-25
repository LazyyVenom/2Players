export interface ScoreboardSide {
  name: string
  /** Points, or a word such as a place in a race. */
  score: number | string
  /** Image address of who they play as. */
  picture?: string
}

export interface ScoreboardProps {
  left: ScoreboardSide
  right: ScoreboardSide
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
        <span className="ui-scoreboard-picture">{left.picture && <img src={left.picture} alt="" />}</span>
        <span className="ui-scoreboard-name">{left.name}</span>
        <span key={`l${left.score}`} className="ui-scoreboard-score" data-word={typeof left.score === 'string' || undefined}>{left.score}</span>
        <span className="ui-scoreboard-clock" data-late={secondsLeft <= 10 || undefined}>
          {formatClock(secondsLeft)}
        </span>
        <span key={`r${right.score}`} className="ui-scoreboard-score" data-word={typeof right.score === 'string' || undefined}>{right.score}</span>
        <span className="ui-scoreboard-name">{right.name}</span>
        <span className="ui-scoreboard-picture">{right.picture && <img src={right.picture} alt="" />}</span>
      </div>
    </div>
  )
}
