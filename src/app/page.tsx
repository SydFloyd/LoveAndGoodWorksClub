import Image from "next/image";
import Link from "next/link";
import { currentAccount } from "@/lib/auth";

export default async function HomePage() {
  const account = await currentAccount();
  return (
    <section className="verse-hero">
      <Image
        src="/lgwc-logo-1.png"
        alt="Love & Good Works Club"
        width={600}
        height={600}
        sizes="(max-width: 680px) 55vw, 34vw"
        priority
      />
      <div className="verse-copy">
        <h1>Love &amp; Good Works Club</h1>
        <figure>
          <blockquote>
            And let us consider how to stir up one another to <em>love and good works,</em> not
            neglecting to meet together, as is the habit of some, but encouraging one another, and
            all the more as you see the Day drawing near.
          </blockquote>
          <figcaption>Hebrews 10:24–25</figcaption>
        </figure>
        {account?.profile?.status === "approved" && (
          <div className="action-row">
            <Link className="button-primary" href="/prayer">
              Latest prayer list
            </Link>
            <Link className="button-outline" href="/calendar">
              Club calendar
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
