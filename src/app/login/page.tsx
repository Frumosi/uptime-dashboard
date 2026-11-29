import { Suspense } from "react";
import { LoginForm } from "@/plugins/auth";
import { buildMetadata } from "@/plugins/seo";
import { Section } from "@/plugins/ui";

export const metadata = buildMetadata({ title: "Log in", path: "/login", noIndex: true });

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Section>
      <h1>Admin login</h1>
      <Suspense fallback={<LoginForm />}>
        <LoginWithRedirect searchParams={searchParams} />
      </Suspense>
    </Section>
  );
}

async function LoginWithRedirect({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : "/admin"} />;
}
