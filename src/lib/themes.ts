

export type Theme = {
  name: ThemeName;
  label: string;
  light: Record<string, string>;
  dark: Record<string, string>;
};

export type ThemeName = 'default' | 'ocean' | 'forest' | 'sunset' | 'amethyst' | 'sandstone' | 'rose' | 'slate' | 'cyber' | 'coffee';

const createChartColors = (primary: string, secondary: string) => ({
    'chart-1': `hsl(from ${primary} h s l)`,
    'chart-2': `hsl(from ${primary} h s calc(l - 15%))`,
    'chart-3': `hsl(from ${primary} h calc(s - 20%) l)`,
    'chart-4': `hsl(from ${primary} h s calc(l + 15%))`,
    'chart-5': `hsl(from ${primary} h calc(s + 20%) l)`,
});

const baseLight = {
  foreground: 'hsl(220 10% 25%)',
  card: 'hsl(0 0% 100%)',
  'card-foreground': 'hsl(220 10% 25%)',
  popover: 'hsl(0 0% 100%)',
  'popover-foreground': 'hsl(220 10% 25%)',
  'primary-foreground': 'hsl(0 0% 100%)',
  secondary: 'hsl(220 10% 80%)',
  'secondary-foreground': 'hsl(220 10% 20%)',
  muted: 'hsl(220 10% 92%)',
  'muted-foreground': 'hsl(220 10% 50%)',
  'accent-foreground': 'hsl(0 0% 100%)',
  destructive: 'hsl(0 84.2% 60.2%)',
  'destructive-foreground': 'hsl(0 0% 98%)',
  border: 'hsl(220 10% 88%)',
  input: 'hsl(220 10% 95%)',
  ring: 'hsl(212 82% 46%)',
};

const baseDark = {
  foreground: 'hsl(220 10% 85%)',
  'primary-foreground': 'hsl(0 0% 100%)',
  secondary: 'hsl(220 10% 30%)',
  'secondary-foreground': 'hsl(220 10% 90%)',
  muted: 'hsl(220 10% 20%)',
  'muted-foreground': 'hsl(220 10% 60%)',
  'accent-foreground': 'hsl(0 0% 100%)',
  destructive: 'hsl(0 62.8% 30.6%)',
  'destructive-foreground': 'hsl(0 0% 98%)',
  border: 'hsl(220 10% 25%)',
  input: 'hsl(220 10% 22%)',
  ring: 'hsl(212 82% 56%)',
};

