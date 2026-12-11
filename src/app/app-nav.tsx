import Link from "next/link";
import LogoutButton from "./dashboard/logout-button";

type ActiveTab = "dashboard" | "admin" | "banner" | "cashier";

export default function AppNav({
  active,
  profileName,
  showAdmin = true,
}: {
  active: ActiveTab;
  profileName: string;
  showAdmin?: boolean;
}) {
  const tabs = [
    ...(showAdmin ? [{ href: "/dashboard", label: "Dashboard", key: "dashboard" as const }] : []),
    ...(showAdmin ? [{ href: "/catalog", label: "Admin", key: "admin" as const }] : []),
    ...(showAdmin ? [{ href: "/banners", label: "Banner", key: "banner" as const }] : []),
    ...(showAdmin ? [{ href: "/banners", label: "Banner", key: "banner" as const }] : []),
    ...(showAdmin ? [{ href: "/banners", label: "Banner", key: "banner" as const }] : []),
    { href: "/cashier", label: "Kasir", key: "cashier" as const },
  ];

  return (
    <header className="app-header">
      <Link href={showAdmin ? "/dashboard" : "/cashier"} className="brand">
        <span className="brand-mark small">S</span>
        <span>SRUPUTT<small>STORE MANAGEMENT</small></span>
      </Link>
      <nav className="app-tabs" aria-label="Navigasi utama">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`app-tab ${active === tab.key ? "active" : ""}`}
            aria-current={active === tab.key ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <div className="app-user">
        <span>{profileName}</span>
        <LogoutButton />
      </div>
    </header>
  );
}
