/** "● Up" / "● Down" label. Colour is never the only signal: there's always a word. */
import styles from "./status.module.css";

export function StatusPill({ ok }: { ok: boolean | null }) {
  const state = ok === null ? "none" : ok ? "up" : "down";
  const text = ok === null ? "Pending" : ok ? "Up" : "Down";
  return (
    <span className={`${styles.pill} ${styles[`pill_${state}`]}`}>
      <span className={styles.pillDot} aria-hidden />
      {text}
    </span>
  );
}
