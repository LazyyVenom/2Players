import type { ButtonHTMLAttributes } from 'react'

export type ButtonLook = 'solid' | 'line' | 'text'

/** For links that should look like a button. */
export function buttonClass(look: ButtonLook = 'solid', className = '') {
  return `ui-button ui-button-${look} ${className}`.trim()
}

export function Button({
  look,
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: ButtonLook }) {
  return <button type={type} className={buttonClass(look, className)} {...rest} />
}
