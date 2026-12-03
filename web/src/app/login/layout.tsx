import { PageEnter } from "@/components/PageEnter";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageEnter>{children}</PageEnter>
    </>
  );
}
