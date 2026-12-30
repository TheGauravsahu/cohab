import { describe, expect, it } from 'vitest';
import { parseGoogleIndianHolidaysIcs } from './india-holiday-provider.js';

describe('parseGoogleIndianHolidaysIcs', () => {
  it('parses dynamic Indian festivals for the target year and deduplicates entries', () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20260304',
      'SUMMARY:Holi',
      'DESCRIPTION:Observance',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20261108',
      'SUMMARY:Diwali/Deepavali',
      'DESCRIPTION:Gazetted Holiday',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20270322',
      'SUMMARY:Holi',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const holidays2026 = parseGoogleIndianHolidaysIcs(sampleIcs, 2026);
    expect(holidays2026).toHaveLength(2);
    expect(holidays2026[0]).toMatchObject({ date: '2026-03-04', name: 'Holi', type: 'OBSERVANCE' });
    expect(holidays2026[1]).toMatchObject({
      date: '2026-11-08',
      name: 'Diwali/Deepavali',
      type: 'NATIONAL',
    });
  });
});
