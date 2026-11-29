/** "● Operational" / "● Down" label. Colour is never the only signal: there's always a word. */
import styles from "./status.module.css";

export function StatusPill({ ok, size = "md" }: { ok: boolean | null; size?: "md" | "lg" }) {
  const state = ok === null ? "none" : ok ? "up" : "down";
  const text = ok === null ? "Pending" : ok ? "Operational" : "Down";
  return (
    <span className={`${styles.pill} ${styles[`pill_${state}`]} ${size === "lg" ? styles.pillLg : ""}`}>
      <span className={styles.pillDot} aria-hidden />
      {text}
    </span>
  );
}

/** Just the dot, with a soft "ping" animation while the site is up. */
export function StatusDot({ ok }: { ok: boolean | null }) {
  const state = ok === null ? "none" : ok ? "up" : "down";
  return <span className={`${styles.dot} ${styles[`dot_${state}`]}`} aria-hidden />;
}
