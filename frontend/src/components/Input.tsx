import { forwardRef, type InputHTMLAttributes } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; id: string };

/** Labelled input. Forwards its ref so scanner fields can be focused. */
const Input = forwardRef<HTMLInputElement, Props>(function Input({ label, id, ...rest }, ref) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input ref={ref} id={id} {...rest} />
    </div>
  );
});

export default Input;
