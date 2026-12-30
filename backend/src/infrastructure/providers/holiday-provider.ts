export type HolidayType = 'NATIONAL' | 'STATE' | 'FESTIVAL' | 'OBSERVANCE';

export interface Holiday {
  readonly date: string; // YYYY-MM-DD in room timezone
  readonly name: string;
  readonly type: HolidayType;
  readonly countryCode: string;
  readonly stateCode?: string;
}

/**
 * Adapter contract for dynamic holiday & festival resolution.
 * Business logic must depend on this interface rather than vendor SDKs.
 */
export interface HolidayProvider {
  getHolidays(year: number, country: string, state?: string): Promise<readonly Holiday[]>;
}
