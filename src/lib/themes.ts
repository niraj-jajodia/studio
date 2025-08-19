
export type Theme = {
  name: ThemeName;
  label: string;
  light: Record<string, string>;
  dark: Record<string, string>;
};

export type ThemeName = 'default' | 'ocean' | 'forest' | 'sunset' | 'amethyst' | 'sandstone' | 'rose' | 'slate' | 'cyber' | 'coffee';

const createChartColors = (primary: string, secondary: string) => ({
    'chart-1': primary,
    'chart-2': secondary,
    'chart-3': `hsl(from ${primary} h s calc(l - 10%))`,
    'chart-4': `hsl(from ${secondary} h s calc(l + 10%))`,
    'chart-5': `hsl(from ${primary} h calc(s + 10%) l)`,
});

const baseLight = {
  foreground: '220 10% 25%',
  card: '0 0% 100%',
  'card-foreground': '220 10% 25%',
  popover: '0 0% 100%',
  'popover-foreground': '220 10% 25%',
  'primary-foreground': '0 0% 100%',
  secondary: '220 10% 80%',
  'secondary-foreground': '220 10% 20%',
  muted: '220 10% 92%',
  'muted-foreground': '220 10% 50%',
  'accent-foreground': '0 0% 100%',
  destructive: '0 84.2% 60.2%',
  'destructive-foreground': '0 0% 98%',
  border: '220 10% 88%',
  input: '220 10% 95%',
  ring: '212 82% 46%',
};

const baseDark = {
  foreground: '220 10% 85%',
  'primary-foreground': '0 0% 100%',
  secondary: '220 10% 30%',
  'secondary-foreground': '220 10% 90%',
  muted: '220 10% 20%',
  'muted-foreground': '220 10% 60%',
  'accent-foreground': '0 0% 100%',
  destructive: '0 62.8% 30.6%',
  'destructive-foreground': '0 0% 98%',
  border: '220 10% 25%',
  input: '220 10% 22%',
  ring: '212 82% 56%',
};

const themeColorPalettes = {
    default: { light: { primary: "212 82% 46%", accent: "212 82% 60%", background: '212 82% 96%' }, dark: { primary: "212 82% 56%", accent: "212 82% 50%", background: '212 82% 6%', 'card-foreground': '212 82% 95%', card: '212 82% 12%', popover: '212 82% 12%', 'popover-foreground': '212 82% 95%'} },
    ocean: { light: { primary: "198 81% 51%", accent: "198 81% 61%", background: '198 81% 96%' }, dark: { primary: "198 81% 61%", accent: "198 81% 51%", background: '198 81% 6%', 'card-foreground': '198 81% 95%', card: '198 81% 12%', popover: '198 81% 12%', 'popover-foreground': '198 81% 95%'} },
    forest: { light: { primary: "135 63% 42%", accent: "135 63% 52%", background: '135 63% 96%' }, dark: { primary: "135 63% 52%", accent: "135 63% 42%", background: '135 63% 6%', 'card-foreground': '135 63% 95%', card: '135 63% 12%', popover: '135 63% 12%', 'popover-foreground': '135 63% 95%'} },
    sunset: { light: { primary: "23 90% 56%", accent: "45 93% 58%", background: '23 90% 96%' }, dark: { primary: "23 90% 66%", accent: "45 93% 68%", background: '23 90% 6%', 'card-foreground': '23 90% 95%', card: '23 90% 12%', popover: '23 90% 12%', 'popover-foreground': '23 90% 95%'} },
    amethyst: { light: { primary: "265 67% 58%", accent: "265 67% 68%", background: '265 67% 96%' }, dark: { primary: "265 67% 68%", accent: "265 67% 58%", background: '265 67% 6%', 'card-foreground': '265 67% 95%', card: '265 67% 12%', popover: '265 67% 12%', 'popover-foreground': '265 67% 95%'} },
    sandstone: { light: { primary: "33 41% 48%", accent: "33 41% 58%", background: '33 41% 96%' }, dark: { primary: "33 41% 58%", accent: "33 41% 48%", background: '33 41% 6%', 'card-foreground': '33 41% 95%', card: '33 41% 12%', popover: '33 41% 12%', 'popover-foreground': '33 41% 95%'} },
    rose: { light: { primary: "340 82% 62%", accent: "340 82% 72%", background: '340 82% 96%' }, dark: { primary: "340 82% 72%", accent: "340 82% 62%", background: '340 82% 6%', 'card-foreground': '340 82% 95%', card: '340 82% 12%', popover: '340 82% 12%', 'popover-foreground': '340 82% 95%'} },
    slate: { light: { primary: "215 30% 45%", accent: "215 30% 55%", background: '215 30% 96%' }, dark: { primary: "215 30% 55%", accent: "215 30% 45%", background: '215 30% 6%', 'card-foreground': '215 30% 95%', card: '215 30% 12%', popover: '215 30% 12%', 'popover-foreground': '215 30% 95%'} },
    cyber: { light: { primary: "250 100% 60%", accent: "180 100% 50%", background: '250 100% 96%' }, dark: { primary: "250 100% 70%", accent: "180 100% 60%", background: '250 100% 6%', 'card-foreground': '250 100% 95%', card: '250 100% 12%', popover: '250 100% 12%', 'popover-foreground': '250 100% 95%'} },
    coffee: { light: { primary: "28 56% 47%", accent: "28 56% 57%", background: '28 56% 96%' }, dark: { primary: "28 56% 57%", accent: "28 56% 47%", background: '28 56% 6%', 'card-foreground': '28 56% 95%', card: '28 56% 12%', popover: '28 56% 12%', 'popover-foreground': '28 56% 95%'} },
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
    const chartLightColors = createChartColors(`hsl(${lightColors.primary})`, `hsl(${baseLight.secondary})`);
    const chartDarkColors = createChartColors(`hsl(${darkColors.primary})`, `hsl(${baseDark.secondary})`);

    return {
        name: themeName,
        label: themeLabels[themeName],
        light: { ...baseLight, ...lightColors, ...chartLightColors },
        dark: { ...baseDark, ...darkColors, ...chartDarkColors },
    };
});
