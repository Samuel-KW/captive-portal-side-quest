export const themes = {
	default: { color: '#f3f4f5' },
	christmas: { color: '#e8eee9' },
	halloween: { color: '#f4eae0' },
	'new-year': { color: '#e9eaf2' },
	valentine: { color: '#f5e9ed' },
} as const;
export type Theme = keyof typeof themes;

export function selectTheme(date: Date): Theme {
	const month = date.getMonth() + 1;
	const day = date.getDate();
	if ((month === 12 && day >= 26) || (month === 1 && day <= 7)) return 'new-year';
	if (month === 12) return 'christmas';
	if (month === 10 && day >= 15) return 'halloween';
	if (month === 2 && day >= 10 && day <= 14) return 'valentine';
	return 'default';
}
