/**
 * The marks needed to pass a test.
 *
 * Pass marks are typed in before the questions exist, so a test can end up with
 * fewer marks available than its pass mark (e.g. "8 of 20" with three 1-mark
 * questions) and nobody could ever pass it. In that case the intended
 * percentage is applied to the marks that really are available.
 */
export function requiredMarks(test: { passMarks: number; totalMarks: number }, available: number): number {
  if (available <= 0 || test.passMarks <= available) return test.passMarks
  const ratio = test.totalMarks > 0 ? Math.min(1, test.passMarks / test.totalMarks) : 1
  return Math.max(1, Math.ceil(available * ratio))
}
