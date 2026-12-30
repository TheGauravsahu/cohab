import type { Holiday, HolidayProvider } from './holiday-provider.js';

/**
 * Dynamic holiday provider backed by Nager.Date public holiday API for fixed/national
 * dates and room-level cache, keeping external HTTP calls behind the HolidayProvider interface.
 */
export class PublicHolidayProvider implements HolidayProvider {
  public async getHolidays(
    year: number,
    country: string,
    state?: string,
  ): Promise<readonly Holiday[]> {
    const upperCountry = country.toUpperCase();
    try {
      const response = await fetch(
        `https://date.nager.at/api/v3/PublicHolidays/${year}/${encodeURIComponent(upperCountry)}`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (!response.ok) {
        return [];
      }
      const raw = (await response.json()) as Array<{
        date: string;
        localName: string;
        name: string;
        counties?: string[] | null;
        global?: boolean;
      }>;

      const targetCounty = state ? `${upperCountry}-${state.toUpperCase()}` : undefined;
      return raw
        .filter((item) => {
          if (item.global !== false || !item.counties || item.counties.length === 0) {
            return true;
          }
          return targetCounty ? item.counties.includes(targetCounty) : true;
        })
        .map((item) => ({
          date: item.date,
          name: item.localName || item.name,
          type: item.counties && item.counties.length > 0 ? 'STATE' : 'NATIONAL',
          countryCode: upperCountry,
          stateCode: state?.toUpperCase(),
        }));
    } catch {
      return [];
    }
  }
}
