/** Skills that have been renamed, old key to new. The old keys are kept only so that what was saved or
 *  bookmarked under them (an offline save, a tracked skill, an old link, the staff log) still finds the skill. */
export const OLD_SKILL_KEYS: Readonly<Record<string, string>> = { herblore: 'draughtcraft' };
export const skillKey = (key: string): string => OLD_SKILL_KEYS[key] ?? key;
