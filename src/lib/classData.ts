export interface Entry {
  id: number; fullName: string; admissionNumber: string; unit: string; missing: string; mine?: boolean
}
export interface Collection { id: number; title: string; units: string[]; closesAt: string; entries: Entry[] }
export interface Response {
  key: string; fullName: string; admissionNumber: string; note: string; placed: boolean; isYou: boolean
}
export interface Activity { id: number; title: string; details: string; responses: Response[] }

export const DEMO_NAMES = [
  'Amani Kiprop', 'Brian Otieno', 'Cynthia Wanjiru', 'David Mutua', 'Esther Achieng',
  'Felix Kamau', 'Grace Njeri', 'Hassan Abdi', 'Irene Chebet', 'James Odhiambo',
  'Kevin Mwangi', 'Lilian Moraa', 'Mercy Atieno', 'Nelson Kiptoo', 'Olive Wambui',
  'Peter Barasa', 'Queen Nasimiyu', 'Ryan Muthoni', 'Sharon Jepkorir', 'Timothy Omondi',
]
const UNITS = ['Human Computer Interaction', 'Database Systems', 'Discrete Mathematics', 'Operating Systems', 'Computer Networks']

function sampleEntries(): Entry[] {
  return DEMO_NAMES.map((fullName, i) => ({
    id: i + 1, fullName, admissionNumber: `DEMO/${101 + i}/2026`,
    unit: UNITS[i % UNITS.length], missing: ['CAT', 'Exam', 'Both'][i % 3],
  }))
}

function sample() {
  return {
    collections: [{
      id: 1,
      title: 'Missing marks',
      units: UNITS,
      closesAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      entries: sampleEntries(),
    }] as Collection[],
    activities: [{
      id: 1,
      title: 'HCI group presentation',
      details: 'We are doing user research this week. Each member interviews two students.',
      responses: [
        { key: 'm2', fullName: 'Amani Kiprop', admissionNumber: 'DEMO/102/2026', note: 'Interviewed two students', placed: true, isYou: false },
        { key: 'm3', fullName: 'Brian Otieno', admissionNumber: 'DEMO/103/2026', note: '', placed: false, isYou: false },
      ],
    }] as Activity[],
    sharedIssueIds: [] as number[],
  }
}

// Demo data lives here so it survives switching tabs.
export let demoData = sample()
export function resetClassDemo() {
  demoData = sample()
}

export function downloadCsv(name: string, rows: string[][]) {
  const cell = (value: string) => {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
    return `"${safe.replace(/"/g, '""')}"`
  }
  const blob = new Blob([rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${name.replace(/[^A-Za-z0-9 _-]/g, '')}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
