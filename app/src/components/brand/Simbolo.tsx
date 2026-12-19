import type { CSSProperties } from "react";
import "./Simbolo.css";

export function Simbolo({
  altura = "1em",
  className = "",
  style,
}: {
  altura?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`simbolo ${className}`.trim()}
      style={{ height: altura, ...style }}
      aria-hidden="true"
    >
      <span className="simbolo-disco" />
      <span className="simbolo-anel" />
    </span>
  );
}
