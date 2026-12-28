/** A name for whoever does not want to give one. The room may choose another number when there are two of them. */
export const guestName = (random = Math.random()): string => `Gezgin ${2 + Math.floor(random * 98)}`;
