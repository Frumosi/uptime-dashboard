import Link from "next/link";
import { siteConfig } from "@/site.config";
import { Container } from "./Container";
import styles from "./ui.module.css";

export function Navbar() {
  return (
    <header className={styles.navbar}>
      <Container>
        <nav className={styles.navInner} aria-label="Main">
          <Link href="/" className={styles.logo}>
            {siteConfig.name}
          </Link>
          <ul className={styles.navLinks}>
            {siteConfig.nav.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </header>
  );
}
