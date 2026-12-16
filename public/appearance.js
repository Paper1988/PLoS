// Restore the saved palette before displaying the page.
try {
  const value = !window.__TAURI_INTERNALS__ && localStorage.getItem(document.currentScript.dataset.storageKey);
  if (value === "light" || value === "dark") {
    document.documentElement.dataset.theme = value;
    window.dispatchEvent(new Event("plos:appearance-changed"));
  }
} catch { /* CSS follows the system when storage is unavailable. */ }
