"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/account/actions";

export function AppChrome({
  children,
  signedIn,
  approved,
  admin,
}: {
  children: React.ReactNode;
  signedIn: boolean;
  approved: boolean;
  admin: boolean;
}) {
  const path = usePathname();
  const items = approved
    ? [
        ["/prayer", "Prayer"],
        ["/calendar", "Calendar"],
        ["/resources", "Resources"],
      ]
    : [];
  const showMembershipStatus = signedIn && !approved && path !== "/account";
  if (admin) items.push(["/admin", "Admin"]);
  if (approved) items.push(["/account", "Account"]);
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container club-header">
          <Link href="/" className="brand">
            <Image src="/lgwc-tree.png" alt="" width={48} height={48} />
            <span className="brand-title">Love &amp; Good Works</span>
          </Link>
          {(items.length > 0 || showMembershipStatus) && (
            <nav aria-label="Member pages">
              {showMembershipStatus && <a href="/account">Membership status</a>}
              {items.map(([url, label]) => (
                <Link key={url} href={url} aria-current={path.startsWith(url) ? "page" : undefined}>
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <div className="account-link">
            {signedIn ? (
              <form action={signOut}>
                <button className="button-outline">Sign out</button>
              </form>
            ) : (
              <Link className="button-outline" href="/account">
                Member access
              </Link>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="container page">
        {children}
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <p>Love &amp; Good Works Club</p>
          <p>Hebrews 10:24–25</p>
        </div>
      </footer>
    </>
  );
}
