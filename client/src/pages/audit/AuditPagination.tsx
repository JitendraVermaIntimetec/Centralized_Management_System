export function AuditPagination({
  page,
  pageCount,
  isLoading,
  onChange,
}: {
  page: number
  pageCount: number
  isLoading: boolean
  onChange: (page: number) => void
}) {
  return (
    <div className="audit-pagination">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1 || isLoading}
      >
        Previous
      </button>
      <p>
        Page {page} of {pageCount}
      </p>
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pageCount || isLoading}
      >
        Next
      </button>
    </div>
  )
}
