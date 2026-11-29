import { Button, Section } from "@/plugins/ui";

export default function NotFound() {
  return (
    <Section>
      <h1>Page not found</h1>
      <p>That monitor or page doesn&apos;t exist. It may have been removed.</p>
      <Button href="/">Back to status</Button>
    </Section>
  );
}
