export class SampleAppError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export function errorBody(message: string): { error: { message: string } } {
  return { error: { message } }
}
