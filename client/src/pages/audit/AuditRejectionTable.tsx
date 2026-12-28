import type { AuditRejection } from '../../api/auditEvents'
import { AuditPagination } from './AuditPagination'

export function AuditRejectionTable({
  rejections,
  page,
  pageCount,
  isLoading,
  onPageChange,
}: {
  rejections: AuditRejection[]
  page: number
  pageCount: number
  isLoading: boolean
  onPageChange: (page: number) => void
}) {
  return (
    <>
      <div className="table-wrap">
        <table className="audit-table">
          <thead>
            <tr>
              <th>Received at</th>
              <th>Application</th>
              <th>Event id</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {rejections.map((rejection) => (
              <tr key={rejection.id}>
                <td>{new Date(rejection.receivedAt).toLocaleString()}</td>
                <td>
                  {rejection.applicationName}
                  <span className="audit-muted">{rejection.appCode}</span>
                </td>
                <td>{rejection.eventId || '—'}</td>
                <td>{rejection.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AuditPagination
        page={page}
        pageCount={pageCount}
        isLoading={isLoading}
        onChange={onPageChange}
      />
    </>
  )
}
