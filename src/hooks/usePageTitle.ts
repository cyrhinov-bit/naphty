import { useMatches } from 'react-router-dom';

export function usePageTitle(): { title: string; subtitle?: string } {
  const matches = useMatches() as { handle?: { title?: string; subtitle?: string } }[];
  const last = [...matches].reverse().find((m) => m.handle?.title);
  return { title: last?.handle?.title ?? 'Naphty Service', subtitle: last?.handle?.subtitle };
}
