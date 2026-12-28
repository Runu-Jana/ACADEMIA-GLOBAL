/** Admission intakes open in January, April, July and October. */
const INTAKE_MONTHS = [
  { month: 0, name: 'January', key: 'jan' },
  { month: 3, name: 'April', key: 'apr' },
  { month: 6, name: 'July', key: 'jul' },
  { month: 9, name: 'October', key: 'oct' },
] as const

export type IntakeKey = (typeof INTAKE_MONTHS)[number]['key']
export type Intake = { value: string; key: IntakeKey; year: number }

/** The next intakes that haven't passed, the current month's included. */
export function upcomingIntakes(now = new Date(), count = 4): Intake[] {
  const out: Intake[] = []
  for (let year = now.getFullYear(); out.length < count; year++) {
    for (const m of INTAKE_MONTHS) {
      if (year === now.getFullYear() && m.month < now.getMonth()) continue
      if (out.length < count) out.push({ value: `${m.name} ${year}`, key: m.key, year })
    }
  }
  return out
}

/** Splits a stored intake ("July 2026") so it can be translated. */
export function parseIntake(value: string): Intake | null {
  const [name, year] = value.split(' ')
  const m = INTAKE_MONTHS.find((x) => x.name === name)
  return m && /^\d{4}$/.test(year ?? '') ? { value, key: m.key, year: Number(year) } : null
}
