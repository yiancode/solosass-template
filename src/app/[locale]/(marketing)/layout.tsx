import "@/styles/marketing.css";
import { Footer } from "@/components/shared/footer";
import { Header } from "@/components/shared/header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="marketing">
      <Header />
      <main>{children}</main>
      <Footer />
    </div>
  );
}
