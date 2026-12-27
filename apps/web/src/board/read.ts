/** What the server answers at a path; null when it cannot. */
export const read = async <T>(path: string): Promise<T | null> => {
  const response = await fetch(path, { credentials: 'same-origin' }).catch(() => null);
  return response?.ok ? ((await response.json().catch(() => null)) as T | null) : null;
};
