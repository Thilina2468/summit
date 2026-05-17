import { forwardRef, type InputHTMLAttributes } from "react";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", type = "text", ...props }, ref) => (
    <input ref={ref} type={type} className={`input ${className}`.trim()} {...props} />
  ),
);

Input.displayName = "Input";
