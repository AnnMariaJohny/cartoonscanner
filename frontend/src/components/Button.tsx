import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' };

export default function Button({ variant = 'primary', className = '', type = 'button', ...rest }: Props) {
  const v = variant === 'primary' ? '' : ' btn-' + variant;
  return <button type={type} className={('btn' + v + ' ' + className).trim()} {...rest} />;
}
