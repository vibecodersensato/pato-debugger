export const DEMO_BOARDS = {
  '10x10': {
    id: 'demo-10x10',
    label: '10×10',
    cols: 10,
    rows: 10,
    usbPort: { x: 1.5, y: 5 },
    ducksMax: 5,
    heatsinks: [
      { x: 4, y: 2, w: 1, h: 3 },
      { x: 6, y: 5, w: 2, h: 1 },
      { x: 3, y: 7, w: 2, h: 1 },
    ],
  },
  '14x14': {
    id: 'demo-14x14',
    label: '14×14',
    cols: 14,
    rows: 14,
    usbPort: { x: 1.5, y: 7 },
    ducksMax: 5,
    heatsinks: [
      { x: 4, y: 3, w: 1, h: 3 },
      { x: 8, y: 2, w: 2, h: 1 },
      { x: 7, y: 6, w: 1, h: 3 },
      { x: 4, y: 10, w: 3, h: 1 },
      { x: 10, y: 9, w: 1, h: 3 },
    ],
  },
};
