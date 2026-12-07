"use client";

import { useEffect } from "react";
import { forgetMemory } from "@/features/release-impact/components/Cohort157";

/**
 * If this page ever fails to draw, it says so and heals: the answers this browser kept are dropped (a kept answer is the one
 * thing a reload would otherwise draw again), and one button loads the page fresh.
 */
export default function ReleaseImpactError({ error }: { error: Error }) {
  useEffect(() => {
    forgetMemory();
    console.error("Release Impact failed to draw", error);
  }, [error]);

  return (
    <main style={{ padding: "48px 16px", textAlign: "center" }} role="alert">
      <h1 style={{ fontSize: "1.25rem", marginBottom: 8 }}>Release Impact khul nahi saka</h1>
      <p style={{ marginBottom: 16 }}>Is browser ka purana hisaab hata diya gaya hai. Dobara kholein.</p>
      <p style={{ marginBottom: 16, fontSize: "0.8rem", opacity: 0.7 }}>{error.message}</p>
      <button type="button" className="btn" onClick={() => window.location.reload()}>
        Dobara kholein
      </button>
    </main>
  );
}
