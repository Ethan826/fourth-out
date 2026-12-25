export const walk = (n: number): number => n === 0 ? n : 1 + walk(n - 1)
