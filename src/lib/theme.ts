export type Theme = "dark" | "light";
export const THEME_STORAGE_KEY = "codetrainer-theme";

export function resolveTheme(value: string | null): Theme {
  return value === "light" ? "light" : "dark";
}

export function oppositeTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

// Runs before the page paints; never consults the browser's color preference.
export const themeBootstrap = `(()=>{let t='dark';try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='light')t='light'}catch{}document.documentElement.dataset.theme=t;document.documentElement.classList.toggle('dark',t==='dark')})()`;