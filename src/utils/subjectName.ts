export function capitalizeSubjectName(name: string): string {
  return name.replace(/(^|[\s-])(\p{L})/gu, (_match, separator: string, letter: string) =>
    `${separator}${letter.toUpperCase()}`,
  );
}
