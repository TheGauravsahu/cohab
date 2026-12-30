import Holidays from 'date-holidays';
import type { Holiday, HolidayProvider, HolidayType } from './holiday-provider.js';

const INDIA_GOOGLE_ICS_URL =
  'https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics';

export function parseGoogleIndianHolidaysIcs(icsText: string, year: number): readonly Holiday[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const yearPrefix = String(year);
  const seen = new Set<string>();
  const results: Holiday[] = [];

  for (const block of blocks) {
    const dateMatch = block.match(/DTSTART(?:;[^:]*)?:(\d{4})(\d{2})(\d{2})/);
    const summaryMatch = block.match(/SUMMARY:([^\r\n]+)/);
    const descMatch = block.match(/DESCRIPTION:([^\r\n]+)/);
    if (!dateMatch || !summaryMatch) {
      continue;
    }

    const [, y, m, d] = dateMatch;
    if (y !== yearPrefix || !m || !d) {
      continue;
    }

    const date = `${y}-${m}-${d}`;
    const name = summaryMatch[1]!.replace(/\\,/g, ',').replace(/\\n/g, ' ').trim();
    if (!name) {
      continue;
    }

    const key = `${date}|${name.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const desc = (descMatch?.[1] ?? '').toLowerCase();
    let type: HolidayType = 'FESTIVAL';
    if (desc.includes('gazetted') || desc.includes('public holiday')) {
      type = 'NATIONAL';
    } else if (desc.includes('restricted') || desc.includes('observance')) {
      type = 'OBSERVANCE';
    }

    results.push({
      date,
      name,
      type,
      countryCode: 'IN',
    });
  }

  return results;
}

/**
 * Dynamic holiday & festival provider:
 * - Uses `date-holidays` for deterministic national and state-level statutory holidays.
 * - For India (`IN`), enriches with Google Calendar's official public Indian holidays ICS feed
 *   to dynamically resolve movable lunar/solar festivals (Holi, Diwali, Eid, Dussehra, etc.).
 */
export class PublicHolidayProvider implements HolidayProvider {
  public async getHolidays(
    year: number,
    country: string,
    state?: string,
  ): Promise<readonly Holiday[]> {
    const upperCountry = country.toUpperCase();
    const upperState = state && state.toUpperCase() !== 'ALL' ? state.toUpperCase() : undefined;

    const merged = new Map<string, Holiday>();

    // 1. State & national statutory holidays from `date-holidays`
    try {
      const hd = upperState ? new Holidays(upperCountry, upperState) : new Holidays(upperCountry);
      for (const item of hd.getHolidays(year)) {
        const date = item.date.slice(0, 10);
        const type: HolidayType = upperState && item.type === 'public' ? 'STATE' : 'NATIONAL';
        const key = `${date}|${item.name.toLowerCase()}`;
        merged.set(key, {
          date,
          name: item.name,
          type,
          countryCode: upperCountry,
          stateCode: upperState,
        });
      }
    } catch {
      // Ignore unsupported region code errors gracefully
    }

    // 2. Dynamic India movable festivals (Holi, Diwali, Eid, Dussehra, etc.)
    if (upperCountry === 'IN') {
      try {
        const response = await fetch(INDIA_GOOGLE_ICS_URL, {
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
          const icsText = await response.text();
          for (const festival of parseGoogleIndianHolidaysIcs(icsText, year)) {
            const key = `${festival.date}|${festival.name.toLowerCase()}`;
            if (!merged.has(key)) {
              merged.set(key, {
                ...festival,
                stateCode: upperState,
              });
            }
          }
        }
      } catch {
        // Fallback to `date-holidays` entries + cached DB records if external feed times out
      }
    }

    return Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date));
  }
}
