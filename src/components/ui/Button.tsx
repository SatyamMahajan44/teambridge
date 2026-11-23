import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LinkProps } from 'react-router-dom'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet'
type Size = 'sm' | 'md' | 'lg'

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-150 disabled:cursor-not-allowed not-disabled:active:translate-y-px'

/** Disabled primaries use a neutral fill: a faded accent reads as a rendering glitch. */
const VARIANTS: Readonly<Record<Variant, string>> = {
  primary: 'bg-accent text-on-accent not-disabled:hover:bg-accent-strong shadow-card disabled:bg-sand disabled:text-muted disabled:shadow-none disabled:ring-1 disabled:ring-line-strong disabled:ring-inset',
  secondary: 'bg-card text-ink border border-line-strong not-disabled:hover:border-ink/40 not-disabled:hover:bg-sand/60 disabled:opacity-55',
  ghost: 'text-ink-soft not-disabled:hover:bg-sand not-disabled:hover:text-ink disabled:opacity-55',
  quiet: 'text-accent not-disabled:hover:text-accent-strong not-disabled:hover:bg-accent-soft disabled:opacity-55',
  danger: 'bg-card text-danger border border-danger/30 not-disabled:hover:bg-danger-soft disabled:opacity-55',
}

const SIZES: Readonly<Record<Size, string>> = {
  sm: 'h-8 pointer-coarse:h-10 px-3 text-sm',
  md: 'h-10 pointer-coarse:h-11 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
}

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra = ''): string =>
  `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: Variant
  readonly size?: Size
  readonly children: ReactNode
}

export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />
}

interface ButtonLinkProps extends LinkProps {
  readonly variant?: Variant
  readonly size?: Size
}

export function ButtonLink({ variant = 'primary', size = 'md', className = '', ...rest }: ButtonLinkProps) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />
}
