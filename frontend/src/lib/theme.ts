export type Theme = 'system' | 'light' | 'dark'

const systemDark = matchMedia('(prefers-color-scheme: dark)')

export const getTheme = () => (localStorage.getItem('theme') as Theme) ?? 'system'

export function applyTheme() {
  const theme = getTheme()
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches)
  document.documentElement.classList.toggle('dark', dark)
}

export function setTheme(theme: Theme) {
  localStorage.setItem('theme', theme)
  applyTheme()
}

systemDark.addEventListener('change', applyTheme)
