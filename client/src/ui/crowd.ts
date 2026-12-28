/** How often the town has been visited; nothing while the number would only look sad. */
export const crowdLine = ({ toplam }: { toplam: number }): string => (toplam < 3 ? '' : `Bugüne kadar ${toplam.toLocaleString('tr-TR')} kez gezildi`);
