const temporary = new Map();

export function getStored(key) {
  if (temporary.has(key)) return temporary.get(key);
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setStored(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    temporary.delete(key);
    return true;
  } catch {
    temporary.set(key, value === null ? null : String(value));
    return false;
  }
}
