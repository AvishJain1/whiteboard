// What the guided tour says. tour.js does the pointing.
export const TOUR = { key: 'wallspace', name: 'Wallspace', when: '.shelf', steps: [
  { on: ['.board'], title: 'The board', text: 'It goes on for ever in every direction. Scroll or pinch to move and zoom.' },
  { on: ['[data-tool=select]'], title: 'Move things', text: 'With this one you can drag, resize or change anything. Double-click empty space to write there.' },
  { on: ['[data-tool=hand]'], title: 'Move the board', text: 'Drag to look somewhere else. Holding Space does the same.' },
  { on: ['[data-pen]', '.pens'], title: 'Draw', text: 'Pick a pen and draw. Rough circles and boxes can be tidied into neat ones.' },
  { on: ['[data-tool=rect]', '[data-do=shapes]'], title: 'Shapes and arrows', text: 'Drag to make a shape. Arrows stick to shapes and follow when you move them.' },
  { on: ['[data-tool=note]'], title: 'Sticky notes', text: 'Press, then click the board and type.' },
  { on: ['[data-do=undo]'], title: 'Made a mistake?', text: 'Undo goes back as many steps as you need.' },
  { on: ['[data-do=boards]'], title: 'Your boards', text: 'Switch board or start a new one, blank or from a template.' },
  { on: ['[data-do=more]'], title: 'Everything else', text: 'Export a picture, add layers, or open Settings for the shortcuts and this tour.' },
] };
