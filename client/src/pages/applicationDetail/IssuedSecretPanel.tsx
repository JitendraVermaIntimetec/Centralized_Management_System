export function IssuedSecretPanel({ secret }: { secret: string }) {
  return (
    <section className="panel secret-panel">
      <h2>Copy this secret now</h2>
      <p className="lede">
        The platform stores only a hash. This secret will not be shown again.
        Send it as `Authorization: Bearer` to `/api/v1/integration/connection`.
      </p>
      <code className="secret-value">{secret}</code>
    </section>
  )
}
