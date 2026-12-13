"use client";

export default function AdminError({ reset }: { reset: () => void }) {
  return <section className="admin-card">
    <h1>Workspace could not load</h1>
    <p>Try loading the workspace again.</p>
    <button type="button" className="admin-primary" onClick={reset}>Try again</button>
  </section>;
}
