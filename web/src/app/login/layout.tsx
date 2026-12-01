import { PageTransition } from "@/components/animate-ui/components/page-transition";
import { ThemeToggle } from "@/components/brand/ThemeToggle";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ThemeToggle className="login-theme" />
      <PageTransition effect="flow">{children}</PageTransition>
    </>
  );
}
