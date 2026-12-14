import type { ButtonHTMLAttributes } from "react";
import { styles } from "./styles";

export function Button({
  secondary,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { secondary?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      style={{
        ...styles.button,
        ...(secondary && styles.secondaryButton),
        ...(props.disabled && { opacity: 0.5, cursor: "not-allowed" }),
      }}
    />
  );
}

export function ErrorMessage({ message }: { message?: string }) {
  return message ? (
    <p style={styles.error} role="alert" data-testid="error-message">
      {message}
    </p>
  ) : null;
}
