// A person without a photo: their initials on a colour of their own.
const FACES = ['#5b3fd1', '#c2410c', '#0f766e', '#be185d', '#1d4ed8', '#a16207', '#15803d', '#7c3aed'];
export const initials = (name: string): string => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const faceColour = (name: string): string => FACES[[...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % FACES.length] as string;
