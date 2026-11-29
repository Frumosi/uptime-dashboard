import { siteConfig } from "@/site.config";
import { Container } from "./Container";
import styles from "./ui.module.css";

async function currentYear() {
  "use cache";
  return new Date().getFullYear();
}

export async function Footer() {
  const year = await currentYear();
  return (
    <footer className={styles.footer}>
      <Container>
        © {year} {siteConfig.name} · Checks run every 5 minutes via GitHub Actions ·{" "}
        <a href={siteConfig.repoUrl}>Source on GitHub</a>
      </Container>
    </footer>
  );
}
