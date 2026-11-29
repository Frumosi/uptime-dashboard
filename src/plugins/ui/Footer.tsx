import { siteConfig } from "@/site.config";
import { Container } from "./Container";
import { LogoMark } from "./Logo";
import styles from "./ui.module.css";

export function Footer() {
  return (
    <footer className={styles.footer}>
      <Container>
        <div className={styles.footerInner}>
          <span className={styles.footerBrand}>
            <LogoMark size={20} /> {siteConfig.name}
          </span>
          <span>
            Checks every 5 minutes with GitHub Actions · Next.js on Vercel · Postgres on Neon ·{" "}
            <a href={siteConfig.repoUrl}>Source</a>
          </span>
        </div>
      </Container>
    </footer>
  );
}
