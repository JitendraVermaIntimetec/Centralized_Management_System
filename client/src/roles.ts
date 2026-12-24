import type { ApplicationRole, PlatformRole } from './api/auth'

export const applicationRoleOptions: Array<{
  value: ApplicationRole
  label: string
}> = [
  { value: 'application_admin', label: 'Application Admin' },
  { value: 'developer', label: 'Developer / Integration User' },
  { value: 'auditor', label: 'Auditor / Viewer' },
]

export function roleLabel(role: PlatformRole): string {
  if (role === 'super_admin') {
    return 'Super Admin'
  }

  const match = applicationRoleOptions.find((option) => option.value === role)
  return match?.label ?? role
}