const themeColorPalettes = {
    default: { light: { primary: "hsl(212 82% 46%)", accent: "hsl(212 82% 60%)", background: 'hsl(212 82% 96%)' }, dark: { primary: "hsl(212 82% 56%)", accent: "hsl(212 82% 50%)", background: 'hsl(212 82% 6%)', 'card-foreground': 'hsl(212 82% 95%)', card: 'hsl(212 82% 12%)', popover: 'hsl(212 82% 12%)', 'popover-foreground': 'hsl(212 82% 95%)'} },
    ocean: { light: { primary: "hsl(198 81% 51%)", accent: "hsl(198 81% 61%)", background: 'hsl(198 81% 96%)' }, dark: { primary: "hsl(198 81% 61%)", accent: "hsl(198 81% 51%)", background: 'hsl(198 81% 6%)', 'card-foreground': 'hsl(198 81% 95%)', card: 'hsl(198 81% 12%)', popover: 'hsl(198 81% 12%)', 'popover-foreground': 'hsl(198 81% 95%)'} },
    forest: { light: { primary: "hsl(135 63% 42%)", accent: "hsl(135 63% 52%)", background: 'hsl(135 63% 96%)' }, dark: { primary: "hsl(135 63% 52%)", accent: "hsl(135 63% 42%)", background: 'hsl(135 63% 6%)', 'card-foreground': 'hsl(135 63% 95%)', card: 'hsl(135 63% 12%)', popover: 'hsl(135 63% 12%)', 'popover-foreground': 'hsl(135 63% 95%)'} },
    sunset: { light: { primary: "hsl(23 90% 56%)", accent: "hsl(45 93% 58%)", background: 'hsl(23 90% 96%)' }, dark: { primary: "hsl(23 90% 66%)", accent: "hsl(45 93% 68%)", background: 'hsl(23 90% 6%)', 'card-foreground': 'hsl(23 90% 95%)', card: 'hsl(23 90% 12%)', popover: 'hsl(23 90% 12%)', 'popover-foreground': 'hsl(23 90% 95%)'} },
    amethyst: { light: { primary: "hsl(265 67% 58%)", accent: "hsl(265 67% 68%)", background: 'hsl(265 67% 96%)' }, dark: { primary: "hsl(265 67% 68%)", accent: "hsl(265 67% 58%)", background: 'hsl(265 67% 6%)', 'card-foreground': 'hsl(265 67% 95%)', card: 'hsl(265 67% 12%)', popover: 'hsl(265 67% 12%)', 'popover-foreground': 'hsl(265 67% 95%)'} },
    sandstone: { light: { primary: "hsl(33 41% 48%)", accent: "hsl(33 41% 58%)", background: 'hsl(33 41% 96%)' }, dark: { primary: "hsl(33 41% 58%)", accent: "hsl(33 41% 48%)", background: 'hsl(33 41% 6%)', 'card-foreground': 'hsl(33 41% 95%)', card: 'hsl(33 41% 12%)', popover: 'hsl(33 41% 12%)', 'popover-foreground': 'hsl(33 41% 95%)'} },
    rose: { light: { primary: "hsl(340 82% 62%)", accent: "hsl(340 82% 72%)", background: 'hsl(340 82% 96%)' }, dark: { primary: "hsl(340 82% 72%)", accent: "hsl(340 82% 62%)", background: 'hsl(340 82% 6%)', 'card-foreground': 'hsl(340 82% 95%)', card: 'hsl(340 82% 12%)', popover: 'hsl(340 82% 12%)', 'popover-foreground': 'hsl(340 82% 95%)'} },
    slate: { light: { primary: "hsl(215 30% 45%)", accent: "hsl(215 30% 55%)", background: 'hsl(215 30% 96%)' }, dark: { primary: "hsl(215 30% 55%)", accent: "hsl(215 30% 45%)", background: 'hsl(215 30% 6%)', 'card-foreground': 'hsl(215 30% 95%)', card: 'hsl(215 30% 12%)', popover: 'hsl(215 30% 12%)', 'popover-foreground': 'hsl(215 30% 95%)'} },
    cyber: { light: { primary: "hsl(250 100% 60%)", accent: "hsl(180 100% 50%)", background: 'hsl(250 100% 96%)' }, dark: { primary: "hsl(250 100% 70%)", accent: "hsl(180 100% 60%)", background: 'hsl(250 100% 6%)', 'card-foreground': 'hsl(250 100% 95%)', card: 'hsl(250 100% 12%)', popover: 'hsl(250 100% 12%)', 'popover-foreground': 'hsl(250 100% 95%)'} },
    coffee: { light: { primary: "hsl(28 56% 47%)", accent: "hsl(28 56% 57%)", background: 'hsl(28 56% 96%)' }, dark: { primary: "hsl(28 56% 57%)", accent: "hsl(28 56% 47%)", background: 'hsl(28 56% 6%)', 'card-foreground': 'hsl(28 56% 95%)', card: 'hsl(28 56% 12%)', popover: 'hsl(28 56% 12%)', 'popover-foreground': 'hsl(28 56% 95%)'} },
};

const themeLabels: Record<ThemeName, string> = {
    default: 'Default',
    ocean: 'Ocean',
    forest: 'Forest',
    sunset: 'Sunset',
    amethyst: 'Amethyst',
    sandstone: 'Sandstone',
    rose: 'Rose',
    slate: 'Slate',
    cyber: 'Cyber',
    coffee: 'Coffee',
};

export const themes: Theme[] = Object.keys(themeColorPalettes).map((name) => {
    const themeName = name as ThemeName;
    const { light: lightColors, dark: darkColors } = themeColorPalettes[themeName];
    const chartLightColors = createChartColors(lightColors.primary, baseLight.secondary);
    const chartDarkColors = createChartColors(darkColors.primary, baseDark.secondary);

    return {
        name: themeName,
        label: themeLabels[themeName],
        light: { ...baseLight, ...lightColors, ...chartLightColors },
        dark: { ...baseDark, ...darkColors, ...chartDarkColors },
    };
});
