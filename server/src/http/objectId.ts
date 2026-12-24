export function isObjectId(value: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(value)
}

export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  )
}
