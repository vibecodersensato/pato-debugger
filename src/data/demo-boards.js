export const DEMO_BOARDS = {
  '10x10': {
    id: 'demo-10x10',
    label: '10×10',
    mode: 'campaign',
    cols: 10,
    rows: 10,
    usbPort: { x: 1.5, y: 5 },
    ducksMax: 5,
    goals: {
      ducksUsedMax: 3,
      scoreMin: 800,
    },
    heatsinks: [
      { x: 4, y: 1, w: 1, h: 2 },
      { x: 3, y: 8, w: 2, h: 1 },
    ],
    capacitors: [
      { id: 'c1', x: 5, y: 4 },
      { id: 'c2', x: 6.5, y: 4 },
    ],
    keys: [{ id: 'k1', x: 8, y: 1 }],
    fans: [{ id: 'f1', x: 1, y: 2, dir: 'E' }],
    thermalPastes: [{ x: 3, y: 5, w: 1, h: 1 }],
    entities: [
      { id: 'b1', type: 'common', x: 7.5, y: 3.5 },
      { id: 's1', type: 'stubborn', x: 6.5, y: 6.5 },
      { id: 'i1', type: 'intermittent', x: 8.2, y: 5.5, startsVisible: true },
      { id: 'feat1', type: 'feature', x: 4.5, y: 6.8 },
    ],
  },
  '14x14': {
    id: 'demo-14x14',
    label: '14×14',
    mode: 'campaign',
    cols: 14,
    rows: 14,
    usbPort: { x: 1.5, y: 7 },
    ducksMax: 5,
    goals: {
      ducksUsedMax: 4,
      scoreMin: 1100,
    },
    heatsinks: [
      { x: 4, y: 2, w: 1, h: 3 },
      { x: 8, y: 1, w: 2, h: 1 },
      { x: 4, y: 10, w: 3, h: 1 },
      { x: 11, y: 9, w: 1, h: 3 },
    ],
    capacitors: [
      { id: 'c1', x: 6, y: 6 },
      { id: 'c2', x: 7.6, y: 6 },
      { id: 'c3', x: 9.2, y: 6 },
    ],
    keys: [
      { id: 'k1', x: 11, y: 3 },
      { id: 'k2', x: 2, y: 11 },
    ],
    fans: [{ id: 'f1', x: 2, y: 3, dir: 'E' }],
    thermalPastes: [{ x: 4, y: 7, w: 1, h: 2 }],
    entities: [
      { id: 'b1', type: 'common', x: 8.5, y: 4.5 },
      { id: 'b2', type: 'common', x: 10.5, y: 7.5 },
      { id: 's1', type: 'stubborn', x: 8.5, y: 9.5 },
      { id: 'i1', type: 'intermittent', x: 11.5, y: 6.2, startsVisible: true },
      { id: 'feat1', type: 'feature', x: 6.2, y: 9.2 },
    ],
  },
};
