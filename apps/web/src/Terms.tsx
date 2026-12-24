import { buttonClass } from '@2p/ui'
import { Page } from './Page.tsx'
import { Link } from './router.tsx'

export function Terms() {
  return (
    <Page>
      <h1 className="terms-title">Terms</h1>
      <div className="terms">
        <p className="placeholder-note">
          <strong>Placeholder text.</strong> This page has not been checked by a lawyer. The site owner must have it
          reviewed and replaced before launch.
        </p>

        <h2>Age</h2>
        <p>
          Online matches are only for people aged 18 or older. You confirm your age before your first online match.
          Playing the AI does not connect you to anyone.
        </p>

        <h2>Your IP address</h2>
        <p>
          Online matches connect your browser directly to your opponent's browser whenever they can. This can reveal your IP address to
          them, and an IP address can show your approximate location and internet provider. It applies to matches with
          strangers and with friends. If you do not want this, play only the AI.
        </p>
        <p>A public STUN server is contacted to set up the connection and also sees your IP address.</p>
        <p>
          Some networks block direct connections. The match then passes through a relay on our server, which also sees
          your IP address. Your browser encrypts the match and the chat first, so the relay cannot read them.
        </p>

        <h2>Chat with strangers</h2>
        <p>
          You can chat with your opponent during an online match. Nobody moderates it, and what they write may be
          offensive or untrue. Do not share personal details. You can mute the chat or leave at any time.
        </p>
        <p>
          Messages are encrypted between the two browsers. We cannot read them and do not save them, so we cannot look
          into a conversation afterwards. Your opponent can still copy or screenshot what you write.
        </p>

        <h2>What is stored</h2>
        <p>
          Your name and your age confirmation are kept in your own browser. Your name is sent to our server to set up a
          match and shown to your opponent.
        </p>
        <p>
          While you search, your IP address tells us your country, so that we can look for someone close by first. We
          do not save it.
        </p>

        <Link className={buttonClass('solid')} href="/">
          Back to the games
        </Link>
      </div>
    </Page>
  )
}
