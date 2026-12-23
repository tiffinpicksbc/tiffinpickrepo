import { BottomTabs } from "@/components/landing/bottom-tabs";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      {/* room for the phone tab bar, so it never covers the end of the page */}
      <div aria-hidden="true" className="tabs-spacer md:hidden" />
      <BottomTabs />
    </>
  );
}
