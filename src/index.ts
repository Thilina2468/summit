export const greet = (name: string): string => `Hello, ${name}. Summit is alive.`;

if (import.meta.main) {
  // eslint-disable-next-line no-console
  console.log(greet("world"));
}
