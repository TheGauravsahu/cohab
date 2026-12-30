/**
 * Public entry point for the `settlements` module.
 * Responsibilities: Net balance calculation, minimum-transaction debt simplification,
 * server-validated partial/full settlements, and monthly financial closing.
 * Spec: docs/features/settlements/spec.md
 */
export const SETTLEMENTS_MODULE_NAME = 'settlements' as const;
